// Logique de prix partagée entre le site (navigateur) et les fonctions serveur (Deno).
// Aucune dépendance : ce fichier doit rester importable des deux côtés.

export interface RoomPricing {
  id: string;
  base_price: number;
  base_guests: number;
  max_guests: number;
  extra_adult: number;
  extra_child: number;
  min_nights: number;
}

/** Surcharge pour une date précise (nuit qui commence ce jour-là). */
export interface DayRate {
  price?: number | null;
  closed?: boolean | null;
  min_nights?: number | null;
}

export interface PricingSettings {
  tourist_tax_per_adult_night: number;
  discounts: { min_nights: number; pct: number }[];
}

export interface Range {
  check_in: string;
  check_out: string;
}

export interface Quote {
  nights: number;
  perNight: { date: string; price: number }[];
  accommodation: number;
  extraAdults: number;
  extraChildren: number;
  extras: number;
  discountPct: number;
  discount: number;
  touristTax: number;
  total: number;
  minNights: number;
  errors: string[];
}

// ---------- Dates (chaînes "YYYY-MM-DD", calcul en UTC pour éviter les décalages d'heure) ----------

export function toDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(s: string, n: number): string {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
}

export function todayStr(): string {
  const n = new Date();
  return fmt(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())));
}

/** Liste des nuits (dates de début) entre check_in inclus et check_out exclu. */
export function nightsBetween(checkIn: string, checkOut: string): string[] {
  const out: string[] = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d);
  return out;
}

export function overlaps(a: Range, b: Range): boolean {
  return a.check_in < b.check_out && b.check_in < a.check_out;
}

/** Ensemble des nuits occupées à partir d'une liste de séjours. */
export function occupiedNights(ranges: Range[]): Set<string> {
  const s = new Set<string>();
  for (const r of ranges) for (const n of nightsBetween(r.check_in, r.check_out)) s.add(n);
  return s;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------- Devis ----------

export function quote(
  room: RoomPricing,
  rates: Record<string, DayRate>,
  settings: PricingSettings,
  checkIn: string,
  checkOut: string,
  adults: number,
  children: number,
  booked: Range[] = [],
): Quote {
  const errors: string[] = [];
  const nightsList = checkIn && checkOut && checkIn < checkOut ? nightsBetween(checkIn, checkOut) : [];
  const nights = nightsList.length;
  if (!nights) errors.push("Choisissez vos dates d'arrivée et de départ.");
  if (checkIn && checkIn < todayStr()) errors.push("La date d'arrivée est déjà passée.");

  const guests = adults + children;
  if (adults < 1) errors.push("Au moins un adulte est requis.");
  if (guests > room.max_guests) errors.push(`Ce logement accueille ${room.max_guests} personnes maximum.`);

  const minNights = Math.max(room.min_nights || 1, (checkIn && rates[checkIn]?.min_nights) || 0);
  if (nights && nights < minNights) errors.push(`Séjour minimum de ${minNights} nuits pour ces dates.`);

  const taken = occupiedNights(booked);
  const perNight = nightsList.map((date) => {
    const r = rates[date];
    if (r?.closed) errors.push("Certaines nuits ne sont pas disponibles.");
    if (taken.has(date)) errors.push("Certaines nuits sont déjà réservées.");
    return { date, price: r?.price != null ? Number(r.price) : Number(room.base_price) };
  });

  const accommodation = round2(perNight.reduce((s, n) => s + n.price, 0));
  const extraAdults = Math.max(0, adults - room.base_guests);
  const extraChildren = Math.max(0, guests - room.base_guests - extraAdults);
  const extras = round2((extraAdults * room.extra_adult + extraChildren * room.extra_child) * nights);

  const discountPct = (settings.discounts || [])
    .filter((d) => nights >= d.min_nights)
    .reduce((m, d) => Math.max(m, d.pct), 0);
  const discount = round2(((accommodation + extras) * discountPct) / 100);
  const touristTax = round2(adults * nights * (settings.tourist_tax_per_adult_night || 0));
  const total = round2(accommodation + extras - discount + touristTax);

  return {
    nights,
    perNight,
    accommodation,
    extraAdults,
    extraChildren,
    extras,
    discountPct,
    discount,
    touristTax,
    total,
    minNights,
    errors: [...new Set(errors)],
  };
}

export function euro(n: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
}
