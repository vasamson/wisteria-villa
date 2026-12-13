import { useEffect, useRef, useState } from "preact/hooks";
import "../../styles/guest.css";
import { getGuest, type GuestView } from "../../lib/api";
import { url } from "../../lib/config";
import { euro, nightsBetween } from "../../../supabase/functions/_shared/pricing.ts";

interface Props { covers: Record<string, string>; address: string; mapsUrl: string; phone: string; phoneDisplay: string; checkin: string; checkout: string }

const fr = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const time = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const STATUS: Record<string, [string, string]> = {
  confirmed: ["Confirmée", "ok"],
  pending: ["En attente de paiement", "warn"],
  cancelled: ["Annulée", "off"],
  refunded: ["Annulée et remboursée", "off"],
};

export default function GuestSpace({ covers, address, mapsUrl, phone, phoneDisplay, checkin, checkout }: Props) {
  const [creds, setCreds] = useState<{ ref: string; token: string } | null>(null);
  const [view, setView] = useState<GuestView | null>(null);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [lookup, setLookup] = useState({ ref: "", token: "" });
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const ref = p.get("ref"), token = p.get("t");
    setPaid(p.get("paid") === "1");
    if (ref && token) setCreds({ ref, token });
  }, []);

  const refresh = async (c = creds) => {
    if (!c) return;
    try { setView(await getGuest(c.ref, c.token)); setError(""); } catch (e) { setError((e as Error).message); }
  };

  useEffect(() => {
    if (!creds) return;
    refresh();
    const t = setInterval(() => refresh(), 20000); // nouvelles réponses de l'hôte
    return () => clearInterval(t);
  }, [creds]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [view?.messages.length]);

  async function send(e: Event) {
    e.preventDefault();
    if (!text.trim() || !creds) return;
    setSending(true);
    try { setView(await getGuest(creds.ref, creds.token, { body: text.trim() })); setText(""); }
    catch (err) { alert((err as Error).message); }
    setSending(false);
  }

  if (!creds) {
    return (
      <div class="gs-lookup card">
        <h2>Retrouver ma réservation</h2>
        <p class="muted">Utilisez le lien reçu par e-mail après votre réservation. Vous pouvez aussi saisir votre référence et votre code d'accès.</p>
        <form onSubmit={(e) => { e.preventDefault(); setCreds({ ref: lookup.ref.trim().toUpperCase(), token: lookup.token.trim() }); }}>
          <label class="field"><span>Référence (ex. WV-AB12CD)</span><input required value={lookup.ref} onInput={(e) => setLookup({ ...lookup, ref: (e.target as HTMLInputElement).value })} /></label>
          <label class="field"><span>Code d'accès</span><input required value={lookup.token} onInput={(e) => setLookup({ ...lookup, token: (e.target as HTMLInputElement).value })} /></label>
          <button class="btn">Accéder</button>
        </form>
      </div>
    );
  }
  if (error) return <div class="gs-lookup card"><h2>Réservation introuvable</h2><p class="muted">Vérifiez le lien reçu par e-mail ou contactez-nous au <a href={`tel:${phone}`}>{phoneDisplay}</a>.</p></div>;
  if (!view) return <p class="bw-loading" style={{ padding: "80px 0", justifyContent: "center" }}><span class="spinner" /> Chargement…</p>;

  const b = view.booking;
  const [label, tone] = STATUS[b.status] || [b.status, "off"];
  const nights = nightsBetween(b.check_in, b.check_out).length;

  return (
    <div class="gs">
      {paid && b.status === "confirmed" && (
        <div class="gs-hero" style={{ "--c": b.rooms?.color || "#001b3f" }}>
          <p class="eyebrow">Réservation confirmée</p>
          <h1>Merci {b.guest_name.split(" ")[0]}, <em>à très bientôt</em> à Wisteria Villa.</h1>
          <p class="lead">Un e-mail de confirmation vient de vous être envoyé à {b.email}. Gardez précieusement cette page : elle vous permet d'échanger avec Evelyne jusqu'à votre arrivée.</p>
        </div>
      )}

      <div class="gs-grid">
        <section class="card gs-booking">
          <img src={covers[b.room_id] || ""} alt={b.rooms?.name || ""} width="600" height="340" />
          <div class="gs-body">
            <div class="gs-top">
              <span class={`gs-status is-${tone}`}>{label}</span>
              <span class="small muted">Réf. {b.ref}</span>
            </div>
            <h2>{b.rooms?.name}</h2>
            <dl class="gs-facts">
              <div><dt>Arrivée</dt><dd>{fr(b.check_in)}<small>{checkin}</small></dd></div>
              <div><dt>Départ</dt><dd>{fr(b.check_out)}<small>{checkout}</small></dd></div>
              <div><dt>Séjour</dt><dd>{nights} nuit{nights > 1 ? "s" : ""} · {b.adults + b.children} voyageur{b.adults + b.children > 1 ? "s" : ""}{b.babies ? ` + ${b.babies} bébé` : ""}</dd></div>
              {b.bed_choice && <div><dt>Couchage</dt><dd>{b.bed_choice}</dd></div>}
              <div><dt>Montant</dt><dd>{euro(Number(b.amount_paid || b.amount_total))}{Number(b.amount_refunded) > 0 && <small>Remboursé : {euro(Number(b.amount_refunded))}</small>}</dd></div>
            </dl>
            <div class="gs-address">
              <p><strong>Adresse</strong><br />{address}</p>
              <a class="link-arrow" href={mapsUrl} target="_blank" rel="noopener">Itinéraire →</a>
            </div>
            {view.arrival_instructions && <div class="gs-info"><strong>Infos pratiques</strong><p>{view.arrival_instructions}</p></div>}
          </div>
        </section>

        <section class="card gs-chat" aria-label="Messagerie avec votre hôte">
          <header class="gs-chat-head">
            <span class="gs-avatar">E</span>
            <div><strong>Evelyne</strong><span>Votre hôte · répond généralement en quelques heures</span></div>
          </header>
          <div class="gs-messages">
            {view.messages.length === 0 && <p class="gs-empty">Une question avant votre arrivée ? Heure d'arrivée, allergies, lit bébé… Écrivez à Evelyne ici.</p>}
            {view.messages.map((m) => (
              <div key={m.id} class={`gs-msg is-${m.sender}`}>
                <p>{m.body}</p>
                <time>{time(m.created_at)}</time>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <form class="gs-compose" onSubmit={send}>
            <textarea rows={2} placeholder="Votre message…" value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(e); }} />
            <button class="btn" disabled={sending || !text.trim()}>{sending ? <span class="spinner" /> : "Envoyer"}</button>
          </form>
        </section>
      </div>
      <p class="small muted gs-foot">Besoin d'aide urgente ? Appelez Evelyne au <a href={`tel:${phone}`}>{phoneDisplay}</a>. <a href={url("conditions-generales-de-vente/")}>Conditions d'annulation</a></p>
    </div>
  );
}
