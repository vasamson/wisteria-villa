// Magasin de démonstration : imite la base de données dans le localStorage du navigateur.
// Le site public et l'administration partagent ces données dans un même navigateur,
// ce qui permet de tester tout le parcours (réservation → admin → messagerie) sans serveur.
import roomsSeed from "../data/rooms.json";
import settingsSeed from "../data/settings.json";
import type { Booking, Feed, Message, Room, Settings, DayRate } from "./types";
import { addDays, todayStr, quote } from "../../supabase/functions/_shared/pricing.ts";

const KEY = "wv-demo-v3";

export interface DemoDB {
  rooms: Room[];
  settings: Settings;
  rates: Record<string, Record<string, DayRate>>;
  bookings: Booking[];
  messages: Message[];
  feeds: Feed[];
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now());
const ref = () => "WV-" + Math.random().toString(36).slice(2, 8).toUpperCase();

function seed(): DemoDB {
  const t = todayStr();
  const rooms = roomsSeed as Room[];
  const settings = settingsSeed as Settings;
  const rates: DemoDB["rates"] = {};
  // Exemple : tarif « salon Eurexpo » sur une semaine
  for (const r of rooms) {
    rates[r.id] = {};
    for (let i = 40; i < 45; i++) rates[r.id][addDays(t, i)] = { price: 155 };
  }
  rates["clair-de-lune"][addDays(t, 20)] = { closed: true };
  rates["clair-de-lune"][addDays(t, 21)] = { closed: true };

  const people = [
    ["Camille Martin", "camille.martin@example.com", "06 12 34 56 78"],
    ["Thomas Bernard", "thomas.b@example.com", "06 98 76 54 32"],
    ["Sophie Laurent", "sophie.laurent@example.com", "07 11 22 33 44"],
    ["Hugo Petit", "hugo.petit@example.com", "06 55 44 33 22"],
    ["Léa Moreau", "lea.moreau@example.com", "06 01 02 03 04"],
    ["Marc Dubois", "marc.dubois@example.com", "07 66 77 88 99"],
    ["Julie Roux", "julie.roux@example.com", "06 45 67 89 01"],
  ];
  const plan: [string, number, number, number, number, string?][] = [
    ["reve-en-soie", -3, 2, 2, 0],
    ["nuit-enchantee", 0, 3, 2, 1],
    ["souffle-de-songe", 2, 5, 2, 0],
    ["clair-de-lune", 4, 2, 2, 2],
    ["reve-en-soie", 9, 7, 2, 0],
    ["nuit-enchantee", 14, 2, 2, 0],
    ["souffle-de-songe", 18, 3, 2, 0],
  ];
  const bookings: Booking[] = plan.map(([room, start, nights, adults, children], i) => {
    const r = rooms.find((x) => x.id === room)!;
    const ci = addDays(t, start), co = addDays(t, start + nights);
    const q = quote(r, rates[room], settings, ci < t ? t : ci, co, adults, children);
    const total = q.total || nights * r.base_price;
    return {
      id: uid(), ref: ref(), access_token: uid(), room_id: room, check_in: ci, check_out: co,
      adults, children, babies: 0, guest_name: people[i][0], email: people[i][1], phone: people[i][2],
      message: "", note: "", amount_total: total, amount_paid: total, amount_refunded: 0, quote: q,
      status: "confirmed", source: "site", created_at: new Date(Date.now() - (10 - i) * 86400000).toISOString(),
    };
  });
  // Une réservation venue de Booking.com (import iCal) et un blocage manuel
  bookings.push({
    id: uid(), ref: ref(), room_id: "clair-de-lune", check_in: addDays(t, 8), check_out: addDays(t, 11),
    adults: 2, children: 0, babies: 0, guest_name: "Booking.com", email: "", phone: "", message: "", note: "Importé depuis Booking.com",
    amount_total: 0, amount_paid: 0, amount_refunded: 0, status: "blocked", source: "ical", created_at: new Date().toISOString(),
  });
  bookings.push({
    id: uid(), ref: ref(), room_id: "souffle-de-songe", check_in: addDays(t, 25), check_out: addDays(t, 28),
    adults: 0, children: 0, babies: 0, guest_name: "Travaux peinture", email: "", phone: "", message: "", note: "",
    amount_total: 0, amount_paid: 0, amount_refunded: 0, status: "blocked", source: "manual", created_at: new Date().toISOString(),
  });

  const msg = (b: Booking, sender: "guest" | "host", body: string, hoursAgo: number, read = true): Message => ({
    id: uid(), booking_id: b.id, sender, body, created_at: new Date(Date.now() - hoursAgo * 3600000).toISOString(),
    read_at: read ? new Date().toISOString() : null,
  });
  const messages: Message[] = [
    msg(bookings[1], "guest", "Bonjour Evelyne, nous arriverons vers 19h30 avec notre fils de 6 ans. Serait-il possible d'avoir du lait d'avoine au petit-déjeuner ?", 30),
    msg(bookings[1], "host", "Bonjour Thomas, aucun souci pour 19h30 et le lait d'avoine est noté ! Belle route jusqu'à Écully.", 28),
    msg(bookings[1], "guest", "Merci beaucoup, à ce soir !", 2, false),
    msg(bookings[2], "guest", "Bonjour, je viens pour un salon à Eurexpo. Est-il possible de séparer le lit en deux ? Je partage la chambre avec un collègue.", 5, false),
    msg(bookings[4], "guest", "Bonjour, y a-t-il un endroit pour garer une moto ?", 50),
    msg(bookings[4], "host", "Bonjour Léa, oui, un emplacement sécurisé pour les deux-roues est prévu dans la cour.", 48),
  ];

  return { rooms, settings, rates, bookings, messages, feeds: [
    { id: uid(), room_id: "clair-de-lune", label: "Booking.com", url: "https://admin.booking.com/hotel/hoteladmin/ical.html?t=exemple", last_sync: new Date().toISOString() },
  ] };
}

export function load(): DemoDB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* stockage indisponible */ }
  const db = seed();
  save(db);
  return db;
}

export function save(db: DemoDB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (e) {
    alert("Stockage du navigateur plein (mode démo). Supprimez quelques photos ajoutées.");
  }
}

export function reset() {
  try { localStorage.removeItem(KEY); } catch { /* */ }
}

export function mutate<T>(fn: (db: DemoDB) => T): T {
  const db = load();
  const out = fn(db);
  save(db);
  window.dispatchEvent(new CustomEvent("wv-demo-change"));
  return out;
}

export { uid, ref };
