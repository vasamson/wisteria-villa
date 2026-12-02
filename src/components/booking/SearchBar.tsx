import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import "../../styles/booking.css";
import DateRangeCalendar, { frShort, type DateRange } from "./DateRangeCalendar";
import GuestPicker, { guestsLabel, type Guests } from "./GuestPicker";
import { unavailableFor, useBookingData, useMedia } from "./data";
import { url } from "../../lib/config";
import { addDays, todayStr } from "../../../supabase/functions/_shared/pricing.ts";

export default function SearchBar() {
  const { data } = useBookingData();
  const [range, setRange] = useState<DateRange>({ in: "", out: "" });
  const [guests, setGuests] = useState<Guests>({ adults: 2, children: 0, babies: 0 });
  const [panel, setPanel] = useState<"" | "dates" | "guests">("");
  const mobile = useMedia("(max-width: 760px)");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setPanel(""); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // Une nuit est indisponible seulement si TOUTES les chambres sont prises
  const unavailable = useMemo(() => {
    if (!data) return new Set<string>();
    const sets = data.rooms.map((r) => unavailableFor(data, r.id));
    const all = new Set<string>();
    if (!sets.length) return all;
    for (const d of sets[0]) if (sets.every((s) => s.has(d))) all.add(d);
    return all;
  }, [data]);

  const maxGuests = data ? Math.max(...data.rooms.map((r) => r.max_guests)) : 4;

  const go = () => {
    const p = new URLSearchParams({ adults: String(guests.adults), children: String(guests.children), babies: String(guests.babies) });
    if (range.in && range.out) { p.set("in", range.in); p.set("out", range.out); }
    location.href = url(`reserver/?${p}`);
  };

  return (
    <div class="sb" ref={ref} role="search" aria-label="Rechercher des disponibilités">
      <button type="button" class={`sb-field ${panel === "dates" ? "is-active" : ""}`} onClick={() => setPanel(panel === "dates" ? "" : "dates")}>
        <span>Arrivée</span><strong>{range.in ? frShort(range.in) : "Quand ?"}</strong>
      </button>
      <button type="button" class={`sb-field ${panel === "dates" ? "is-active" : ""}`} onClick={() => setPanel(panel === "dates" ? "" : "dates")}>
        <span>Départ</span><strong>{range.out ? frShort(range.out) : "Quand ?"}</strong>
      </button>
      <button type="button" class={`sb-field sb-g ${panel === "guests" ? "is-active" : ""}`} onClick={() => setPanel(panel === "guests" ? "" : "guests")}>
        <span>Voyageurs</span><strong>{guestsLabel(guests)}</strong>
      </button>
      <button type="button" class="btn sb-go" onClick={go}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        Rechercher
      </button>

      {panel === "dates" && (
        <div class="sb-pop">
          <DateRangeCalendar value={range} unavailable={unavailable} months={mobile ? 1 : 2}
            maxDate={addDays(todayStr(), data?.settings.booking_window_days || 365)}
            onChange={(v) => { setRange(v); if (v.in && v.out) setPanel("guests"); }} />
        </div>
      )}
      {panel === "guests" && (
        <div class="sb-pop sb-guests">
          <GuestPicker value={guests} onChange={setGuests} max={maxGuests} />
          <button type="button" class="btn btn-block" onClick={go}>Voir les chambres disponibles</button>
        </div>
      )}
    </div>
  );
}
