import { createContext } from "preact";
import { useCallback, useContext, useEffect, useState } from "preact/hooks";
import { admin } from "../lib/api";
import type { Booking, DayRate, Feed, Message, Room, Settings } from "../lib/types";

export interface AdminState {
  rooms: Room[];
  bookings: Booking[];
  messages: Message[];
  rates: Record<string, Record<string, DayRate>>;
  settings: Settings;
  feeds: Feed[];
}

interface Ctx {
  state: AdminState;
  reload: () => Promise<void>;
  photos: Record<string, string>;
  toast: (msg: string, tone?: "ok" | "error") => void;
}

export const AdminCtx = createContext<Ctx>(null as any);
export const useAdmin = () => useContext(AdminCtx);

export function useAdminLoader() {
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      const [rooms, bookings, messages, rates, settings, feeds] = await Promise.all([
        admin.rooms(), admin.bookings(), admin.messages(), admin.rates(), admin.settings(), admin.feeds(),
      ]);
      setState({ rooms, bookings, messages, rates, settings, feeds });
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    reload();
    let t: any;
    const un = admin.subscribe(() => { clearTimeout(t); t = setTimeout(reload, 250); });
    return un;
  }, []);
  return { state, error, reload };
}

// ---------------------------------------------------------------- Aides
export const roomOf = (s: AdminState, id: string) => s.rooms.find((r) => r.id === id);
export const ACTIVE = ["confirmed", "blocked", "pending"];
export const fr = (d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { ...opts, timeZone: "UTC" });
export const frTime = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};
export const firstName = (n: string) => (n || "").split(" ")[0];

export const STATUS_LABEL: Record<string, string> = {
  confirmed: "Confirmée",
  pending: "Paiement en cours",
  cancelled: "Annulée",
  refunded: "Remboursée",
  blocked: "Bloqué",
};
export const SOURCE_LABEL: Record<string, string> = {
  site: "Site",
  manual: "Manuelle",
  ical: "Booking/Airbnb",
  booking: "Booking.com",
  airbnb: "Airbnb",
};

export function go(hash: string) {
  location.hash = hash;
}
