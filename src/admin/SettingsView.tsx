import { useEffect, useState } from "preact/hooks";
import { useAdmin } from "./store";
import { Field, Icon } from "./ui";
import { admin } from "../lib/api";
import { DEMO } from "../lib/config";
import type { Settings } from "../lib/types";

export default function SettingsView({ onSignOut }: { onSignOut: () => void }) {
  const { state, reload, toast } = useAdmin();
  const [s, setS] = useState<Settings>(structuredClone(state.settings));
  const [busy, setBusy] = useState("");
  const [icalKey, setIcalKey] = useState("");
  const [feed, setFeed] = useState({ room_id: state.rooms[0]?.id || "", label: "Booking.com", url: "" });
  const dirty = JSON.stringify(s) !== JSON.stringify(state.settings);

  useEffect(() => { admin.icalKey().then(setIcalKey).catch(() => {}); }, []);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  const txt = (k: keyof Settings) => (e: Event) => set(k, (e.target as HTMLInputElement).value as any);
  const num = (k: keyof Settings) => (e: Event) => set(k, Number((e.target as HTMLInputElement).value) as any);

  async function save() {
    setBusy("save");
    try { await admin.saveSettings(s); await reload(); toast("Réglages enregistrés"); }
    catch (e) { toast((e as Error).message, "error"); }
    setBusy("");
  }

  return (
    <div class="ad-page ad-editor">
      <header class="ad-page-head">
        <div><p class="ad-kicker">Votre maison d'hôtes</p><h1>Réglages</h1></div>
        <button type="button" class="btn" disabled={!dirty || busy === "save"} onClick={save}>{busy === "save" ? <span class="spinner" /> : dirty ? "Enregistrer" : "Enregistré"}</button>
      </header>

      <div class="ad-editor-grid">
        <div class="ad-stack">
          <section class="ad-card ad-form">
            <h2>Coordonnées</h2>
            <div class="ad-2">
              <Field label="Nom de l'établissement"><input class="ad-input" value={s.name} onInput={txt("name")} /></Field>
              <Field label="Votre prénom et nom"><input class="ad-input" value={s.owner} onInput={txt("owner")} /></Field>
            </div>
            <div class="ad-2">
              <Field label="Téléphone (affiché)"><input class="ad-input" value={s.phone_display} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setS({ ...s, phone_display: v, phone: "+33" + v.replace(/\D/g, "").replace(/^0/, "") }); }} /></Field>
              <Field label="E-mail"><input class="ad-input" type="email" value={s.email} onInput={txt("email")} /></Field>
            </div>
            <div class="ad-2">
              <Field label="Instagram"><input class="ad-input" value={s.instagram} onInput={txt("instagram")} /></Field>
              <Field label="Facebook"><input class="ad-input" value={s.facebook} onInput={txt("facebook")} /></Field>
            </div>
          </section>

          <section class="ad-card ad-form">
            <h2>Horaires</h2>
            <div class="ad-3">
              <Field label="Arrivée à partir de"><input class="ad-input" type="time" value={s.checkin_from} onInput={txt("checkin_from")} /></Field>
              <Field label="Arrivée jusqu'à"><input class="ad-input" type="time" value={s.checkin_to} onInput={txt("checkin_to")} /></Field>
              <Field label="Départ avant"><input class="ad-input" type="time" value={s.checkout_until} onInput={txt("checkout_until")} /></Field>
            </div>
            <div class="ad-2">
              <Field label="Petit-déjeuner en semaine"><input class="ad-input" value={s.breakfast_weekdays} onInput={txt("breakfast_weekdays")} /></Field>
              <Field label="Petit-déjeuner le week-end"><input class="ad-input" value={s.breakfast_weekend} onInput={txt("breakfast_weekend")} /></Field>
            </div>
            <Field label="Infos pratiques envoyées après réservation" hint="Affichées dans l'e-mail de confirmation et l'espace voyageur.">
              <textarea class="ad-input" rows={4} value={s.arrival_instructions} onInput={txt("arrival_instructions")} />
            </Field>
          </section>

          <section class="ad-card ad-form">
            <h2>Modèles de messages</h2>
            <p class="ad-help">Réponses toutes prêtes dans la messagerie. Variables : {"{prenom}"}, {"{arrivee}"}, {"{chambre}"}.</p>
            {s.templates.map((tpl, i) => (
              <div class="ad-tpl" key={i}>
                <input class="ad-input" value={tpl.title} placeholder="Titre" onInput={(e) => { const t = [...s.templates]; t[i] = { ...tpl, title: (e.target as HTMLInputElement).value }; set("templates", t); }} />
                <textarea class="ad-input" rows={4} value={tpl.body} onInput={(e) => { const t = [...s.templates]; t[i] = { ...tpl, body: (e.target as HTMLTextAreaElement).value }; set("templates", t); }} />
                <button type="button" class="ad-link ad-danger" onClick={() => set("templates", s.templates.filter((_, j) => j !== i))}>Supprimer ce modèle</button>
              </div>
            ))}
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => set("templates", [...s.templates, { title: "Nouveau modèle", body: "Bonjour {prenom},\n\n" }])}><Icon name="plus" size={16} /> Ajouter un modèle</button>
          </section>
        </div>

        <div class="ad-stack">
          <section class="ad-card ad-form">
            <h2>Tarification</h2>
            <Field label="Taxe de séjour (€ par adulte et par nuit)" hint="Montant fixé par la Métropole de Lyon pour votre catégorie. Ajouté au total.">
              <input class="ad-input" type="number" min="0" step="0.01" value={s.tourist_tax_per_adult_night} onInput={num("tourist_tax_per_adult_night")} />
            </Field>
            <p class="ad-label">Réductions longs séjours</p>
            {s.discounts.map((d, i) => (
              <div class="ad-discount" key={i}>
                <span>À partir de</span>
                <input class="ad-input" type="number" min="2" value={d.min_nights} onInput={(e) => { const x = [...s.discounts]; x[i] = { ...d, min_nights: Number((e.target as HTMLInputElement).value) }; set("discounts", x); }} />
                <span>nuits :</span>
                <input class="ad-input" type="number" min="0" max="90" value={d.pct} onInput={(e) => { const x = [...s.discounts]; x[i] = { ...d, pct: Number((e.target as HTMLInputElement).value) }; set("discounts", x); }} />
                <span>%</span>
                <button type="button" class="ad-icon-btn" onClick={() => set("discounts", s.discounts.filter((_, j) => j !== i))} aria-label="Supprimer"><Icon name="trash" size={16} /></button>
              </div>
            ))}
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => set("discounts", [...s.discounts, { min_nights: 3, pct: 5 }])}><Icon name="plus" size={16} /> Ajouter une réduction</button>
            <div class="ad-2">
              <Field label="Annulation gratuite jusqu'à (jours avant)"><input class="ad-input" type="number" min="0" value={s.free_cancellation_days} onInput={num("free_cancellation_days")} /></Field>
              <Field label="Ensuite, remboursement de (%)"><input class="ad-input" type="number" min="0" max="100" value={s.late_cancellation_refund_pct} onInput={num("late_cancellation_refund_pct")} /></Field>
            </div>
            <Field label="Réservations ouvertes jusqu'à (jours à l'avance)"><input class="ad-input" type="number" min="30" value={s.booking_window_days} onInput={num("booking_window_days")} /></Field>
          </section>

          <section class="ad-card ad-form">
            <h2>Facturation</h2>
            <p class="ad-help">Ces informations figurent sur chaque facture, avec l'adresse, le téléphone et l'e-mail ci-contre.</p>
            <div class="ad-2">
              <Field label="Nom ou raison sociale"><input class="ad-input" value={s.billing_name || ""} placeholder={s.owner} onInput={txt("billing_name")} /></Field>
              <Field label="SIRET"><input class="ad-input" value={s.billing_siret || ""} onInput={txt("billing_siret")} /></Field>
            </div>
            <Field label="Mention TVA" hint="Si vous ne facturez pas la TVA : « TVA non applicable, art. 293 B du CGI ». À confirmer avec votre comptable.">
              <input class="ad-input" value={s.billing_vat_note || ""} onInput={txt("billing_vat_note")} />
            </Field>
            <Field label="Pied de facture" hint="Ex. « Facture acquittée par carte bancaire. »">
              <input class="ad-input" value={s.billing_footer || ""} onInput={txt("billing_footer")} />
            </Field>
          </section>

          <section class="ad-card ad-form">
            <h2>Booking.com, Airbnb : synchronisation</h2>
            <p class="ad-help"><strong>1. Exporter</strong> : copiez ce lien dans Booking.com (Tarifs et disponibilités → Synchroniser les calendriers) ou Airbnb (Calendrier → Disponibilités → Associer des calendriers). Les réservations faites ici y bloqueront les dates.</p>
            <ul class="ad-ical">
              {state.rooms.map((r) => {
                const link = admin.icalExportUrl(r.id, icalKey);
                return (
                  <li>
                    <span><i class="ad-dot" style={{ background: r.color }} />{r.name}</span>
                    <button type="button" class="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(link); toast(`Lien iCal ${r.name} copié`); }}><Icon name="copy" size={14} /> Copier</button>
                  </li>
                );
              })}
            </ul>
            <p class="ad-help"><strong>2. Importer</strong> : collez ici le lien iCal fourni par Booking.com ou Airbnb pour chaque chambre. Les dates réservées là-bas seront bloquées ici automatiquement (toutes les 30 minutes).</p>
            <ul class="ad-feeds">
              {state.feeds.map((f) => (
                <li>
                  <div>
                    <strong>{f.label} → {state.rooms.find((r) => r.id === f.room_id)?.name}</strong>
                    <small class="ad-ellipsis">{f.url}</small>
                    <small>{f.last_error ? `⚠ ${f.last_error}` : f.last_sync ? `Synchronisé le ${new Date(f.last_sync).toLocaleString("fr-FR")}` : "Jamais synchronisé"}</small>
                  </div>
                  <button type="button" class="ad-icon-btn" onClick={async () => { await admin.deleteFeed(f.id); await reload(); }} aria-label="Supprimer"><Icon name="trash" size={16} /></button>
                </li>
              ))}
            </ul>
            <div class="ad-feed-form">
              <select class="ad-input" value={feed.room_id} onChange={(e) => setFeed({ ...feed, room_id: (e.target as HTMLSelectElement).value })}>
                {state.rooms.map((r) => <option value={r.id}>{r.name}</option>)}
              </select>
              <select class="ad-input" value={feed.label} onChange={(e) => setFeed({ ...feed, label: (e.target as HTMLSelectElement).value })}>
                <option>Booking.com</option><option>Airbnb</option><option>Abritel</option><option>Autre</option>
              </select>
              <input class="ad-input" type="url" placeholder="https://… .ics" value={feed.url} onInput={(e) => setFeed({ ...feed, url: (e.target as HTMLInputElement).value })} />
              <button type="button" class="btn btn-sm" disabled={!feed.url.startsWith("http")} onClick={async () => { await admin.saveFeed(feed); setFeed({ ...feed, url: "" }); await reload(); toast("Calendrier ajouté"); }}>Ajouter</button>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" disabled={busy === "sync"} onClick={async () => { setBusy("sync"); try { const r = await admin.syncFeeds(); await reload(); toast(r); } catch (e) { toast((e as Error).message, "error"); } setBusy(""); }}>
              {busy === "sync" ? <span class="spinner" /> : <Icon name="sync" size={16} />} Synchroniser maintenant
            </button>
          </section>

          <section class="ad-card ad-form">
            <h2>Site internet</h2>
            <p class="ad-help">Les prix et disponibilités sont mis à jour instantanément. Après avoir modifié des textes ou des photos, cliquez sur « Publier » : le site est reconstruit en 2 à 3 minutes.</p>
            <button type="button" class="btn" disabled={busy === "pub"} onClick={async () => { setBusy("pub"); try { await admin.publish(); toast("Publication lancée : le site sera à jour dans quelques minutes"); } catch (e) { toast((e as Error).message, "error"); } setBusy(""); }}>
              {busy === "pub" ? <span class="spinner" /> : <Icon name="globe" size={16} />} Publier le site
            </button>
            {DEMO && (
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => { if (confirm("Remettre les données de démonstration à zéro ?")) { admin.resetDemo(); location.reload(); } }}>
                Réinitialiser la démo
              </button>
            )}
            <button type="button" class="btn btn-ghost btn-sm" onClick={onSignOut}><Icon name="out" size={16} /> Se déconnecter</button>
          </section>
        </div>
      </div>
    </div>
  );
}
