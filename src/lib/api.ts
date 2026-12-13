// Couche d'accès aux données. Deux implémentations derrière la même interface :
//  - DEMO : localStorage (aucun serveur, idéal pour la maquette)
//  - Supabase : base de données réelle + fonctions serveur (Stripe, e-mails, iCal)
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO, SUPABASE_ANON_KEY, SUPABASE_URL, url } from "./config";
import * as demo from "./demo";
import type { Availability, Booking, DayRate, Feed, Guest, Invoice, Message, Room, Settings } from "./types";
import { quote, todayStr } from "../../supabase/functions/_shared/pricing.ts";

// Chargé à la demande : la librairie Supabase n'alourdit pas les pages en mode démo
let _sb: Promise<SupabaseClient> | null = null;
export function sb(): Promise<SupabaseClient> {
  _sb ??= import("@supabase/supabase-js").then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
  return _sb;
}

async function fn<T = any>(name: string, body: unknown, auth = false): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY };
  if (auth) {
    const { data } = await (await sb()).auth.getSession();
    headers.Authorization = `Bearer ${data.session?.access_token ?? SUPABASE_ANON_KEY}`;
  } else headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, { method: "POST", headers, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Une erreur est survenue");
  return data;
}

const check = <T>(r: { data: T; error: any }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// =====================================================================================
// Public
// =====================================================================================

export async function getPublicData(): Promise<{ rooms: Room[]; settings: Settings }> {
  if (DEMO) {
    const db = demo.load();
    return { rooms: db.rooms.filter((r) => r.active).sort((a, b) => a.sort - b.sort), settings: db.settings };
  }
  const [rooms, settings] = await Promise.all([
    (await sb()).from("rooms").select("*").eq("active", true).order("sort").then(check),
    (await sb()).from("settings").select("data").eq("id", 1).single().then(check),
  ]);
  return { rooms: rooms as Room[], settings: (settings as any).data as Settings };
}

export async function getAvailability(from: string, to: string): Promise<Availability> {
  if (DEMO) {
    const db = demo.load();
    const active = db.bookings.filter((b) => ["confirmed", "blocked", "pending"].includes(b.status) && b.check_out > from && b.check_in < to);
    return { booked: active.map(({ room_id, check_in, check_out }) => ({ room_id, check_in, check_out })), rates: db.rates };
  }
  const [booked, rateRows] = await Promise.all([
    (await sb()).rpc("public_availability", { p_from: from, p_to: to }).then(check),
    (await sb()).from("rates").select("*").gte("date", from).lt("date", to).then(check),
  ]);
  const rates: Availability["rates"] = {};
  for (const r of rateRows as any[]) (rates[r.room_id] ??= {})[r.date] = r;
  return { booked: booked as any, rates };
}

export interface CheckoutPayload {
  room_id: string;
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  babies: number;
  bed_choice?: string;
  guest_name: string;
  email: string;
  phone: string;
  message: string;
  accept_terms: boolean;
}

export async function createCheckout(p: CheckoutPayload): Promise<{ url: string; ref: string }> {
  if (!DEMO) return fn("create-checkout", p);
  // Démo : on simule Stripe et on confirme directement
  await sleep(900);
  return demo.mutate((db) => {
    const room = db.rooms.find((r) => r.id === p.room_id)!;
    const booked = db.bookings.filter((b) => b.room_id === p.room_id && ["confirmed", "blocked", "pending"].includes(b.status));
    const q = quote(room, db.rates[p.room_id] || {}, db.settings, p.check_in, p.check_out, p.adults, p.children, booked);
    if (q.errors.length) throw new Error(q.errors[0]);
    const b: Booking = {
      id: demo.uid(), ref: demo.ref(), access_token: demo.uid(), ...p, note: "",
      amount_total: q.total, amount_paid: q.total, amount_refunded: 0, quote: q,
      status: "confirmed", source: "site", created_at: new Date().toISOString(),
    };
    delete (b as any).accept_terms;
    if (!room.bed_options?.length) b.bed_choice = "";
    demo.linkGuest(db, b);
    db.bookings.push(b);
    if (p.message) db.messages.push({ id: demo.uid(), booking_id: b.id, sender: "guest", body: p.message, created_at: b.created_at, read_at: null });
    return { url: url(`ma-reservation/?ref=${b.ref}&t=${b.access_token}&paid=1`), ref: b.ref };
  });
}

export interface GuestView {
  booking: Booking & { rooms?: { name: string; photos: any[]; color: string } };
  messages: Message[];
  arrival_instructions: string | null;
}

export async function getGuest(ref: string, token: string, action?: { body: string }): Promise<GuestView> {
  if (!DEMO) return fn("guest", { action: action ? "message" : "get", ref, token, body: action?.body });
  return demo.mutate((db) => {
    const b = db.bookings.find((x) => x.ref === ref && x.access_token === token);
    if (!b) throw new Error("Réservation introuvable");
    if (action?.body) db.messages.push({ id: demo.uid(), booking_id: b.id, sender: "guest", body: action.body, created_at: new Date().toISOString(), read_at: null });
    db.messages.filter((m) => m.booking_id === b.id && m.sender === "host").forEach((m) => (m.read_at ||= new Date().toISOString()));
    const room = db.rooms.find((r) => r.id === b.room_id)!;
    return {
      booking: { ...b, rooms: { name: room.name, photos: room.photos, color: room.color } },
      messages: db.messages.filter((m) => m.booking_id === b.id).sort((a, c) => a.created_at.localeCompare(c.created_at)),
      arrival_instructions: b.status === "confirmed" ? db.settings.arrival_instructions : null,
    };
  });
}

// =====================================================================================
// Administration
// =====================================================================================

export const admin = {
  async session(): Promise<{ email: string } | null> {
    if (DEMO) {
      try { return sessionStorage.getItem("wv-admin") ? { email: "evelyne@demo" } : null; } catch { return null; }
    }
    const { data } = await (await sb()).auth.getSession();
    if (!data.session) return null;
    const { data: row } = await (await sb()).from("admins").select("user_id").eq("user_id", data.session.user.id).maybeSingle();
    return row ? { email: data.session.user.email || "" } : null;
  },

  async signIn(email: string, password: string) {
    if (DEMO) {
      if (password !== "demo") throw new Error("Mode démo : le mot de passe est « demo »");
      try { sessionStorage.setItem("wv-admin", "1"); } catch { /* */ }
      return;
    }
    const { error } = await (await sb()).auth.signInWithPassword({ email, password });
    if (error) throw new Error("Identifiants incorrects");
  },

  async resetPassword(email: string) {
    if (DEMO) return;
    await (await sb()).auth.resetPasswordForEmail(email, { redirectTo: location.origin + url("admin/") });
  },

  async signOut() {
    if (DEMO) { try { sessionStorage.removeItem("wv-admin"); } catch { /* */ } return; }
    await (await sb()).auth.signOut();
  },

  async rooms(): Promise<Room[]> {
    if (DEMO) return demo.load().rooms.slice().sort((a, b) => a.sort - b.sort);
    return check(await (await sb()).from("rooms").select("*").order("sort")) as Room[];
  },

  async saveRoom(room: Room) {
    if (DEMO) return demo.mutate((db) => { db.rooms = db.rooms.map((r) => (r.id === room.id ? room : r)); });
    check(await (await sb()).from("rooms").upsert({ ...room, updated_at: new Date().toISOString() }));
  },

  async uploadPhoto(file: File): Promise<string> {
    if (DEMO) return resizeToDataUrl(file, 1400);
    const blob = await resizeToBlob(file, 2000);
    const path = `${Date.now()}-${file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/\.[^.]+$/, "")}.jpg`;
    check(await (await sb()).storage.from("photos").upload(path, blob, { contentType: "image/jpeg", upsert: false }));
    return (await sb()).storage.from("photos").getPublicUrl(path).data.publicUrl;
  },

  async settings(): Promise<Settings> {
    if (DEMO) return demo.load().settings;
    return ((check(await (await sb()).from("settings").select("data").eq("id", 1).single()) as any).data) as Settings;
  },

  async saveSettings(s: Settings) {
    if (DEMO) return demo.mutate((db) => { db.settings = s; });
    check(await (await sb()).from("settings").upsert({ id: 1, data: s }));
  },

  async bookings(): Promise<Booking[]> {
    if (DEMO) return demo.load().bookings.slice();
    return check(await (await sb()).from("bookings").select("*").order("check_in")) as Booking[];
  },

  async saveBooking(b: Partial<Booking> & { room_id: string; check_in: string; check_out: string }): Promise<Booking> {
    if (DEMO) {
      return demo.mutate((db) => {
        const clash = db.bookings.find((x) => x.id !== b.id && x.room_id === b.room_id && ["confirmed", "blocked", "pending"].includes(x.status) && x.check_in < b.check_out && b.check_in < x.check_out);
        if (clash && ["confirmed", "blocked", "pending"].includes(b.status || "confirmed")) throw new Error(`Ces dates chevauchent « ${clash.guest_name || clash.ref} ».`);
        if (b.id) {
          const i = db.bookings.findIndex((x) => x.id === b.id);
          db.bookings[i] = { ...db.bookings[i], ...b } as Booking;
          demo.linkGuest(db, db.bookings[i]);
          return db.bookings[i];
        }
        const nb: Booking = {
          id: demo.uid(), ref: demo.ref(), access_token: demo.uid(), adults: 2, children: 0, babies: 0, guest_name: "", email: "", phone: "",
          message: "", note: "", amount_total: 0, amount_paid: 0, amount_refunded: 0, status: "confirmed", source: "manual",
          created_at: new Date().toISOString(), ...b,
        } as Booking;
        demo.linkGuest(db, nb);
        db.bookings.push(nb);
        return nb;
      });
    }
    const { id, ...rest } = b as any;
    const r = id ? await (await sb()).from("bookings").update(rest).eq("id", id).select().single() : await (await sb()).from("bookings").insert(rest).select().single();
    if (r.error?.code === "23P01") throw new Error("Ces dates chevauchent une réservation existante.");
    return check(r) as Booking;
  },

  async deleteBooking(id: string) {
    if (DEMO) return demo.mutate((db) => { db.bookings = db.bookings.filter((b) => b.id !== id); db.messages = db.messages.filter((m) => m.booking_id !== id); });
    check(await (await sb()).from("bookings").delete().eq("id", id));
  },

  async cancelBooking(id: string, refund: number, notify = true) {
    if (DEMO) {
      return demo.mutate((db) => {
        const b = db.bookings.find((x) => x.id === id)!;
        b.amount_refunded = Math.min(b.amount_paid, (b.amount_refunded || 0) + refund);
        b.status = b.amount_refunded > 0 ? "refunded" : "cancelled";
      });
    }
    await fn("admin-actions", { action: refund > 0 ? "refund" : "cancel", booking_id: id, amount: refund, notify }, true);
  },

  // ------------------------------------------------------------ Fiches clients
  async guests(): Promise<Guest[]> {
    if (DEMO) return demo.load().guests.slice();
    return check(await (await sb()).from("guests").select("*").order("name")) as Guest[];
  },

  async saveGuest(g: Partial<Guest> & { name: string }): Promise<Guest> {
    const clean = { ...g, email: (g.email || "").trim().toLowerCase() };
    if (DEMO) {
      return demo.mutate((db) => {
        const dup = clean.email && db.guests.find((x) => x.id !== g.id && x.email === clean.email);
        if (dup) throw new Error(`Une fiche existe déjà avec cet e-mail : ${dup.name}.`);
        if (g.id) {
          const i = db.guests.findIndex((x) => x.id === g.id);
          db.guests[i] = { ...db.guests[i], ...clean } as Guest;
          return db.guests[i];
        }
        const ng: Guest = { id: demo.uid(), phone: "", company: "", address: "", preferences: "", notes: "", created_at: new Date().toISOString(), ...clean } as Guest;
        db.guests.push(ng);
        return ng;
      });
    }
    const { id, created_at: _c, ...rest } = clean as any;
    const r = id ? await (await sb()).from("guests").update(rest).eq("id", id).select().single() : await (await sb()).from("guests").insert(rest).select().single();
    if (r.error?.code === "23505") throw new Error("Une fiche existe déjà avec cet e-mail.");
    return check(r) as Guest;
  },

  /** Supprime la fiche (droit à l'effacement) : les réservations et factures sont conservées. */
  async deleteGuest(id: string) {
    if (DEMO) return demo.mutate((db) => { db.guests = db.guests.filter((g) => g.id !== id); db.bookings.forEach((b) => { if (b.guest_id === id) b.guest_id = null; }); });
    check(await (await sb()).from("guests").delete().eq("id", id));
  },

  // ------------------------------------------------------------ Factures
  async invoices(): Promise<Invoice[]> {
    if (DEMO) return demo.load().invoices.slice();
    return check(await (await sb()).from("invoices").select("*").order("created_at", { ascending: false })) as Invoice[];
  },

  /** Émet une facture : numéro et date sont attribués à ce moment-là, elle n'est plus modifiable ensuite. */
  async createInvoice(inv: Omit<Invoice, "id" | "number" | "issued_on" | "created_at" | "total">): Promise<Invoice> {
    const total = Math.round(inv.lines.reduce((s, l) => s + l.qty * l.unit, 0) * 100) / 100;
    if (DEMO) {
      return demo.mutate((db) => {
        const issued_on = todayStr();
        const ni: Invoice = { ...inv, total, id: demo.uid(), number: demo.nextInvoiceNumber(db, issued_on), issued_on, created_at: new Date().toISOString() };
        db.invoices.push(ni);
        return ni;
      });
    }
    return check(await (await sb()).from("invoices").insert({ ...inv, total }).select().single()) as Invoice;
  },

  async messages(): Promise<Message[]> {
    if (DEMO) return demo.load().messages.slice();
    return check(await (await sb()).from("messages").select("*").order("created_at")) as Message[];
  },

  async sendMessage(bookingId: string, body: string) {
    if (DEMO) return demo.mutate((db) => { db.messages.push({ id: demo.uid(), booking_id: bookingId, sender: "host", body, created_at: new Date().toISOString(), read_at: null }); });
    await fn("admin-actions", { action: "message", booking_id: bookingId, body }, true);
  },

  async markRead(bookingId: string) {
    if (DEMO) return demo.mutate((db) => { db.messages.forEach((m) => { if (m.booking_id === bookingId && m.sender === "guest") m.read_at ||= new Date().toISOString(); }); });
    await (await sb()).from("messages").update({ read_at: new Date().toISOString() }).eq("booking_id", bookingId).eq("sender", "guest").is("read_at", null);
  },

  async rates(): Promise<Record<string, Record<string, DayRate>>> {
    if (DEMO) return demo.load().rates;
    const rows = check(await (await sb()).from("rates").select("*")) as any[];
    const out: Record<string, Record<string, DayRate>> = {};
    for (const r of rows) (out[r.room_id] ??= {})[r.date] = r;
    return out;
  },

  /** patch = null → retour au tarif de base */
  async setRates(roomIds: string[], dates: string[], patch: DayRate | null) {
    if (DEMO) {
      return demo.mutate((db) => {
        for (const room of roomIds) for (const d of dates) {
          db.rates[room] ??= {};
          if (!patch) delete db.rates[room][d];
          else db.rates[room][d] = { ...db.rates[room][d], ...patch };
        }
      });
    }
    if (!patch) {
      check(await (await sb()).from("rates").delete().in("room_id", roomIds).in("date", dates));
      return;
    }
    const existing = (check(await (await sb()).from("rates").select("*").in("room_id", roomIds).in("date", dates)) as any[]);
    const key = (r: string, d: string) => r + "|" + d;
    const map = new Map(existing.map((r) => [key(r.room_id, r.date), r]));
    const rows = roomIds.flatMap((room_id) => dates.map((date) => ({ ...(map.get(key(room_id, date)) || {}), room_id, date, ...patch })));
    check(await (await sb()).from("rates").upsert(rows));
  },

  async feeds(): Promise<Feed[]> {
    if (DEMO) return demo.load().feeds;
    return check(await (await sb()).from("ical_feeds").select("*")) as Feed[];
  },
  async saveFeed(f: Partial<Feed> & { room_id: string; url: string; label: string }) {
    if (DEMO) return demo.mutate((db) => { if (f.id) db.feeds = db.feeds.map((x) => (x.id === f.id ? { ...x, ...f } as Feed : x)); else db.feeds.push({ ...f, id: demo.uid() } as Feed); });
    check(await (await sb()).from("ical_feeds").upsert(f));
  },
  async deleteFeed(id: string) {
    if (DEMO) return demo.mutate((db) => { db.feeds = db.feeds.filter((x) => x.id !== id); });
    check(await (await sb()).from("ical_feeds").delete().eq("id", id));
  },
  async syncFeeds(): Promise<string> {
    if (DEMO) { await sleep(800); demo.mutate((db) => db.feeds.forEach((f) => (f.last_sync = new Date().toISOString()))); return "Synchronisation simulée (mode démo)."; }
    const r = await fn("admin-actions", { action: "ical-sync" }, true);
    return (r.report || []).map((x: any) => `${x.feed} · ${x.room} : ${x.error ? "erreur " + x.error : `${x.events} événement(s)`}`).join("\n") || "Aucun calendrier à synchroniser.";
  },
  async icalKey(): Promise<string> {
    if (DEMO) return "";
    return (await fn("admin-actions", { action: "ical-key" }, true)).key || "";
  },
  icalExportUrl(roomId: string, key: string) {
    if (DEMO) return `https://<votre-projet>.supabase.co/functions/v1/ical?room=${roomId}&key=…`;
    return `${SUPABASE_URL}/functions/v1/ical?room=${roomId}&key=${encodeURIComponent(key)}`;
  },

  async publish() {
    if (DEMO) { await sleep(1000); return; }
    await fn("admin-actions", { action: "publish" }, true);
  },

  /** Notifie l'interface en temps réel (nouvelle réservation, nouveau message). */
  subscribe(cb: () => void): () => void {
    if (DEMO) {
      const h = () => cb();
      window.addEventListener("wv-demo-change", h);
      window.addEventListener("storage", h);
      return () => { window.removeEventListener("wv-demo-change", h); window.removeEventListener("storage", h); };
    }
    let ch: any;
    sb().then((c) => {
      ch = c.channel("admin")
        .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, cb)
        .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, cb)
        .subscribe();
    });
    return () => { if (ch) sb().then((c) => c.removeChannel(ch)); };
  },

  resetDemo() { demo.reset(); },
};

// ---------------------------------------------------------------- Images
async function resizeToBlob(file: File, max: number): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.85));
}

async function resizeToDataUrl(file: File, max: number): Promise<string> {
  const blob = await resizeToBlob(file, max);
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
}
