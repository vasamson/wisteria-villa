import { useMemo, useState } from "preact/hooks";
import { useAdmin, fr, go, roomOf, staysOf, STATUS_LABEL } from "./store";
import { Badge, Drawer, Empty, Field, Icon, statusTone } from "./ui";
import { admin } from "../lib/api";
import { euro, nightsBetween } from "../../supabase/functions/_shared/pricing.ts";
import type { Guest } from "../lib/types";

// Fiches clients : coordonnées, goûts et historique des séjours.
// Une fiche est créée automatiquement à la première réservation confirmée ;
// les séjours suivants avec le même e-mail s'y ajoutent tout seuls.

const spent = (b: { amount_paid: number; amount_refunded: number }) => Number(b.amount_paid || 0) - Number(b.amount_refunded || 0);

export default function Guests({ openId }: { openId?: string }) {
  const { state } = useAdmin();
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return state.guests
      .filter((g) => !s || [g.name, g.email, g.phone, g.company].some((v) => (v || "").toLowerCase().includes(s)))
      .map((g) => {
        const stays = staysOf(state, g.id).filter((b) => b.status === "confirmed");
        return { g, stays, last: stays[0], total: stays.reduce((t, b) => t + spent(b), 0) };
      })
      .sort((a, b) => (b.last?.check_in || "").localeCompare(a.last?.check_in || "") || a.g.name.localeCompare(b.g.name));
  }, [state.guests, state.bookings, q]);

  const open = openId && openId !== "new" ? state.guests.find((g) => g.id === openId) : undefined;

  return (
    <div class="ad-page">
      <header class="ad-page-head">
        <div><p class="ad-kicker">Vos voyageurs</p><h1>Clients</h1></div>
        <button type="button" class="btn" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Nouveau client</button>
      </header>
      <p class="ad-help">Chaque réservation confirmée crée ou complète automatiquement la fiche du client (reconnu par son e-mail). Notez-y ses goûts et habitudes pour mieux l'accueillir la prochaine fois.</p>

      <div class="ad-filters">
        <input class="ad-input ad-search" type="search" placeholder="Rechercher un nom, un e-mail, un téléphone…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </div>

      <div class="ad-card ad-table-card">
        {rows.length === 0 ? <Empty>Aucun client pour le moment.</Empty> : (
          <table class="ad-table">
            <thead><tr><th>Client</th><th>Contact</th><th>Séjours</th><th>Dernier séjour</th><th class="num">Total</th></tr></thead>
            <tbody>
              {rows.map(({ g, stays, last, total }) => (
                <tr key={g.id} onClick={() => go(`guests/${g.id}`)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go(`guests/${g.id}`)}>
                  <td data-label="Client"><strong>{g.name || "—"}</strong>{g.company && <small>{g.company}</small>}</td>
                  <td data-label="Contact">{g.email || "—"}<small>{g.phone}</small></td>
                  <td data-label="Séjours">{stays.length} {stays.length > 1 && <Badge tone="ok">Fidèle</Badge>}</td>
                  <td data-label="Dernier séjour">{last ? <>{fr(last.check_in, { day: "numeric", month: "short", year: "numeric" })}<small>{roomOf(state, last.room_id)?.name}</small></> : "—"}</td>
                  <td data-label="Total" class="num">{total ? euro(total) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Drawer open={creating} onClose={() => setCreating(false)} title="Nouveau client">
        {creating && <GuestForm initial={{ name: "" }} onDone={(g) => { setCreating(false); if (g) go(`guests/${g.id}`); }} />}
      </Drawer>
      <Drawer open={!!open} onClose={() => go("guests")} title={open?.name || ""} wide>
        {open && <GuestDetail g={open} />}
      </Drawer>
    </div>
  );
}

// ---------------------------------------------------------------- Fiche
function GuestDetail({ g }: { g: Guest }) {
  const { state, reload, toast } = useAdmin();
  const [editing, setEditing] = useState(false);
  const stays = staysOf(state, g.id);
  const confirmed = stays.filter((b) => b.status === "confirmed");
  const invoices = state.invoices.filter((i) => i.guest_id === g.id);

  if (editing) return <GuestForm initial={g} onDone={() => setEditing(false)} />;

  return (
    <div class="ad-detail">
      <div class="ad-detail-top">
        {confirmed.length > 1 ? <Badge tone="ok">Déjà venu·e {confirmed.length} fois</Badge> : <Badge tone="mute">{confirmed.length ? "1 séjour" : "Aucun séjour"}</Badge>}
        <span class="small">Fiche créée le {new Date(g.created_at).toLocaleDateString("fr-FR")}</span>
      </div>

      <dl class="ad-dl">
        {g.email && <div><dt>E-mail</dt><dd><a href={`mailto:${g.email}`}>{g.email}</a></dd></div>}
        {g.phone && <div><dt>Téléphone</dt><dd><a href={`tel:${g.phone.replace(/\s/g, "")}`}>{g.phone}</a></dd></div>}
        {g.company && <div><dt>Entreprise</dt><dd>{g.company}</dd></div>}
        {g.address && <div><dt>Adresse</dt><dd style={{ whiteSpace: "pre-line" }}>{g.address}</dd></div>}
        {confirmed.length > 0 && <div><dt>Total des séjours</dt><dd>{euro(confirmed.reduce((t, b) => t + spent(b), 0))}</dd></div>}
      </dl>

      <div class="ad-guest-notes">
        <h3>Goûts et préférences</h3>
        <p>{g.preferences || <span class="ad-muted">Rien de noté pour l'instant. Petit-déjeuner, allergies, chambre préférée, heure d'arrivée habituelle…</span>}</p>
        {g.notes && <><h3>Notes</h3><p>{g.notes}</p></>}
      </div>

      <div class="ad-actions ad-wrap">
        <button type="button" class="btn" onClick={() => setEditing(true)}>Modifier la fiche</button>
        {g.email && <a class="btn btn-ghost" href={`mailto:${g.email}`}>Écrire un e-mail</a>}
      </div>

      <h3 class="ad-mt">Séjours</h3>
      {stays.length === 0 ? <Empty>Aucun séjour rattaché.</Empty> : (
        <ul class="ad-history">
          {stays.map((b) => {
            const n = nightsBetween(b.check_in, b.check_out).length;
            const r = roomOf(state, b.room_id);
            return (
              <li><a href={`#bookings/${b.id}`}>
                <span class="ad-dot" style={{ background: r?.color }} />
                <span><strong>{fr(b.check_in, { day: "numeric", month: "short", year: "numeric" })} → {fr(b.check_out)}</strong><small>{r?.name} · {n} nuit{n > 1 ? "s" : ""}{b.bed_choice ? ` · ${b.bed_choice}` : ""}</small></span>
                <Badge tone={statusTone(b.status)}>{STATUS_LABEL[b.status]}</Badge>
              </a></li>
            );
          })}
        </ul>
      )}

      {invoices.length > 0 && (
        <>
          <h3 class="ad-mt">Factures</h3>
          <ul class="ad-history">
            {invoices.map((i) => (
              <li><a href={`#invoices/${i.id}`}><span><strong>{i.kind === "credit" ? "Avoir" : "Facture"} n° {i.number}</strong><small>{new Date(i.issued_on + "T12:00:00").toLocaleDateString("fr-FR")}</small></span><span>{euro(i.total)}</span></a></li>
            ))}
          </ul>
        </>
      )}

      <p class="ad-help ad-mt">
        Le client demande la suppression de ses données ?{" "}
        <button type="button" class="ad-link ad-danger" onClick={async () => {
          if (!confirm(`Supprimer la fiche de ${g.name} ? Ses réservations et factures sont conservées (obligations comptables).`)) return;
          try { await admin.deleteGuest(g.id); await reload(); go("guests"); toast("Fiche supprimée"); } catch (e) { toast((e as Error).message, "error"); }
        }}>Supprimer la fiche</button>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- Formulaire
function GuestForm({ initial, onDone }: { initial: Partial<Guest> & { name: string }; onDone: (g?: Guest) => void }) {
  const { reload, toast } = useAdmin();
  const [f, setF] = useState({ email: "", phone: "", company: "", address: "", preferences: "", notes: "", ...initial });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof Guest) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });

  async function save(e: Event) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const g = await admin.saveGuest(f);
      await reload();
      toast(f.id ? "Fiche mise à jour" : "Client ajouté");
      onDone(g);
    } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }

  return (
    <form class="ad-form" onSubmit={save}>
      <Field label="Nom et prénom"><input class="ad-input" required value={f.name} onInput={set("name")} /></Field>
      <div class="ad-2">
        <Field label="E-mail"><input class="ad-input" type="email" value={f.email} onInput={set("email")} /></Field>
        <Field label="Téléphone"><input class="ad-input" type="tel" value={f.phone} onInput={set("phone")} /></Field>
      </div>
      <Field label="Entreprise (facultatif)"><input class="ad-input" value={f.company} onInput={set("company")} /></Field>
      <Field label="Adresse postale" hint="Reprise automatiquement sur les factures.">
        <textarea class="ad-input" rows={2} value={f.address} onInput={set("address")} />
      </Field>
      <Field label="Goûts et préférences" hint="Petit-déjeuner, allergies, chambre préférée, habitudes…">
        <textarea class="ad-input" rows={3} value={f.preferences} onInput={set("preferences")} />
      </Field>
      <Field label="Notes (privées)"><textarea class="ad-input" rows={2} value={f.notes} onInput={set("notes")} /></Field>
      {err && <p class="ad-error">{err}</p>}
      <div class="ad-actions">
        <button class="btn" disabled={busy}>{busy ? <span class="spinner" /> : "Enregistrer"}</button>
        <button type="button" class="btn btn-ghost" onClick={() => onDone()}>Annuler</button>
      </div>
    </form>
  );
}
