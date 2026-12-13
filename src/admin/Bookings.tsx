import { useMemo, useState } from "preact/hooks";
import { useAdmin, ACTIVE, fr, go, guestOf, roomOf, staysOf, SOURCE_LABEL, STATUS_LABEL } from "./store";
import { draftFromBooking, InvoiceEditor } from "./Invoices";
import { Badge, Drawer, Empty, Field, Icon, statusTone } from "./ui";
import { admin } from "../lib/api";
import { DEMO, url } from "../lib/config";
import { addDays, diffDays, euro, nightsBetween, quote, todayStr } from "../../supabase/functions/_shared/pricing.ts";
import type { Booking } from "../lib/types";

const TABS = [
  ["upcoming", "À venir"],
  ["current", "En cours"],
  ["past", "Passées"],
  ["cancelled", "Annulées"],
  ["blocked", "Blocages"],
] as const;

export default function Bookings({ openId }: { openId?: string }) {
  const { state } = useAdmin();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("upcoming");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const t = todayStr();

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return state.bookings
      .filter((b) => {
        if (s) return [b.guest_name, b.email, b.ref, b.phone].some((v) => (v || "").toLowerCase().includes(s));
        if (tab === "blocked") return b.status === "blocked" && b.check_out >= t;
        if (b.status === "blocked") return false;
        if (tab === "cancelled") return b.status === "cancelled" || b.status === "refunded";
        if (b.status === "cancelled" || b.status === "refunded") return false;
        if (tab === "upcoming") return b.check_in > t;
        if (tab === "current") return b.check_in <= t && b.check_out >= t;
        return b.check_out < t;
      })
      .sort((a, b) => (tab === "past" || tab === "cancelled" ? b.check_in.localeCompare(a.check_in) : a.check_in.localeCompare(b.check_in)));
  }, [state.bookings, tab, q]);

  const open = openId ? state.bookings.find((b) => b.id === openId) : undefined;

  return (
    <div class="ad-page">
      <header class="ad-page-head">
        <div><p class="ad-kicker">Séjours</p><h1>Réservations</h1></div>
        <button type="button" class="btn" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Nouvelle réservation</button>
      </header>

      <div class="ad-filters">
        <div class="ad-tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button type="button" role="tab" aria-selected={tab === k && !q} class={tab === k && !q ? "is-on" : ""} onClick={() => { setTab(k); setQ(""); }}>{label}</button>
          ))}
        </div>
        <input class="ad-input ad-search" type="search" placeholder="Rechercher un nom, un e-mail, une référence…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </div>

      <div class="ad-card ad-table-card">
        {list.length === 0 ? <Empty>Aucune réservation ici.</Empty> : (
          <table class="ad-table">
            <thead><tr><th>Voyageur</th><th>Chambre</th><th>Dates</th><th class="num">Montant</th><th>Statut</th></tr></thead>
            <tbody>
              {list.map((b) => {
                const r = roomOf(state, b.room_id);
                const n = nightsBetween(b.check_in, b.check_out).length;
                return (
                  <tr key={b.id} onClick={() => go(`bookings/${b.id}`)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go(`bookings/${b.id}`)}>
                    <td data-label="Voyageur"><strong>{b.guest_name || "—"}</strong><small>{b.ref} · {SOURCE_LABEL[b.source] || b.source}</small></td>
                    <td data-label="Chambre"><span class="ad-dot" style={{ background: r?.color }} /> {r?.name}</td>
                    <td data-label="Dates">{fr(b.check_in)} → {fr(b.check_out)}<small>{n} nuit{n > 1 ? "s" : ""} · {b.adults + b.children} pers.</small></td>
                    <td data-label="Montant" class="num">{b.status === "blocked" ? "—" : euro(Number(b.amount_paid || b.amount_total))}</td>
                    <td data-label="Statut"><Badge tone={statusTone(b.status)}>{STATUS_LABEL[b.status]}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Drawer open={creating} onClose={() => setCreating(false)} title="Nouvelle réservation">
        {creating && <BookingForm initial={{ room_id: state.rooms[0]?.id, check_in: addDays(t, 1), check_out: addDays(t, 2), status: "confirmed", source: "manual" }} onDone={() => setCreating(false)} />}
      </Drawer>
      <Drawer open={!!open} onClose={() => go("bookings")} title={open ? (open.guest_name || open.ref) : ""} wide>
        {open && <BookingDetail b={open} />}
      </Drawer>
    </div>
  );
}

// ---------------------------------------------------------------- Fiche réservation
function BookingDetail({ b }: { b: Booking }) {
  const { state, reload, toast } = useAdmin();
  const r = roomOf(state, b.room_id);
  const n = nightsBetween(b.check_in, b.check_out).length;
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [invoicing, setInvoicing] = useState(false);
  const [note, setNote] = useState(b.note || "");
  const msgs = state.messages.filter((m) => m.booking_id === b.id);
  const guestUrl = b.access_token ? `${location.origin}${url(`ma-reservation/?ref=${b.ref}&t=${b.access_token}`)}` : "";

  // Remboursement suggéré selon la politique d'annulation
  const daysBefore = diffDays(todayStr(), b.check_in);
  const paid = Number(b.amount_paid || 0) - Number(b.amount_refunded || 0);
  const suggested = daysBefore >= state.settings.free_cancellation_days ? paid : Math.round(paid * state.settings.late_cancellation_refund_pct) / 100;
  const [refund, setRefund] = useState(String(suggested));
  const [busy, setBusy] = useState(false);

  if (editing) return <BookingForm initial={b} onDone={() => setEditing(false)} />;
  if (invoicing) return <InvoiceEditor draft={draftFromBooking(state, b)} onDone={(inv) => { setInvoicing(false); if (inv) go(`invoices/${inv.id}`); }} />;

  const guest = guestOf(state, b.guest_id);
  const visits = guest ? staysOf(state, guest.id).filter((x) => x.status === "confirmed").length : 0;
  const invoice = state.invoices.find((i) => i.booking_id === b.id && i.kind === "invoice" && !state.invoices.some((c) => c.credit_of === i.id));

  async function doCancel() {
    setBusy(true);
    try {
      await admin.cancelBooking(b.id, Math.max(0, Number(refund) || 0));
      await reload();
      toast(Number(refund) > 0 ? `Annulée, ${euro(Number(refund))} remboursés` : "Réservation annulée");
      setCancelling(false);
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  }

  return (
    <div class="ad-detail">
      <div class="ad-detail-top" style={{ "--c": r?.color }}>
        <Badge tone={statusTone(b.status)}>{STATUS_LABEL[b.status]}</Badge>
        <span class="small">Réf. {b.ref} · {SOURCE_LABEL[b.source] || b.source} · créée le {new Date(b.created_at).toLocaleDateString("fr-FR")}</span>
      </div>

      <div class="ad-stay">
        <div><small>Arrivée</small><strong>{fr(b.check_in, { weekday: "short", day: "numeric", month: "long" })}</strong></div>
        <span class="ad-stay-n">{n} nuit{n > 1 ? "s" : ""}</span>
        <div><small>Départ</small><strong>{fr(b.check_out, { weekday: "short", day: "numeric", month: "long" })}</strong></div>
      </div>

      {guest && (
        <a class="ad-guest-link" href={`#guests/${guest.id}`}>
          <Icon name="user" size={18} />
          <span><strong>{guest.name}</strong><small>{visits > 1 ? `Déjà venu·e : ${visits} séjours` : "Premier séjour"}{guest.preferences ? ` · ${guest.preferences}` : ""}</small></span>
          <span aria-hidden="true">→</span>
        </a>
      )}

      <dl class="ad-dl">
        <div><dt>Chambre</dt><dd><span class="ad-dot" style={{ background: r?.color }} /> {r?.name}</dd></div>
        {b.status !== "blocked" && <div><dt>Voyageurs</dt><dd>{b.adults} adulte(s){b.children ? `, ${b.children} enfant(s)` : ""}{b.babies ? `, ${b.babies} bébé(s)` : ""}</dd></div>}
        {b.bed_choice && <div><dt>Couchage</dt><dd><strong>{b.bed_choice}</strong></dd></div>}
        {b.email && <div><dt>E-mail</dt><dd><a href={`mailto:${b.email}`}>{b.email}</a></dd></div>}
        {b.phone && <div><dt>Téléphone</dt><dd><a href={`tel:${b.phone.replace(/\s/g, "")}`}>{b.phone}</a></dd></div>}
        {b.status !== "blocked" && <div><dt>Montant</dt><dd>{euro(Number(b.amount_total))}{Number(b.amount_paid) > 0 && <> · payé {euro(Number(b.amount_paid))}</>}{Number(b.amount_refunded) > 0 && <> · remboursé {euro(Number(b.amount_refunded))}</>}</dd></div>}
        {b.quote && b.quote.touristTax > 0 && <div><dt>Dont taxe de séjour</dt><dd>{euro(b.quote.touristTax)}</dd></div>}
      </dl>

      {b.message && <blockquote class="ad-quote">« {b.message} »</blockquote>}

      <Field label="Note interne (visible uniquement par vous)">
        <textarea class="ad-input" rows={2} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
          onBlur={async () => { if (note !== (b.note || "")) { await admin.saveBooking({ ...b, note }); await reload(); toast("Note enregistrée"); } }} />
      </Field>

      <div class="ad-actions ad-wrap">
        {b.status !== "blocked" && b.email && (
          <button type="button" class="btn" onClick={() => go(`messages/${b.id}`)}><Icon name="chat" size={16} /> Messagerie{msgs.length ? ` (${msgs.length})` : ""}</button>
        )}
        <button type="button" class="btn btn-ghost" onClick={() => setEditing(true)}>Modifier</button>
        {b.status !== "blocked" && b.status !== "pending" && (invoice
          ? <a class="btn btn-ghost" href={`#invoices/${invoice.id}`}><Icon name="doc" size={16} /> Facture n° {invoice.number}</a>
          : <button type="button" class="btn btn-ghost" onClick={() => setInvoicing(true)}><Icon name="doc" size={16} /> Établir la facture</button>)}
        {guestUrl && (
          <button type="button" class="btn btn-ghost" onClick={() => { navigator.clipboard?.writeText(guestUrl); toast("Lien voyageur copié"); }}><Icon name="copy" size={16} /> Lien voyageur</button>
        )}
        {(b.status === "confirmed" || b.status === "pending") && <button type="button" class="btn btn-ghost ad-danger" onClick={() => setCancelling(true)}>Annuler la réservation</button>}
        {(b.status === "blocked" || b.source === "manual" || b.status === "cancelled") && (
          <button type="button" class="btn btn-ghost ad-danger" onClick={async () => { if (confirm("Supprimer définitivement ?")) { await admin.deleteBooking(b.id); await reload(); go("bookings"); toast("Supprimé"); } }}>
            <Icon name="trash" size={16} /> Supprimer
          </button>
        )}
      </div>
      {b.source === "ical" && <p class="ad-help">Ce blocage provient d'un calendrier externe (Booking.com, Airbnb…). Il disparaîtra automatiquement s'il est annulé sur la plateforme.</p>}

      {cancelling && (
        <div class="ad-confirm">
          <h3>Annuler ce séjour</h3>
          <p class="small">Arrivée dans {daysBefore} jour(s). Selon vos conditions ({state.settings.free_cancellation_days} jours, puis {state.settings.late_cancellation_refund_pct} %), le remboursement suggéré est de <strong>{euro(suggested)}</strong>.</p>
          <Field label="Montant à rembourser (€)" hint={b.source === "site" ? "Le remboursement est envoyé automatiquement sur la carte du voyageur." : "Réservation manuelle : remboursez le voyageur par vos propres moyens."}>
            <input class="ad-input" type="number" min="0" max={paid} step="0.01" value={refund} onInput={(e) => setRefund((e.target as HTMLInputElement).value)} />
          </Field>
          <div class="ad-actions">
            <button type="button" class="btn ad-btn-danger" disabled={busy} onClick={doCancel}>{busy ? <span class="spinner" /> : "Confirmer l'annulation"}</button>
            <button type="button" class="btn btn-ghost" onClick={() => setCancelling(false)}>Retour</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Formulaire (création / modification)
export function BookingForm({ initial, onDone }: { initial: Partial<Booking>; onDone: () => void }) {
  const { state, reload, toast } = useAdmin();
  const [f, setF] = useState<Partial<Booking>>({ adults: 2, children: 0, babies: 0, status: "confirmed", source: "manual", guest_name: "", email: "", phone: "", ...initial });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const blocked = f.status === "blocked";
  const room = roomOf(state, f.room_id || "");
  const auto = room && f.check_in && f.check_out && f.check_in < f.check_out
    ? quote(room, state.rates[room.id] || {}, state.settings, f.check_in, f.check_out, f.adults || 1, f.children || 0)
    : null;

  const set = (k: keyof Booking, num = false) => (e: Event) => {
    const v = (e.target as HTMLInputElement).value;
    setF({ ...f, [k]: num ? Number(v) : v });
  };

  async function save(e: Event) {
    e.preventDefault();
    setErr("");
    if (!f.room_id || !f.check_in || !f.check_out || f.check_in >= f.check_out) { setErr("Vérifiez les dates."); return; }
    setBusy(true);
    try {
      const amount = f.amount_total ?? auto?.total ?? 0;
      await admin.saveBooking({
        ...f,
        amount_total: blocked ? 0 : Number(amount),
        amount_paid: blocked ? 0 : f.id ? f.amount_paid : Number(amount),
        quote: blocked ? null : f.quote ?? auto,
      } as any);
      await reload();
      toast(f.id ? "Réservation mise à jour" : blocked ? "Dates bloquées" : "Réservation ajoutée");
      onDone();
    } catch (e2) { setErr((e2 as Error).message); }
    setBusy(false);
  }

  return (
    <form class="ad-form" onSubmit={save}>
      {!f.id && (
        <div class="ad-seg">
          <button type="button" class={!blocked ? "is-on" : ""} onClick={() => setF({ ...f, status: "confirmed", guest_name: f.guest_name === "Indisponible" ? "" : f.guest_name })}>Réservation</button>
          <button type="button" class={blocked ? "is-on" : ""} onClick={() => setF({ ...f, status: "blocked", guest_name: f.guest_name || "Indisponible" })}>Blocage</button>
        </div>
      )}
      <Field label="Chambre">
        <select class="ad-input" value={f.room_id} onChange={set("room_id")}>{state.rooms.map((r) => <option value={r.id}>{r.name}</option>)}</select>
      </Field>
      <div class="ad-2">
        <Field label="Arrivée"><input class="ad-input" type="date" required value={f.check_in} onChange={set("check_in")} /></Field>
        <Field label="Départ"><input class="ad-input" type="date" required min={f.check_in} value={f.check_out} onChange={set("check_out")} /></Field>
      </div>
      {!blocked && !f.id && state.guests.length > 0 && (
        <Field label="Client déjà venu ? (facultatif)" hint="Remplit automatiquement ses coordonnées.">
          <select class="ad-input" value={f.guest_id || ""} onChange={(e) => {
            const g = state.guests.find((x) => x.id === (e.target as HTMLSelectElement).value);
            setF(g ? { ...f, guest_id: g.id, guest_name: g.name, email: g.email, phone: g.phone } : { ...f, guest_id: null });
          }}>
            <option value="">Nouveau client</option>
            {state.guests.slice().sort((a, b) => a.name.localeCompare(b.name)).map((g) => <option value={g.id}>{g.name}{g.email ? ` (${g.email})` : ""}</option>)}
          </select>
        </Field>
      )}
      <Field label={blocked ? "Motif (visible uniquement par vous)" : "Nom du voyageur"}>
        <input class="ad-input" required value={f.guest_name} onInput={set("guest_name")} placeholder={blocked ? "Travaux, usage personnel…" : ""} />
      </Field>
      {!blocked && (
        <>
          <div class="ad-2">
            <Field label="E-mail"><input class="ad-input" type="email" value={f.email} onInput={set("email")} /></Field>
            <Field label="Téléphone"><input class="ad-input" type="tel" value={f.phone} onInput={set("phone")} /></Field>
          </div>
          <div class="ad-3">
            <Field label="Adultes"><input class="ad-input" type="number" min="1" max={room?.max_guests} value={f.adults} onInput={set("adults", true)} /></Field>
            <Field label="Enfants"><input class="ad-input" type="number" min="0" value={f.children} onInput={set("children", true)} /></Field>
            <Field label="Bébés"><input class="ad-input" type="number" min="0" max="1" value={f.babies} onInput={set("babies", true)} /></Field>
          </div>
          {(room?.bed_options?.length ?? 0) > 0 && (
            <Field label="Couchage">
              <select class="ad-input" value={f.bed_choice || ""} onChange={set("bed_choice")}>
                <option value="">Non précisé</option>
                {room!.bed_options!.map((o) => <option value={o}>{o}</option>)}
              </select>
            </Field>
          )}
          <Field label="Montant total (€)" hint={auto ? `Calcul automatique : ${euro(auto.total)} (${auto.nights} nuit(s), taxe de séjour comprise)` : undefined}>
            <input class="ad-input" type="number" min="0" step="0.01" placeholder={auto ? String(auto.total) : ""} value={f.amount_total ?? ""}
              onInput={(e) => { const v = (e.target as HTMLInputElement).value; setF({ ...f, amount_total: v === "" ? undefined : Number(v) } as any); }} />
          </Field>
          <Field label="Provenance">
            <select class="ad-input" value={f.source} onChange={set("source")}>
              <option value="manual">Téléphone / direct</option>
              <option value="booking">Booking.com</option>
              <option value="airbnb">Airbnb</option>
              <option value="site">Site internet</option>
            </select>
          </Field>
        </>
      )}
      {err && <p class="ad-error">{err}</p>}
      <div class="ad-actions">
        <button class="btn" disabled={busy}>{busy ? <span class="spinner" /> : "Enregistrer"}</button>
        <button type="button" class="btn btn-ghost" onClick={onDone}>Annuler</button>
      </div>
      {DEMO && <p class="ad-help">Mode démo : les données sont enregistrées dans ce navigateur uniquement.</p>}
    </form>
  );
}

export { ACTIVE };
