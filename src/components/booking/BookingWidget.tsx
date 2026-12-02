import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import "../../styles/booking.css";
import DateRangeCalendar, { frShort, type DateRange } from "./DateRangeCalendar";
import GuestPicker, { guestsLabel, type Guests } from "./GuestPicker";
import QuoteLines from "./QuoteLines";
import { bookedFor, priceMap, ratesFor, unavailableFor, useBookingData, useMedia } from "./data";
import { url } from "../../lib/config";
import { euro, quote, addDays, todayStr } from "../../../supabase/functions/_shared/pricing.ts";

interface Props {
  roomId: string;
  basePrice: number;
  maxGuests: number;
}

export default function BookingWidget({ roomId, basePrice, maxGuests }: Props) {
  const { data, error } = useBookingData();
  const [range, setRange] = useState<DateRange>({ in: "", out: "" });
  const [guests, setGuests] = useState<Guests>({ adults: 2, children: 0, babies: 0 });
  const [panel, setPanel] = useState<"" | "dates" | "guests">("");
  const [sheet, setSheet] = useState(false);
  const mobile = useMedia("(max-width: 900px)");
  const ref = useRef<HTMLDivElement>(null);

  // Pré-remplissage depuis l'URL (?in=&out=&adults=)
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get("in")) setRange({ in: p.get("in")!, out: p.get("out") || "" });
    if (p.get("adults")) setGuests((g) => ({ ...g, adults: Math.min(maxGuests, Number(p.get("adults")) || 2), children: Number(p.get("children")) || 0 }));
  }, []);

  // Ferme les panneaux au clic extérieur (bureau)
  useEffect(() => {
    if (mobile) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setPanel(""); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [mobile]);

  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
  }, [sheet]);

  const room = data?.rooms.find((r) => r.id === roomId);
  const unavailable = useMemo(() => (data ? unavailableFor(data, roomId) : new Set<string>()), [data]);
  const rates = data ? ratesFor(data, roomId) : {};
  const prices = useMemo(() => (room ? priceMap(room, rates) : undefined), [room, data]);
  const max = room?.max_guests ?? maxGuests;
  const minNights = (d: string) => Math.max(room?.min_nights || 1, rates[d]?.min_nights || 0);

  const q = room && data && range.in && range.out
    ? quote(room, rates, data.settings, range.in, range.out, guests.adults, guests.children, bookedFor(data, roomId))
    : null;

  const onRange = (v: DateRange) => {
    setRange(v);
    if (v.in && v.out && !mobile) setPanel("guests");
  };

  const href = q && !q.errors.length
    ? url(`reserver/?room=${roomId}&in=${range.in}&out=${range.out}&adults=${guests.adults}&children=${guests.children}&babies=${guests.babies}`)
    : "";

  const price = room?.base_price ?? basePrice;

  const body = (
    <div class="bw-body">
      <div class="bw-fields">
        <button type="button" class={`bw-field ${panel === "dates" ? "is-active" : ""}`} onClick={() => setPanel(panel === "dates" ? "" : "dates")}>
          <span>Arrivée</span><strong>{range.in ? frShort(range.in) : "Ajouter"}</strong>
        </button>
        <button type="button" class={`bw-field ${panel === "dates" ? "is-active" : ""}`} onClick={() => setPanel(panel === "dates" ? "" : "dates")}>
          <span>Départ</span><strong>{range.out ? frShort(range.out) : "Ajouter"}</strong>
        </button>
        <button type="button" class={`bw-field bw-wide ${panel === "guests" ? "is-active" : ""}`} onClick={() => setPanel(panel === "guests" ? "" : "guests")}>
          <span>Voyageurs</span><strong>{guestsLabel(guests)}</strong>
        </button>
      </div>

      {panel === "dates" && (
        <div class="bw-panel">
          {!data && !error && <p class="bw-loading"><span class="spinner" /> Chargement des disponibilités…</p>}
          {error && <p class="bw-error">{error}</p>}
          {data && (
            <DateRangeCalendar value={range} onChange={onRange} unavailable={unavailable} prices={prices} minNights={minNights} months={1}
              maxDate={addDays(todayStr(), data.settings.booking_window_days || 365)} />
          )}
        </div>
      )}
      {panel === "guests" && (
        <div class="bw-panel">
          <GuestPicker value={guests} onChange={setGuests} max={max} />
          <button type="button" class="btn btn-ghost btn-block" onClick={() => setPanel("")}>Valider</button>
        </div>
      )}

      {q && q.errors.length > 0 && <p class="bw-error">{q.errors[0]}</p>}
      {q && !q.errors.length && <QuoteLines q={q} />}

      {href ? (
        <a class="btn btn-lg btn-block" href={href}>Réserver · {euro(q!.total)}</a>
      ) : (
        <button type="button" class="btn btn-lg btn-block" onClick={() => setPanel("dates")}>Vérifier les disponibilités</button>
      )}
      <p class="bw-reassure">Aucun débit à cette étape · Paiement sécurisé · Annulation gratuite jusqu'à {data?.settings.free_cancellation_days ?? 7} jours avant</p>
    </div>
  );

  return (
    <div ref={ref}>
      <aside class="bw card" aria-label="Réserver ce logement">
        <div class="bw-head">
          <p class="bw-price"><strong>{euro(price)}</strong> <span>/ nuit</span></p>
          <p class="bw-incl">Petit-déjeuner inclus · 2 pers.</p>
        </div>
        {!mobile && body}
        {mobile && <button type="button" class="btn btn-lg btn-block" onClick={() => { setSheet(true); setPanel("dates"); }}>Voir les disponibilités</button>}
      </aside>

      {mobile && (
        <div class="bw-bar">
          <div>
            <p class="bw-price"><strong>{euro(q && !q.errors.length ? q.total : price)}</strong> <span>{q && !q.errors.length ? `${q.nights} nuit(s)` : "/ nuit"}</span></p>
            <p class="bw-incl">{range.in && range.out ? `${frShort(range.in)} → ${frShort(range.out)}` : "Petit-déjeuner inclus"}</p>
          </div>
          {href ? <a class="btn" href={href}>Réserver</a> : <button type="button" class="btn" onClick={() => { setSheet(true); setPanel("dates"); }}>Disponibilités</button>}
        </div>
      )}

      {mobile && sheet && (
        <div class="bw-sheet" role="dialog" aria-modal="true" aria-label="Réserver">
          <div class="bw-sheet-head">
            <button type="button" class="bw-close" onClick={() => setSheet(false)} aria-label="Fermer">×</button>
            <p>Vos dates</p>
          </div>
          <div class="bw-sheet-body">{body}</div>
        </div>
      )}
    </div>
  );
}
