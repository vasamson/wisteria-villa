import { useMemo, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import { useAdmin, fr, go, guestOf, roomOf, type AdminState } from "./store";
import { Badge, Drawer, Empty, Field, Icon } from "./ui";
import { admin } from "../lib/api";
import { euro, round2 } from "../../supabase/functions/_shared/pricing.ts";
import type { Booking, Invoice, InvoiceLine } from "../lib/types";

// Factures : préremplies depuis une réservation, modifiables jusqu'à l'émission.
// Une fois émise, une facture reçoit un numéro chronologique et ne change plus :
// pour la corriger, on émet un avoir (obligation légale en France).

type Draft = Omit<Invoice, "id" | "number" | "issued_on" | "created_at" | "total">;

const long = { day: "numeric", month: "long", year: "numeric" } as const;
const sumLines = (lines: InvoiceLine[]) => round2(lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unit) || 0), 0));
const frDay = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", long);

/** Brouillon de facture prérempli à partir d'une réservation (détail du devis si disponible). */
export function draftFromBooking(s: AdminState, b: Booking): Draft {
  const r = roomOf(s, b.room_id);
  const g = guestOf(s, b.guest_id);
  const q = b.quote;
  const stay = `du ${fr(b.check_in, long)} au ${fr(b.check_out, long)}`;
  const room = `chambre d'hôtes « ${r?.name ?? b.room_id} »`;
  const lines: InvoiceLine[] = [];
  if (q && q.nights && round2(q.total) === round2(Number(b.amount_total))) {
    lines.push({ label: `Hébergement en ${room}, petit-déjeuner inclus, ${stay} (${q.nights} nuit${q.nights > 1 ? "s" : ""})`, qty: 1, unit: q.accommodation });
    if (q.extras) lines.push({ label: `Voyageur(s) supplémentaire(s) : ${[q.extraAdults && `${q.extraAdults} adulte(s)`, q.extraChildren && `${q.extraChildren} enfant(s)`].filter(Boolean).join(", ")}`, qty: 1, unit: q.extras });
    if (q.discount) lines.push({ label: `Réduction long séjour (${q.discountPct} %)`, qty: 1, unit: -q.discount });
    if (q.touristTax) lines.push({ label: `Taxe de séjour (${b.adults} adulte${b.adults > 1 ? "s" : ""} × ${q.nights} nuit${q.nights > 1 ? "s" : ""})`, qty: 1, unit: q.touristTax });
  } else {
    lines.push({ label: `Hébergement en ${room}, petit-déjeuner inclus, ${stay}`, qty: 1, unit: Number(b.amount_total) || 0 });
  }
  if (Number(b.amount_refunded) > 0) lines.push({ label: "Remboursement suite à annulation", qty: 1, unit: -Number(b.amount_refunded) });
  return {
    kind: "invoice", credit_of: null, booking_id: b.id, guest_id: b.guest_id ?? null,
    client_name: g?.company ? `${g.company}\n${g.name}` : (g?.name || b.guest_name),
    client_address: g?.address || "",
    lines, notes: `Réservation ${b.ref}`,
  };
}

/** Avoir : reprend la facture d'origine en montants négatifs. */
function draftCredit(inv: Invoice): Draft {
  return {
    kind: "credit", credit_of: inv.id, booking_id: inv.booking_id ?? null, guest_id: inv.guest_id ?? null,
    client_name: inv.client_name, client_address: inv.client_address,
    lines: inv.lines.map((l) => ({ ...l, unit: -l.unit })),
    notes: `Avoir annulant la facture n° ${inv.number} du ${frDay(inv.issued_on)}.`,
  };
}

// ---------------------------------------------------------------- Liste
export default function Invoices({ openId }: { openId?: string }) {
  const { state } = useAdmin();
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return state.invoices
      .filter((i) => !s || [i.number, i.client_name, i.notes].some((v) => (v || "").toLowerCase().includes(s)))
      .sort((a, b) => b.number.localeCompare(a.number));
  }, [state.invoices, q]);
  const open = openId ? state.invoices.find((i) => i.id === openId) : undefined;
  const year = new Date().getFullYear();
  const yearTotal = state.invoices.filter((i) => i.issued_on.startsWith(String(year))).reduce((t, i) => t + Number(i.total), 0);

  return (
    <div class="ad-page">
      <header class="ad-page-head">
        <div><p class="ad-kicker">Comptabilité</p><h1>Factures</h1></div>
        <button type="button" class="btn" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Facture libre</button>
      </header>
      <p class="ad-help">Pour facturer un séjour, ouvrez la réservation et cliquez sur « Établir la facture » : tout est prérempli. {state.invoices.length > 0 && <>Facturé en {year} : <strong>{euro(round2(yearTotal))}</strong>.</>}</p>
      {!state.settings.billing_siret && <p class="ad-note">Pensez à renseigner votre SIRET dans Réglages → Facturation : il doit figurer sur chaque facture.</p>}

      <div class="ad-filters">
        <input class="ad-input ad-search" type="search" placeholder="Rechercher un numéro, un client, une référence…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </div>

      <div class="ad-card ad-table-card">
        {list.length === 0 ? <Empty>Aucune facture émise pour le moment.</Empty> : (
          <table class="ad-table">
            <thead><tr><th>Numéro</th><th>Date</th><th>Client</th><th class="num">Montant TTC</th></tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id} onClick={() => go(`invoices/${i.id}`)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go(`invoices/${i.id}`)}>
                  <td data-label="Numéro"><strong>{i.number}</strong>{i.kind === "credit" && <> <Badge tone="warn">Avoir</Badge></>}</td>
                  <td data-label="Date">{frDay(i.issued_on)}</td>
                  <td data-label="Client">{i.client_name.split("\n")[0]}<small>{i.notes}</small></td>
                  <td data-label="Montant" class="num">{euro(Number(i.total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Drawer open={creating} onClose={() => setCreating(false)} title="Nouvelle facture" wide>
        {creating && <InvoiceEditor draft={{ kind: "invoice", client_name: "", client_address: "", lines: [{ label: "", qty: 1, unit: 0 }], notes: "" }} onDone={(i) => { setCreating(false); if (i) go(`invoices/${i.id}`); }} />}
      </Drawer>
      <Drawer open={!!open} onClose={() => go("invoices")} title={open ? `${open.kind === "credit" ? "Avoir" : "Facture"} n° ${open.number}` : ""} wide>
        {open && <InvoiceView inv={open} />}
      </Drawer>
    </div>
  );
}

// ---------------------------------------------------------------- Éditeur (avant émission)
export function InvoiceEditor({ draft, onDone }: { draft: Draft; onDone: (inv?: Invoice) => void }) {
  const { state, reload, toast } = useAdmin();
  const [d, setD] = useState<Draft>(structuredClone(draft));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const total = sumLines(d.lines);
  const booking = d.booking_id ? state.bookings.find((b) => b.id === d.booking_id) : undefined;
  const paid = booking ? round2(Number(booking.amount_paid || 0) - Number(booking.amount_refunded || 0)) : null;

  const setLine = (i: number, patch: Partial<InvoiceLine>) => setD({ ...d, lines: d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  async function issue(e: Event) {
    e.preventDefault();
    setErr("");
    const lines = d.lines.filter((l) => l.label.trim()).map((l) => ({ label: l.label.trim(), qty: Number(l.qty) || 0, unit: Number(l.unit) || 0 }));
    if (!d.client_name.trim() || !lines.length) { setErr("Indiquez le client et au moins une ligne."); return; }
    if (!confirm(`Émettre ${d.kind === "credit" ? "cet avoir" : "cette facture"} de ${euro(sumLines(lines))} ?\n\nUne fois émise, elle reçoit un numéro définitif et ne peut plus être modifiée. Pour corriger, il faudra établir un avoir.`)) return;
    setBusy(true);
    try {
      const inv = await admin.createInvoice({ ...d, lines });
      await reload();
      toast(`${d.kind === "credit" ? "Avoir" : "Facture"} n° ${inv.number} émis${d.kind === "credit" ? "" : "e"}`);
      onDone(inv);
    } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }

  return (
    <form class="ad-form" onSubmit={issue}>
      <p class="ad-help">Vérifiez et ajustez si besoin : le numéro et la date du jour seront attribués à l'émission.</p>
      <div class="ad-2">
        <Field label="Client (nom ou société)" hint="Une ligne par information.">
          <textarea class="ad-input" rows={2} required value={d.client_name} onInput={(e) => setD({ ...d, client_name: (e.target as HTMLTextAreaElement).value })} />
        </Field>
        <Field label="Adresse du client" hint={d.guest_id ? "Enregistrez-la dans la fiche client pour la retrouver la prochaine fois." : undefined}>
          <textarea class="ad-input" rows={2} value={d.client_address} onInput={(e) => setD({ ...d, client_address: (e.target as HTMLTextAreaElement).value })} />
        </Field>
      </div>

      <p class="ad-label">Lignes (montants TTC)</p>
      <div class="ad-inv-lines">
        {d.lines.map((l, i) => (
          <div class="ad-inv-line" key={i}>
            <textarea class="ad-input" rows={2} placeholder="Désignation" value={l.label} onInput={(e) => setLine(i, { label: (e.target as HTMLTextAreaElement).value })} />
            <input class="ad-input" type="number" step="1" min="0" aria-label="Quantité" value={l.qty} onInput={(e) => setLine(i, { qty: Number((e.target as HTMLInputElement).value) })} />
            <input class="ad-input" type="number" step="0.01" aria-label="Prix unitaire" value={l.unit} onInput={(e) => setLine(i, { unit: Number((e.target as HTMLInputElement).value) })} />
            <strong class="num">{euro(round2((Number(l.qty) || 0) * (Number(l.unit) || 0)))}</strong>
            <button type="button" class="ad-icon-btn" aria-label="Supprimer la ligne" onClick={() => setD({ ...d, lines: d.lines.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
          </div>
        ))}
      </div>
      <button type="button" class="btn btn-ghost btn-sm" onClick={() => setD({ ...d, lines: [...d.lines, { label: "", qty: 1, unit: 0 }] })}><Icon name="plus" size={16} /> Ajouter une ligne</button>

      <p class="ad-inv-total">Total TTC : <strong>{euro(total)}</strong></p>
      {paid !== null && d.kind === "invoice" && round2(total) !== paid && (
        <p class="ad-note">Attention : le total ({euro(total)}) diffère du montant encaissé pour ce séjour ({euro(paid)}).</p>
      )}

      <Field label="Mention complémentaire (facultatif)"><input class="ad-input" value={d.notes} onInput={(e) => setD({ ...d, notes: (e.target as HTMLInputElement).value })} /></Field>
      {err && <p class="ad-error">{err}</p>}
      <div class="ad-actions">
        <button class="btn" disabled={busy}>{busy ? <span class="spinner" /> : d.kind === "credit" ? "Émettre l'avoir" : "Émettre la facture"}</button>
        <button type="button" class="btn btn-ghost" onClick={() => onDone()}>Annuler</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Facture émise (aperçu + impression)
export function InvoiceView({ inv }: { inv: Invoice }) {
  const { state } = useAdmin();
  const [crediting, setCrediting] = useState(false);
  const credit = state.invoices.find((i) => i.credit_of === inv.id);
  const original = inv.credit_of ? state.invoices.find((i) => i.id === inv.credit_of) : undefined;

  if (crediting) return <InvoiceEditor draft={draftCredit(inv)} onDone={(c) => { setCrediting(false); if (c) go(`invoices/${c.id}`); }} />;

  return (
    <div class="ad-detail">
      <div class="ad-actions ad-wrap">
        <button type="button" class="btn" onClick={() => window.print()}><Icon name="doc" size={16} /> Imprimer / PDF</button>
        {inv.booking_id && <a class="btn btn-ghost" href={`#bookings/${inv.booking_id}`}>Voir la réservation</a>}
        {inv.kind === "invoice" && !credit && <button type="button" class="btn btn-ghost" onClick={() => setCrediting(true)}>Corriger par un avoir</button>}
      </div>
      {credit && <p class="ad-note">Cette facture a été annulée par l'avoir <a href={`#invoices/${credit.id}`}>n° {credit.number}</a>.</p>}
      {original && <p class="ad-help">Avoir sur la facture <a href={`#invoices/${original.id}`}>n° {original.number}</a>.</p>}
      <p class="ad-help">Pour un PDF : « Imprimer », puis choisissez « Enregistrer au format PDF ».</p>

      <InvoiceDoc inv={inv} />
      {/* Copie imprimée seule, hors de l'interface (voir @media print) */}
      {createPortal(<div class="inv-print"><InvoiceDoc inv={inv} /></div>, document.body)}
    </div>
  );
}

function InvoiceDoc({ inv }: { inv: Invoice }) {
  const { state } = useAdmin();
  const s = state.settings;
  return (
    <article class="inv-doc">
      <header class="inv-head">
        <div>
          <p class="inv-brand">{s.name}</p>
          <p>
            {s.billing_name || s.owner}<br />
            {s.address.street}<br />{s.address.postal_code} {s.address.city}<br />
            {s.phone_display} · {s.email}
            {s.billing_siret && <><br />SIRET : {s.billing_siret}</>}
          </p>
        </div>
        <div class="inv-meta">
          <h1>{inv.kind === "credit" ? "Avoir" : "Facture"}</h1>
          <p>N° <strong>{inv.number}</strong><br />Date : {frDay(inv.issued_on)}</p>
        </div>
      </header>

      <div class="inv-client">
        <small>{inv.kind === "credit" ? "Avoir établi pour" : "Facturé à"}</small>
        <p>{inv.client_name}{inv.client_address && <><br />{inv.client_address}</>}</p>
      </div>

      <table class="inv-table">
        <thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire TTC</th><th class="num">Montant TTC</th></tr></thead>
        <tbody>
          {inv.lines.map((l) => (
            <tr><td>{l.label}</td><td class="num">{l.qty}</td><td class="num">{euro(l.unit)}</td><td class="num">{euro(round2(l.qty * l.unit))}</td></tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={3}>Total TTC</td><td class="num">{euro(Number(inv.total))}</td></tr></tfoot>
      </table>

      {inv.notes && <p class="inv-notes">{inv.notes}</p>}
      <footer class="inv-foot">
        {s.billing_vat_note && <p>{s.billing_vat_note}</p>}
        {s.billing_footer && <p>{s.billing_footer}</p>}
      </footer>
    </article>
  );
}
