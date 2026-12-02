import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { useAdmin, ACTIVE, fr, go } from "./store";
import { Drawer, Field, Icon } from "./ui";
import { BookingForm } from "./Bookings";
import { admin } from "../lib/api";
import { addDays, diffDays, euro, nightsBetween, todayStr } from "../../supabase/functions/_shared/pricing.ts";
import type { Booking } from "../lib/types";

const DAYS = 42;
const DOW = ["di", "lu", "ma", "me", "je", "ve", "sa"];

interface Sel { room: string; from: string; to: string } // nuits incluses (to = dernière nuit)

export default function CalendarView() {
  const { state, reload, toast } = useAdmin();
  const [start, setStart] = useState(() => addDays(todayStr(), -2));
  const [sel, setSel] = useState<Sel | null>(null);
  const [dragging, setDragging] = useState(false);
  const [panel, setPanel] = useState(false);
  const [newBooking, setNewBooking] = useState<Partial<Booking> | null>(null);
  const anchor = useRef<{ room: string; d: string } | null>(null);
  const t = todayStr();

  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(start, i)), [start]);

  useEffect(() => {
    const up = () => {
      if (anchor.current && dragging) { setDragging(false); setPanel(true); }
      anchor.current = null;
    };
    // Sur mobile, un défilement annule le geste : on n'ouvre rien
    const cancel = () => { if (anchor.current) { anchor.current = null; setDragging(false); setSel(null); } };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
    return () => { removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel); };
  }, [dragging]);

  const onDown = (room: string, d: string, e: PointerEvent) => {
    if (e.button !== 0) return;
    anchor.current = { room, d };
    setSel({ room, from: d, to: d });
    setDragging(true);
  };
  const onEnter = (room: string, d: string) => {
    if (!dragging || !anchor.current || anchor.current.room !== room) return;
    const a = anchor.current.d;
    setSel({ room, from: a < d ? a : d, to: a < d ? d : a });
  };

  const isSel = (room: string, d: string) => !!sel && (sel.room === room || panelAll) && d >= sel.from && d <= sel.to;
  const [panelAll, setPanelAll] = useState(false);

  const monthLabel = new Date(days[10] + "T12:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div class="ad-page ad-cal-page">
      <header class="ad-page-head">
        <div>
          <p class="ad-kicker">Disponibilités &amp; tarifs</p>
          <h1 class="ad-cap">{monthLabel}</h1>
        </div>
        <div class="ad-toolbar">
          <button type="button" class="ad-icon-btn" onClick={() => setStart(addDays(start, -14))} aria-label="Deux semaines plus tôt"><Icon name="left" /></button>
          <button type="button" class="btn btn-ghost btn-sm" onClick={() => setStart(addDays(t, -2))}>Aujourd'hui</button>
          <button type="button" class="ad-icon-btn" onClick={() => setStart(addDays(start, 14))} aria-label="Deux semaines plus tard"><Icon name="right" /></button>
          <input type="month" class="ad-input ad-month" value={start.slice(0, 7)} onChange={(e) => { const v = (e.target as HTMLInputElement).value; if (v) setStart(v + "-01"); }} aria-label="Aller au mois" />
          <button type="button" class="btn btn-sm" onClick={() => setNewBooking({ check_in: t, check_out: addDays(t, 1), room_id: state.rooms[0]?.id })}><Icon name="plus" size={16} /> Réservation</button>
        </div>
      </header>

      <p class="ad-help">Cliquez sur une date, ou faites glisser sur plusieurs jours, pour changer le prix, fermer des dates ou bloquer une chambre. Cliquez sur une réservation pour l'ouvrir.</p>

      <div class="ad-cal-wrap">
        <div class="ad-cal" style={{ "--days": DAYS }}>
          {/* En-tête */}
          <div class="ad-cal-corner" />
          <div class="ad-cal-head">
            {days.map((d) => {
              const wd = new Date(d + "T12:00:00Z").getUTCDay();
              return (
                <div class={`ad-cal-day ${wd === 0 || wd === 6 ? "is-we" : ""} ${d === t ? "is-today" : ""}`}>
                  {d.endsWith("-01") && <span class="ad-cal-m">{fr(d, { month: "short" })}</span>}
                  <small>{DOW[wd]}</small>
                  <b>{Number(d.slice(8))}</b>
                </div>
              );
            })}
          </div>

          {/* Lignes par chambre */}
          {state.rooms.map((r) => {
            const rates = state.rates[r.id] || {};
            const bookings = state.bookings.filter((b) => b.room_id === r.id && ACTIVE.includes(b.status));
            return (
              <>
                <div class="ad-cal-room" style={{ "--c": r.color }}>
                  <i /><span>{r.name}</span><small>{euro(r.base_price)}</small>
                </div>
                <div class="ad-cal-row" onPointerLeave={() => { /* garde la sélection */ }}>
                  {days.map((d) => {
                    const rate = rates[d];
                    const wd = new Date(d + "T12:00:00Z").getUTCDay();
                    const custom = rate?.price != null;
                    return (
                      <button type="button"
                        class={`ad-cell ${wd === 0 || wd === 6 ? "is-we" : ""} ${d < t ? "is-past" : ""} ${rate?.closed ? "is-closed" : ""} ${isSel(r.id, d) ? "is-sel" : ""}`}
                        onPointerDown={(e) => onDown(r.id, d, e as any)}
                        onPointerEnter={() => onEnter(r.id, d)}
                        onClick={() => { if (!dragging) { setSel({ room: r.id, from: d, to: d }); setPanel(true); } }}
                        aria-label={`${r.name}, ${fr(d, { weekday: "long", day: "numeric", month: "long" })}`}
                      >
                        <span class={custom ? "is-custom" : ""}>{rate?.closed ? "fermé" : Math.round(custom ? Number(rate!.price) : r.base_price)}</span>
                        {(rate?.min_nights || 0) > 1 && <em>{rate!.min_nights}n</em>}
                      </button>
                    );
                  })}
                  {bookings.map((b) => {
                    const s = diffDays(start, b.check_in) + 0.5;
                    const e = diffDays(start, b.check_out) + 0.5;
                    const vs = Math.max(s, 0), ve = Math.min(e, DAYS);
                    if (ve <= 0 || vs >= DAYS) return null;
                    return (
                      <button type="button" key={b.id}
                        class={`ad-bar is-${b.status} ${s < 0 ? "cut-l" : ""} ${e > DAYS ? "cut-r" : ""}`}
                        style={{ "--x": vs, "--w": ve - vs, "--c": r.color }}
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={() => go(`bookings/${b.id}`)}
                        title={`${b.guest_name} · ${fr(b.check_in)} → ${fr(b.check_out)}`}
                      >
                        <span>{b.status === "blocked" ? (b.source === "ical" ? `↻ ${b.guest_name || "Externe"}` : `⊘ ${b.guest_name || "Bloqué"}`) : b.guest_name || b.ref}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            );
          })}
        </div>
      </div>

      <ul class="ad-legend">
        <li><i class="lg-ok" />Réservation</li>
        <li><i class="lg-pending" />Paiement en cours</li>
        <li><i class="lg-blocked" />Bloqué / Booking / Airbnb</li>
        <li><i class="lg-closed" />Fermé à la vente</li>
        <li><b class="lg-custom">135</b>Prix personnalisé</li>
      </ul>

      {sel && (
        <RangePanel open={panel} sel={sel} all={panelAll} setAll={setPanelAll} onClose={() => { setPanel(false); setSel(null); setPanelAll(false); }}
          onChange={setSel}
          onBook={(b) => { setPanel(false); setNewBooking(b); }}
          onSaved={async (msg) => { await reload(); toast(msg); setPanel(false); setSel(null); setPanelAll(false); }} />
      )}
      <Drawer open={!!newBooking} onClose={() => setNewBooking(null)} title={newBooking?.status === "blocked" ? "Bloquer des dates" : "Nouvelle réservation"}>
        {newBooking && <BookingForm initial={newBooking} onDone={async () => { setNewBooking(null); await reload(); toast("Enregistré"); }} />}
      </Drawer>
    </div>
  );
}

function RangePanel({ open, sel, all, setAll, onClose, onChange, onSaved, onBook }: {
  open: boolean; sel: Sel; all: boolean; setAll: (v: boolean) => void; onClose: () => void; onChange: (s: Sel) => void;
  onSaved: (msg: string) => void; onBook: (b: Partial<Booking>) => void;
}) {
  const { state, toast } = useAdmin();
  const room = state.rooms.find((r) => r.id === sel.room)!;
  const dates = nightsBetween(sel.from, addDays(sel.to, 1));
  const first = state.rates[room.id]?.[sel.from] || {};
  const [price, setPrice] = useState<string>(first.price != null ? String(first.price) : "");
  const [minN, setMinN] = useState<string>(first.min_nights ? String(first.min_nights) : "");
  const [closed, setClosed] = useState<boolean>(!!first.closed);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const f = state.rates[room.id]?.[sel.from] || {};
    setPrice(f.price != null ? String(f.price) : "");
    setMinN(f.min_nights ? String(f.min_nights) : "");
    setClosed(!!f.closed);
  }, [sel.room, sel.from]);

  const rooms = all ? state.rooms.map((r) => r.id) : [room.id];
  const booked = state.bookings.filter((b) => rooms.includes(b.room_id) && ACTIVE.includes(b.status) && b.check_in <= sel.to && b.check_out > sel.from);

  async function save(reset = false) {
    setBusy(true);
    try {
      if (reset) await admin.setRates(rooms, dates, null);
      else await admin.setRates(rooms, dates, { price: price === "" ? null : Number(price), min_nights: minN === "" ? null : Number(minN), closed });
      onSaved(reset ? "Tarif de base rétabli" : `${dates.length} nuit(s) mises à jour`);
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  }

  return (
    <Drawer open={open} onClose={onClose} title={<>{all ? "Toutes les chambres" : room.name}<small class="ad-sub">{dates.length} nuit{dates.length > 1 ? "s" : ""} · du {fr(sel.from)} au {fr(addDays(sel.to, 1))}</small></>}>
      <div class="ad-form">
        <div class="ad-2">
          <Field label="Première nuit"><input class="ad-input" type="date" value={sel.from} onChange={(e) => { const v = (e.target as HTMLInputElement).value; if (v) onChange({ ...sel, from: v, to: v > sel.to ? v : sel.to }); }} /></Field>
          <Field label="Dernière nuit"><input class="ad-input" type="date" value={sel.to} min={sel.from} onChange={(e) => { const v = (e.target as HTMLInputElement).value; if (v) onChange({ ...sel, to: v }); }} /></Field>
        </div>
        <label class="ad-check"><input type="checkbox" checked={all} onChange={(e) => setAll((e.target as HTMLInputElement).checked)} /> Appliquer à toutes les chambres</label>

        {booked.length > 0 && (
          <p class="ad-note">Déjà réservé sur ces dates : {booked.map((b) => `${b.guest_name || b.ref} (${fr(b.check_in)} → ${fr(b.check_out)})`).join(", ")}.</p>
        )}

        <fieldset class="ad-fieldset">
          <legend>Prix &amp; règles</legend>
          <div class="ad-2">
            <Field label="Prix par nuit (€)" hint={`Tarif de base : ${euro(room.base_price)}`}>
              <input class="ad-input" type="number" min="0" step="1" inputMode="numeric" placeholder={String(room.base_price)} value={price} onInput={(e) => setPrice((e.target as HTMLInputElement).value)} />
            </Field>
            <Field label="Séjour minimum (nuits)" hint="Pour une arrivée ce jour-là">
              <input class="ad-input" type="number" min="1" step="1" inputMode="numeric" placeholder={String(room.min_nights)} value={minN} onInput={(e) => setMinN((e.target as HTMLInputElement).value)} />
            </Field>
          </div>
          <div class="ad-switch-row">
            <span><strong>{closed ? "Fermé à la vente" : "Ouvert à la réservation"}</strong><small>{closed ? "Ces nuits ne sont pas réservables sur le site." : "Les voyageurs peuvent réserver ces nuits."}</small></span>
            <button type="button" role="switch" aria-checked={!closed} class={`ad-switch ${!closed ? "is-on" : ""}`} onClick={() => setClosed(!closed)}><i /></button>
          </div>
          <div class="ad-actions">
            <button type="button" class="btn" disabled={busy} onClick={() => save()}>{busy ? <span class="spinner" /> : "Enregistrer"}</button>
            <button type="button" class="btn btn-ghost" disabled={busy} onClick={() => save(true)}>Revenir au tarif de base</button>
          </div>
        </fieldset>

        {!all && (
          <fieldset class="ad-fieldset">
            <legend>Ou bien</legend>
            <div class="ad-actions">
              <button type="button" class="btn btn-ghost" onClick={() => onBook({ room_id: room.id, check_in: sel.from, check_out: addDays(sel.to, 1), status: "confirmed", source: "manual" })}>
                <Icon name="plus" size={16} /> Ajouter une réservation
              </button>
              <button type="button" class="btn btn-ghost" onClick={() => onBook({ room_id: room.id, check_in: sel.from, check_out: addDays(sel.to, 1), status: "blocked", source: "manual", guest_name: "Indisponible" })}>
                <Icon name="lock" size={16} /> Bloquer la chambre
              </button>
            </div>
            <p class="ad-help">Une réservation prise par téléphone ? Ajoutez-la ici pour bloquer les dates sur le site et sur Booking/Airbnb.</p>
          </fieldset>
        )}
      </div>
    </Drawer>
  );
}
