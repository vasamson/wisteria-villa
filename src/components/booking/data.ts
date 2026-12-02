import { useEffect, useState } from "preact/hooks";
import { getAvailability, getPublicData } from "../../lib/api";
import type { Availability, DayRate, Room, Settings } from "../../lib/types";
import { addDays, occupiedNights, todayStr } from "../../../supabase/functions/_shared/pricing.ts";

export interface BookingData {
  rooms: Room[];
  settings: Settings;
  availability: Availability;
}

let cache: Promise<BookingData> | null = null;

export function loadBookingData(force = false): Promise<BookingData> {
  if (!cache || force) {
    const from = todayStr();
    const to = addDays(from, 400);
    cache = Promise.all([getPublicData(), getAvailability(from, to)]).then(([p, availability]) => ({ ...p, availability }));
    cache.catch(() => (cache = null));
  }
  return cache;
}

export function useBookingData() {
  const [data, setData] = useState<BookingData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    loadBookingData().then(setData).catch((e) => setError(e.message || "Erreur de chargement"));
  }, []);
  return { data, error };
}

/** Nuits indisponibles pour une chambre : réservées, bloquées ou fermées. */
export function unavailableFor(data: BookingData, roomId: string): Set<string> {
  const set = occupiedNights(data.availability.booked.filter((b) => b.room_id === roomId));
  const rates = data.availability.rates[roomId] || {};
  for (const [d, r] of Object.entries(rates)) if (r.closed) set.add(d);
  return set;
}

export function ratesFor(data: BookingData, roomId: string): Record<string, DayRate> {
  return data.availability.rates[roomId] || {};
}

export function bookedFor(data: BookingData, roomId: string) {
  return data.availability.booked.filter((b) => b.room_id === roomId);
}

/** Prix par nuit sur ~13 mois, pour l'affichage dans le calendrier. */
export function priceMap(room: Room, rates: Record<string, DayRate>): Record<string, number> {
  const out: Record<string, number> = {};
  let d = todayStr();
  for (let i = 0; i < 400; i++) {
    out[d] = rates[d]?.price != null ? Number(rates[d].price) : Number(room.base_price);
    d = addDays(d, 1);
  }
  return out;
}

export function useMedia(query: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = matchMedia(query);
    const h = () => setM(mq.matches);
    h();
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [query]);
  return m;
}
