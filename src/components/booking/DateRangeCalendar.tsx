import { useMemo, useState } from "preact/hooks";
import { addDays, nightsBetween, todayStr } from "../../../supabase/functions/_shared/pricing.ts";

export interface DateRange { in: string; out: string }

interface Props {
  value: DateRange;
  onChange: (v: DateRange) => void;
  /** nuits indisponibles (date de début de nuit) */
  unavailable: Set<string>;
  prices?: Record<string, number>;
  minNights?: (checkIn: string) => number;
  months?: number;
  maxDate?: string;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DAYS = ["lu", "ma", "me", "je", "ve", "sa", "di"];

function monthMatrix(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7; // lundi = 0
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= days; d++) cells.push(new Date(Date.UTC(year, month, d)).toISOString().slice(0, 10));
  return cells;
}

export function frShort(d: string) {
  if (!d) return "";
  return new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
}

export default function DateRangeCalendar({ value, onChange, unavailable, prices, minNights, months = 2, maxDate }: Props) {
  const today = todayStr();
  const start = value.in || today;
  const [cursor, setCursor] = useState(() => {
    const [y, m] = start.split("-").map(Number);
    return { y, m: m - 1 };
  });
  const [hover, setHover] = useState<string>("");

  // Date de départ maximale possible après l'arrivée sélectionnée (première nuit indisponible)
  const maxCheckout = useMemo(() => {
    if (!value.in || value.out) return "";
    let d = value.in;
    for (let i = 0; i < 400; i++) {
      d = addDays(d, 1);
      if (unavailable.has(d) || (maxDate && d > maxDate)) return d;
    }
    return d;
  }, [value.in, value.out, unavailable]);

  const selectingOut = !!value.in && !value.out;
  const minN = value.in && minNights ? minNights(value.in) : 1;

  function state(d: string) {
    const past = d < today;
    const nightFree = !unavailable.has(d) && !past && (!maxDate || d <= maxDate);
    if (selectingOut) {
      if (d <= value.in) return { disabled: !nightFree, reason: "" };
      const tooShort = nightsBetween(value.in, d).length < minN;
      const tooFar = d > maxCheckout;
      return { disabled: tooFar || tooShort, reason: tooShort && !tooFar ? `Minimum ${minN} nuits` : "" };
    }
    return { disabled: !nightFree, reason: "" };
  }

  function pick(d: string) {
    const s = state(d);
    if (s.disabled) return;
    if (!value.in || value.out || d <= value.in) onChange({ in: d, out: "" });
    else onChange({ in: value.in, out: d });
  }

  const rangeEnd = value.out || (selectingOut && hover > value.in && hover <= maxCheckout ? hover : "");
  const canPrev = cursor.y * 12 + cursor.m > Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;

  const shift = (n: number) => setCursor((c) => {
    const t = c.y * 12 + c.m + n;
    return { y: Math.floor(t / 12), m: t % 12 };
  });

  return (
    <div class="drc">
      <div class="drc-nav">
        <button type="button" class="drc-arrow" onClick={() => shift(-1)} disabled={!canPrev} aria-label="Mois précédent">‹</button>
        <button type="button" class="drc-arrow" onClick={() => shift(1)} aria-label="Mois suivant">›</button>
      </div>
      <div class="drc-months" style={{ "--n": months }}>
        {Array.from({ length: months }, (_, i) => {
          const t = cursor.y * 12 + cursor.m + i;
          const y = Math.floor(t / 12), m = t % 12;
          return (
            <div class="drc-month" key={`${y}-${m}`}>
              <p class="drc-title">{MONTHS[m]} {y}</p>
              <div class="drc-grid">
                {DAYS.map((d) => <span class="drc-dow" key={d}>{d}</span>)}
                {monthMatrix(y, m).map((d, j) => {
                  if (!d) return <span key={j} />;
                  const s = state(d);
                  const isStart = d === value.in;
                  const isEnd = d === rangeEnd;
                  const inRange = value.in && rangeEnd && d > value.in && d < rangeEnd;
                  const cls = ["drc-day", s.disabled && "is-disabled", d < today && "is-past", isStart && "is-start", isEnd && "is-end", inRange && "is-range", d === today && "is-today"].filter(Boolean).join(" ");
                  return (
                    <button type="button" key={d} class={cls} disabled={s.disabled && !isStart} title={s.reason || undefined}
                      onClick={() => pick(d)} onMouseEnter={() => setHover(d)} aria-label={d} aria-pressed={isStart || isEnd}>
                      <span class="n">{Number(d.slice(8))}</span>
                      {prices && !s.disabled && !unavailable.has(d) && d >= today && prices[d] != null && <span class="p">{Math.round(prices[d])}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div class="drc-foot">
        <span class="drc-hint">{!value.in ? "Sélectionnez votre date d'arrivée" : !value.out ? (minN > 1 ? `Date de départ · minimum ${minN} nuits` : "Sélectionnez votre date de départ") : `${nightsBetween(value.in, value.out).length} nuit(s) · du ${frShort(value.in)} au ${frShort(value.out)}`}</span>
        {(value.in || value.out) && <button type="button" class="drc-clear" onClick={() => onChange({ in: "", out: "" })}>Effacer</button>}
      </div>
    </div>
  );
}
