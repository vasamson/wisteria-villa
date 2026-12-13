// Magasin de démonstration : imite la base de données dans le localStorage du navigateur.
// Le site public et l'administration partagent ces données dans un même navigateur,
// ce qui permet de tester tout le parcours (réservation → admin → messagerie) sans serveur.
import roomsSeed from "../data/rooms.json";
import settingsSeed from "../data/settings.json";
import type { Booking, Feed, Guest, Invoice, Message, Room, Settings, DayRate } from "./types";
import { addDays, todayStr, quote } from "../../supabase/functions/_shared/pricing.ts";

// Changer la clé réinitialise la démo chez tout le monde (nouveaux textes, nouvelles fonctions)
const KEY = "wv-demo-v4";

export interface DemoDB {
  rooms: Room[];
  settings: Settings;
  rates: Record<string, Record<string, DayRate>>;
  bookings: Booking[];
  messages: Message[];
  feeds: Feed[];
  guests: Guest[];
  invoices: Invoice[];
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
      adults, children, babies: 0, bed_choice: room === "souffle-de-songe" ? (i === 2 ? "Deux lits séparés 90 × 200" : "Un grand lit 180 × 200") : "",
      guest_name: people[i][0], email: people[i][1], phone: people[i][2],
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

  // Un ancien séjour de Camille Martin : elle apparaît comme cliente fidèle
  const past = rooms.find((x) => x.id === "souffle-de-songe")!;
  bookings.push({
    id: uid(), ref: ref(), access_token: uid(), room_id: past.id, check_in: addDays(t, -120), check_out: addDays(t, -117),
    adults: 1, children: 0, babies: 0, bed_choice: "Un grand lit 180 × 200", guest_name: people[0][0], email: people[0][1], phone: people[0][2],
    message: "", note: "", amount_total: 363, amount_paid: 363, amount_refunded: 0, quote: null,
    status: "confirmed", source: "site", created_at: new Date(Date.now() - 150 * 86400000).toISOString(),
  });

  const guests: Guest[] = [];
  for (const b of bookings) linkGuest({ guests } as DemoDB, b);
  const camille = guests.find((g) => g.email === people[0][1]);
  if (camille) {
    camille.preferences = "Thé vert le matin, pas de viennoiseries (sans gluten). Aime la chambre Souffle de songe.";
    camille.address = "12 rue des Lilas\n75011 Paris";
  }

  return { rooms, settings, rates, bookings, messages, guests, invoices: [], feeds: [
    { id: uid(), room_id: "clair-de-lune", label: "Booking.com", url: "https://admin.booking.com/hotel/hoteladmin/ical.html?t=exemple", last_sync: new Date().toISOString() },
  ] };
}

export function load(): DemoDB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const db = JSON.parse(raw); db.guests ??= []; db.invoices ??= []; return db; }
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

/** Même logique que le déclencheur SQL link_guest : une réservation confirmée est rattachée
 *  à la fiche du client qui a le même e-mail, ou à une nouvelle fiche. */
export function linkGuest(db: DemoDB, b: Booking) {
  if (b.guest_id || b.status !== "confirmed" || b.source === "ical" || !b.guest_name) return;
  const email = (b.email || "").trim().toLowerCase();
  let g = email ? db.guests.find((x) => x.email.toLowerCase() === email) : undefined;
  if (!g) {
    g = { id: uid(), name: b.guest_name, email, phone: b.phone || "", company: "", address: "", preferences: "", notes: "", created_at: b.created_at || new Date().toISOString() };
    db.guests.push(g);
  } else if (!g.phone && b.phone) g.phone = b.phone;
  b.guest_id = g.id;
}

/** Même logique que le déclencheur SQL number_invoice : 2027-0001, 2027-0002… */
export function nextInvoiceNumber(db: DemoDB, issuedOn: string) {
  const y = issuedOn.slice(0, 4);
  const n = Math.max(0, ...db.invoices.filter((i) => i.number.startsWith(y + "-")).map((i) => Number(i.number.split("-")[1]) || 0)) + 1;
  return `${y}-${String(n).padStart(4, "0")}`;
}

export { uid, ref };
