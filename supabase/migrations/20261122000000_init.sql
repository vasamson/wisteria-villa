-- Wisteria Villa : schéma initial
-- À exécuter dans Supabase (SQL Editor) ou via `supabase db push`.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- Admins
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------- Chambres
create table if not exists public.rooms (
  id text primary key,                -- slug utilisé dans l'URL
  name text not null,
  sort int default 0,
  active boolean default true,
  color text default '#1d3461',
  accent text default '#b7a3d6',
  tagline text default '',
  short_description text default '',
  description text default '',
  size_m2 int default 0,
  bed text default '',
  base_guests int not null default 2,
  max_guests int not null default 2,
  base_price numeric(10,2) not null default 120,
  extra_adult numeric(10,2) not null default 0,
  extra_child numeric(10,2) not null default 0,
  min_nights int not null default 1,
  amenities jsonb not null default '[]',
  photos jsonb not null default '[]',
  updated_at timestamptz default now()
);

-- Prix / fermetures / séjour minimum par date
create table if not exists public.rates (
  room_id text references public.rooms(id) on delete cascade,
  date date not null,
  price numeric(10,2),
  closed boolean default false,
  min_nights int,
  primary key (room_id, date)
);

-- ---------------------------------------------------------------- Réglages (une seule ligne)
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'
);

-- Flux iCal à importer (Booking, Airbnb…) : privé
create table if not exists public.ical_feeds (
  id uuid primary key default gen_random_uuid(),
  room_id text references public.rooms(id) on delete cascade,
  label text not null default 'Booking.com',
  url text not null,
  last_sync timestamptz,
  last_error text
);

-- ---------------------------------------------------------------- Réservations
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null default ('WV-' || upper(substr(md5(random()::text), 1, 6))),
  access_token text not null default encode(gen_random_bytes(18), 'hex'),
  room_id text not null references public.rooms(id),
  check_in date not null,
  check_out date not null,
  adults int not null default 1,
  children int not null default 0,
  babies int not null default 0,
  guest_name text default '',
  email text default '',
  phone text default '',
  message text default '',
  note text default '',                 -- note interne
  amount_total numeric(10,2) default 0,
  amount_paid numeric(10,2) default 0,
  amount_refunded numeric(10,2) default 0,
  quote jsonb,
  status text not null default 'pending'
    check (status in ('pending','confirmed','cancelled','refunded','blocked')),
  source text not null default 'site',  -- site | manual | ical | booking | airbnb
  external_uid text,                    -- UID iCal importé
  stripe_session_id text,
  stripe_payment_intent text,
  expires_at timestamptz,               -- pour les réservations "pending" non payées
  created_at timestamptz default now(),
  check (check_out > check_in)
);

-- Interdit physiquement deux séjours qui se chevauchent sur la même chambre
alter table public.bookings drop constraint if exists no_overlap;
alter table public.bookings add constraint no_overlap exclude using gist (
  room_id with =,
  daterange(check_in, check_out, '[)') with &&
) where (status in ('pending','confirmed','blocked'));

create index if not exists bookings_room_dates on public.bookings(room_id, check_in, check_out);
create unique index if not exists bookings_external_uid on public.bookings(room_id, external_uid) where external_uid is not null;

-- ---------------------------------------------------------------- Messagerie
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sender text not null check (sender in ('guest','host')),
  body text not null check (length(body) between 1 and 5000),
  read_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists messages_booking on public.messages(booking_id, created_at);

-- ---------------------------------------------------------------- Disponibilités publiques (sans données perso)
create or replace function public.release_expired() returns void
language sql security definer set search_path = public as $$
  update public.bookings set status = 'cancelled'
  where status = 'pending' and expires_at is not null and expires_at < now();
$$;

create or replace function public.public_availability(p_from date, p_to date)
returns table (room_id text, check_in date, check_out date)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
    select b.room_id, b.check_in, b.check_out from public.bookings b
    where (b.status in ('confirmed','blocked')
           or (b.status = 'pending' and (b.expires_at is null or b.expires_at > now())))
      and b.check_out > p_from and b.check_in < p_to;
end $$;

-- ---------------------------------------------------------------- Sécurité (RLS)
alter table public.admins enable row level security;
alter table public.rooms enable row level security;
alter table public.rates enable row level security;
alter table public.settings enable row level security;
alter table public.ical_feeds enable row level security;
alter table public.bookings enable row level security;
alter table public.messages enable row level security;

drop policy if exists "admins self" on public.admins;
create policy "admins self" on public.admins for select using (user_id = auth.uid());

drop policy if exists "rooms read" on public.rooms;
create policy "rooms read" on public.rooms for select using (active or public.is_admin());
drop policy if exists "rooms admin" on public.rooms;
create policy "rooms admin" on public.rooms for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "rates read" on public.rates;
create policy "rates read" on public.rates for select using (true);
drop policy if exists "rates admin" on public.rates;
create policy "rates admin" on public.rates for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings read" on public.settings;
create policy "settings read" on public.settings for select using (true);
drop policy if exists "settings admin" on public.settings;
create policy "settings admin" on public.settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "feeds admin" on public.ical_feeds;
create policy "feeds admin" on public.ical_feeds for all using (public.is_admin()) with check (public.is_admin());

-- Les voyageurs n'accèdent jamais directement aux réservations/messages :
-- tout passe par les fonctions serveur (vérification du jeton secret).
drop policy if exists "bookings admin" on public.bookings;
create policy "bookings admin" on public.bookings for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "messages admin" on public.messages;
create policy "messages admin" on public.messages for all using (public.is_admin()) with check (public.is_admin());

grant execute on function public.public_availability(date, date) to anon, authenticated;

-- Temps réel pour l'admin (nouvelles réservations / messages)
do $$ begin
  alter publication supabase_realtime add table public.bookings, public.messages;
exception when others then null; end $$;

-- ---------------------------------------------------------------- Stockage des photos
insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
on conflict (id) do nothing;

drop policy if exists "photos public read" on storage.objects;
create policy "photos public read" on storage.objects for select using (bucket_id = 'photos');
drop policy if exists "photos admin write" on storage.objects;
create policy "photos admin write" on storage.objects for insert with check (bucket_id = 'photos' and public.is_admin());
drop policy if exists "photos admin update" on storage.objects;
create policy "photos admin update" on storage.objects for update using (bucket_id = 'photos' and public.is_admin());
drop policy if exists "photos admin delete" on storage.objects;
create policy "photos admin delete" on storage.objects for delete using (bucket_id = 'photos' and public.is_admin());
