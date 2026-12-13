import { useEffect, useMemo, useState } from "preact/hooks";
import "../../styles/booking.css";
import "../../styles/reserve.css";
import DateRangeCalendar, { frShort, type DateRange } from "./DateRangeCalendar";
import GuestPicker, { guestsLabel, type Guests } from "./GuestPicker";
import QuoteLines from "./QuoteLines";
import { bookedFor, ratesFor, unavailableFor, useBookingData, useMedia } from "./data";
import { createCheckout } from "../../lib/api";
import { DEMO, url } from "../../lib/config";
import { addDays, euro, nightsBetween, quote, todayStr } from "../../../supabase/functions/_shared/pricing.ts";

interface Props { covers: Record<string, string> }

export default function ReserveFlow({ covers }: Props) {
  const { data, error } = useBookingData();
  const mobile = useMedia("(max-width: 760px)");
  const [roomId, setRoomId] = useState("");
  const [range, setRange] = useState<DateRange>({ in: "", out: "" });
  const [guests, setGuests] = useState<Guests>({ adults: 2, children: 0, babies: 0 });
  const [bedChoice, setBedChoice] = useState("");
  const [editing, setEditing] = useState<"" | "dates" | "guests">("");
  const [form, setForm] = useState({ guest_name: "", email: "", phone: "", message: "", accept_terms: false });
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    setRoomId(p.get("room") || "");
    setRange({ in: p.get("in") || "", out: p.get("out") || "" });
    setGuests({ adults: Number(p.get("adults")) || 2, children: Number(p.get("children")) || 0, babies: Number(p.get("babies")) || 0 });
    setCancelled(p.get("cancelled") === "1");
    if (!p.get("in")) setEditing("dates");
    try {
      const saved = JSON.parse(sessionStorage.getItem("wv-guest") || "null");
      if (saved) setForm((f) => ({ ...f, ...saved, accept_terms: false }));
    } catch { /* */ }
  }, []);

  // Garde l'URL synchronisée (partage du lien, retour arrière)
  useEffect(() => {
    if (!range.in && !roomId) return;
    const p = new URLSearchParams();
    if (roomId) p.set("room", roomId);
    if (range.in) p.set("in", range.in);
    if (range.out) p.set("out", range.out);
    p.set("adults", String(guests.adults));
    p.set("children", String(guests.children));
    if (guests.babies) p.set("babies", String(guests.babies));
    history.replaceState(null, "", `?${p}`);
  }, [roomId, range, guests]);

  const room = data?.rooms.find((r) => r.id === roomId);
  const bedOptions = room?.bed_options || [];
  // Le choix de couchage ne vaut que pour la chambre sélectionnée
  useEffect(() => { setBedChoice(""); }, [roomId]);

  const unavailable = useMemo(() => {
    if (!data) return new Set<string>();
    if (room) return unavailableFor(data, room.id);
    const sets = data.rooms.map((r) => unavailableFor(data, r.id));
    const all = new Set<string>();
    if (sets.length) for (const d of sets[0]) if (sets.every((s) => s.has(d))) all.add(d);
    return all;
  }, [data, roomId]);

  const options = useMemo(() => {
    if (!data || !range.in || !range.out) return [];
    return data.rooms.map((r) => ({
      room: r,
      q: quote(r, ratesFor(data, r.id), data.settings, range.in, range.out, guests.adults, guests.children, bookedFor(data, r.id)),
    }));
  }, [data, range, guests]);

  const current = options.find((o) => o.room.id === roomId);
  const q = current?.q;
  const ready = !!(room && q && !q.errors.length);
  const maxGuests = room?.max_guests ?? (data ? Math.max(...data.rooms.map((r) => r.max_guests)) : 4);

  async function submit(e: Event) {
    e.preventDefault();
    setSubmitError("");
    if (!ready) return;
    if (bedOptions.length && !bedChoice) { setSubmitError("Choisissez la configuration du couchage."); return; }
    if (!form.accept_terms) { setSubmitError("Merci d'accepter les conditions générales de vente."); return; }
    setSending(true);
    try {
      try { sessionStorage.setItem("wv-guest", JSON.stringify({ guest_name: form.guest_name, email: form.email, phone: form.phone })); } catch { /* */ }
      const res = await createCheckout({ room_id: roomId, check_in: range.in, check_out: range.out, ...guests, bed_choice: bedOptions.length ? bedChoice : "", ...form });
      location.href = res.url;
    } catch (err) {
      setSubmitError((err as Error).message);
      setSending(false);
    }
  }

  if (error) return <p class="bw-error">Impossible de charger les disponibilités : {error}</p>;
  if (!data) return <p class="bw-loading rf-loading"><span class="spinner" /> Chargement des disponibilités…</p>;

  const set = (k: keyof typeof form) => (e: Event) => setForm({ ...form, [k]: (e.target as HTMLInputElement).type === "checkbox" ? (e.target as HTMLInputElement).checked : (e.target as HTMLInputElement).value });

  return (
    <div class="rf">
      {cancelled && <p class="rf-notice">Le paiement a été annulé : votre réservation n'est pas enregistrée. Vous pouvez réessayer ci-dessous.</p>}

      <div class="rf-grid">
        <div class="rf-main">
          {/* Étape 1 : séjour */}
          <section class="rf-step">
            <header><span class="rf-num">1</span><h2>Votre séjour</h2></header>
            <div class="rf-summary">
              <button type="button" class={`rf-pill ${editing === "dates" ? "is-active" : ""}`} onClick={() => setEditing(editing === "dates" ? "" : "dates")}>
                <span>Dates</span>
                <strong>{range.in && range.out ? `${frShort(range.in)} → ${frShort(range.out)} · ${nightsBetween(range.in, range.out).length} nuit(s)` : "Choisir"}</strong>
              </button>
              <button type="button" class={`rf-pill ${editing === "guests" ? "is-active" : ""}`} onClick={() => setEditing(editing === "guests" ? "" : "guests")}>
                <span>Voyageurs</span><strong>{guestsLabel(guests)}</strong>
              </button>
            </div>
            {editing === "dates" && (
              <div class="rf-panel">
                <DateRangeCalendar value={range} unavailable={unavailable} months={mobile ? 1 : 2}
                  maxDate={addDays(todayStr(), data.settings.booking_window_days || 365)}
                  onChange={(v) => { setRange(v); if (v.in && v.out) setEditing(""); }} />
              </div>
            )}
            {editing === "guests" && (
              <div class="rf-panel rf-panel-narrow">
                <GuestPicker value={guests} onChange={setGuests} max={maxGuests} />
                <button type="button" class="btn btn-ghost" onClick={() => setEditing("")}>Valider</button>
              </div>
            )}
          </section>

          {/* Étape 2 : logement */}
          <section class="rf-step">
            <header><span class="rf-num">2</span><h2>Votre chambre</h2></header>
            {!range.in || !range.out ? (
              <p class="muted">Choisissez vos dates pour voir les chambres disponibles et leur prix.</p>
            ) : (
              <div class="rf-rooms">
                {options.map(({ room: r, q: oq }) => {
                  const ok = !oq.errors.length;
                  return (
                    <button type="button" key={r.id} class={`rf-room ${roomId === r.id ? "is-selected" : ""} ${ok ? "" : "is-off"}`} disabled={!ok}
                      style={{ "--c": r.color }} onClick={() => setRoomId(r.id)}>
                      <img src={covers[r.id] || ""} alt="" loading="lazy" width="160" height="120" />
                      <div class="rf-room-txt">
                        <strong>{r.name}</strong>
                        <span>{r.size_m2} m² · {r.bed} · jusqu'à {r.max_guests} pers.</span>
                        {ok ? <em>{euro(oq.total)} <small>pour {oq.nights} nuit(s), tout compris</small></em> : <em class="rf-off">{oq.errors[0]}</em>}
                      </div>
                      <span class="rf-radio" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Étape 3 : coordonnées */}
          <section class={`rf-step ${ready ? "" : "is-locked"}`}>
            <header><span class="rf-num">3</span><h2>Vos coordonnées</h2></header>
            <form class="rf-form" onSubmit={submit}>
              <label class="field"><span>Nom et prénom</span><input required autocomplete="name" value={form.guest_name} onInput={set("guest_name")} disabled={!ready} /></label>
              <div class="rf-2">
                <label class="field"><span>E-mail</span><input required type="email" autocomplete="email" value={form.email} onInput={set("email")} disabled={!ready} /></label>
                <label class="field"><span>Téléphone</span><input required type="tel" autocomplete="tel" value={form.phone} onInput={set("phone")} disabled={!ready} /></label>
              </div>
              {bedOptions.length > 0 && (
                <fieldset class="rf-beds">
                  <legend>Couchage souhaité</legend>
                  {bedOptions.map((o) => (
                    <label class={`rf-bed ${bedChoice === o ? "is-on" : ""}`}>
                      <input type="radio" name="bed_choice" value={o} required checked={bedChoice === o} onChange={() => setBedChoice(o)} disabled={!ready} />
                      <span>{o}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <label class="field"><span>Un mot pour Evelyne (facultatif)</span>
                <textarea maxLength={1000} placeholder="Heure d'arrivée, allergies, lit bébé, occasion particulière…" value={form.message} onInput={set("message")} disabled={!ready} />
              </label>
              <label class="check">
                <input type="checkbox" checked={form.accept_terms} onChange={set("accept_terms")} disabled={!ready} />
                <span>J'accepte les <a href={url("conditions-generales-de-vente/")} target="_blank">conditions générales de vente</a> et la <a href={url("politique-de-confidentialite/")} target="_blank">politique de confidentialité</a>.
                  Annulation gratuite jusqu'à {data.settings.free_cancellation_days} jours avant l'arrivée.</span>
              </label>
              {submitError && <p class="bw-error">{submitError}</p>}
              <button class="btn btn-lg btn-block" disabled={!ready || sending}>
                {sending ? <><span class="spinner" /> Redirection vers le paiement…</> : ready ? `Payer ${euro(q!.total)} et confirmer` : "Complétez les étapes 1 et 2"}
              </button>
              <p class="rf-secure">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                {DEMO ? "Mode démo : aucun paiement réel ne sera effectué." : "Paiement sécurisé par carte bancaire (Stripe)"}
              </p>
            </form>
          </section>
        </div>

        <aside class="rf-aside">
          <div class="card rf-recap">
            {room ? (
              <>
                <img src={covers[room.id] || ""} alt={room.name} width="480" height="300" />
                <div class="rf-recap-body">
                  <p class="eyebrow" style={{ color: room.color }}>Chambre d'hôtes</p>
                  <h3>{room.name}</h3>
                  <p class="small muted">{room.tagline}</p>
                  {range.in && range.out && (
                    <p class="rf-dates">
                      <span><small>Arrivée</small>{frShort(range.in)}<br /><small>dès {data.settings.checkin_from.replace(":00", "h").replace(":", "h")}</small></span>
                      <span><small>Départ</small>{frShort(range.out)}<br /><small>avant {data.settings.checkout_until.replace(":00", "h").replace(":", "h")}</small></span>
                    </p>
                  )}
                  {q && !q.errors.length && <QuoteLines q={q} />}
                  {q && q.errors.length > 0 && <p class="bw-error">{q.errors[0]}</p>}
                </div>
              </>
            ) : (
              <div class="rf-recap-body">
                <h3>Récapitulatif</h3>
                <p class="muted small">Sélectionnez vos dates et votre chambre : le prix total, petit-déjeuner et ménage inclus, s'affichera ici.</p>
              </div>
            )}
          </div>
          <ul class="rf-perks">
            <li>Réservation directe, sans frais de plateforme</li>
            <li>Petit-déjeuner maison inclus</li>
            <li>Échange direct avec votre hôte</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
