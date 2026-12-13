import { useEffect, useState } from "preact/hooks";
import { useAdmin, go } from "./store";
import { Field, Icon } from "./ui";
import { admin } from "../lib/api";
import { DEMO } from "../lib/config";
import { AMENITIES } from "../lib/amenities";
import { euro } from "../../supabase/functions/_shared/pricing.ts";
import type { Room } from "../lib/types";

export default function Rooms({ openId }: { openId?: string }) {
  const { state, photos } = useAdmin();
  const room = openId ? state.rooms.find((r) => r.id === openId) : undefined;
  if (room) return <RoomEditor key={room.id} room={room} />;

  return (
    <div class="ad-page">
      <header class="ad-page-head"><div><p class="ad-kicker">Vos logements</p><h1>Chambres</h1></div></header>
      <div class="ad-rooms">
        {state.rooms.map((r) => (
          <button type="button" class="ad-room-card" onClick={() => go(`rooms/${r.id}`)} style={{ "--c": r.color }}>
            <img src={photos[r.photos[0]?.src] || r.photos[0]?.src} alt="" loading="lazy" />
            <div>
              <strong>{r.name}</strong>
              <small>{euro(r.base_price)} / nuit · {r.photos.length} photos · {r.active ? "En ligne" : "Masquée"}</small>
            </div>
            <Icon name="right" />
          </button>
        ))}
      </div>
      <p class="ad-help">Pour changer un prix sur certaines dates seulement (salon, vacances, week-end), utilisez le <a href="#calendar">calendrier</a>.</p>
    </div>
  );
}

function RoomEditor({ room }: { room: Room }) {
  const { reload, toast, photos } = useAdmin();
  const [r, setR] = useState<Room>(structuredClone(room));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const dirty = JSON.stringify(r) !== JSON.stringify(room);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    addEventListener("beforeunload", h);
    return () => removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = <K extends keyof Room>(k: K, v: Room[K]) => setR({ ...r, [k]: v });
  const txt = (k: keyof Room) => (e: Event) => set(k, (e.target as HTMLInputElement).value as any);
  const num = (k: keyof Room) => (e: Event) => set(k, Number((e.target as HTMLInputElement).value) as any);

  const move = (i: number, d: number) => {
    const p = [...r.photos];
    const j = i + d;
    if (j < 0 || j >= p.length) return;
    [p[i], p[j]] = [p[j], p[i]];
    set("photos", p);
  };

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(files.length);
    const added: { src: string; alt: string }[] = [];
    for (const f of Array.from(files)) {
      try { added.push({ src: await admin.uploadPhoto(f), alt: `${r.name} : ` }); }
      catch (e) { toast((e as Error).message, "error"); }
      setUploading((n) => n - 1);
    }
    setR((cur) => ({ ...cur, photos: [...cur.photos, ...added] }));
  }

  async function save() {
    setBusy(true);
    try { await admin.saveRoom(r); await reload(); toast(DEMO ? "Chambre enregistrée" : "Enregistré. Pensez à « Publier le site » pour les textes et photos."); }
    catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  }

  return (
    <div class="ad-page ad-editor">
      <header class="ad-page-head">
        <div>
          <button type="button" class="ad-backlink" onClick={() => go("rooms")}><Icon name="left" size={16} /> Chambres</button>
          <h1>{r.name}</h1>
        </div>
        <div class="ad-toolbar">
          <a class="btn btn-ghost btn-sm" href={`../${room.id}/`} target="_blank"><Icon name="ext" size={16} /> Voir la page</a>
          <button type="button" class="btn" disabled={!dirty || busy} onClick={save}>{busy ? <span class="spinner" /> : dirty ? "Enregistrer" : "Enregistré"}</button>
        </div>
      </header>

      <div class="ad-editor-grid">
        <div class="ad-stack">
          <section class="ad-card ad-form">
            <h2>Présentation</h2>
            <Field label="Nom"><input class="ad-input" value={r.name} onInput={txt("name")} /></Field>
            <Field label="Accroche" hint="Une phrase courte affichée sous le nom."><input class="ad-input" value={r.tagline} onInput={txt("tagline")} /></Field>
            <Field label="Résumé" hint={`Utilisé sur Google et dans les aperçus. ${r.short_description.length}/200 caractères conseillés.`}>
              <textarea class="ad-input" rows={3} value={r.short_description} onInput={txt("short_description")} />
            </Field>
            <Field label="Description complète" hint="Laissez une ligne vide entre deux paragraphes.">
              <textarea class="ad-input" rows={10} value={r.description} onInput={txt("description")} />
            </Field>
          </section>

          <section class="ad-card">
            <div class="ad-card-head">
              <h2>Photos</h2>
              <label class="btn btn-ghost btn-sm ad-upload">
                <Icon name="image" size={16} /> {uploading ? `Envoi… (${uploading})` : "Ajouter des photos"}
                <input type="file" accept="image/*" multiple onChange={(e) => upload((e.target as HTMLInputElement).files)} />
              </label>
            </div>
            <p class="ad-help">La première photo est la photo principale (Google, réseaux sociaux). Décrivez chaque photo : c'est important pour le référencement.</p>
            <ul class="ad-photos">
              {r.photos.map((p, i) => (
                <li key={p.src}>
                  <img src={photos[p.src] || p.src} alt="" loading="lazy" />
                  {i === 0 && <span class="ad-photo-main">Principale</span>}
                  <input class="ad-input" value={p.alt} placeholder="Description de la photo" onInput={(e) => { const ph = [...r.photos]; ph[i] = { ...p, alt: (e.target as HTMLInputElement).value }; set("photos", ph); }} />
                  <div class="ad-photo-tools">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Avancer"><Icon name="left" size={16} /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === r.photos.length - 1} aria-label="Reculer"><Icon name="right" size={16} /></button>
                    <button type="button" onClick={() => { if (confirm("Retirer cette photo ?")) set("photos", r.photos.filter((_, j) => j !== i)); }} aria-label="Supprimer"><Icon name="trash" size={16} /></button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div class="ad-stack">
          <section class="ad-card ad-form">
            <h2>Tarifs</h2>
            <Field label="Prix par nuit (€)" hint="Pour 2 personnes, petit-déjeuner inclus. Les prix spéciaux se règlent dans le calendrier.">
              <input class="ad-input" type="number" min="0" value={r.base_price} onInput={num("base_price")} />
            </Field>
            <div class="ad-2">
              <Field label="Adulte supp. (€/nuit)"><input class="ad-input" type="number" min="0" value={r.extra_adult} onInput={num("extra_adult")} /></Field>
              <Field label="Enfant supp. (€/nuit)"><input class="ad-input" type="number" min="0" value={r.extra_child} onInput={num("extra_child")} /></Field>
            </div>
            <Field label="Séjour minimum (nuits)"><input class="ad-input" type="number" min="1" value={r.min_nights} onInput={num("min_nights")} /></Field>
          </section>

          <section class="ad-card ad-form">
            <h2>Caractéristiques</h2>
            <div class="ad-2">
              <Field label="Surface (m²)"><input class="ad-input" type="number" min="0" value={r.size_m2} onInput={num("size_m2")} /></Field>
              <Field label="Couchage"><input class="ad-input" value={r.bed} onInput={txt("bed")} /></Field>
            </div>
            <Field label="Choix de couchage proposé à la réservation" hint="Une option par ligne (ex. « Un grand lit 180 × 200 » puis « Deux lits séparés 90 × 200 »). Laissez vide si la chambre n'a qu'une configuration.">
              <textarea class="ad-input" rows={2} value={(r.bed_options || []).join("\n")}
                onChange={(e) => setR({ ...r, bed_options: (e.target as HTMLTextAreaElement).value.split("\n").map((x) => x.trim()).filter(Boolean) })} />
            </Field>
            <div class="ad-2">
              <Field label="Personnes incluses"><input class="ad-input" type="number" min="1" value={r.base_guests} onInput={num("base_guests")} /></Field>
              <Field label="Capacité maximale"><input class="ad-input" type="number" min="1" value={r.max_guests} onInput={num("max_guests")} /></Field>
            </div>
            <div class="ad-2">
              <Field label="Couleur principale"><input class="ad-input ad-color" type="color" value={r.color} onInput={txt("color")} /></Field>
              <Field label="Couleur d'accent"><input class="ad-input ad-color" type="color" value={r.accent} onInput={txt("accent")} /></Field>
            </div>
            <div class="ad-switch-row">
              <span><strong>{r.active ? "Visible sur le site" : "Masquée"}</strong><small>Une chambre masquée n'est plus réservable.</small></span>
              <button type="button" role="switch" aria-checked={r.active} class={`ad-switch ${r.active ? "is-on" : ""}`} onClick={() => set("active", !r.active)}><i /></button>
            </div>
          </section>

          <section class="ad-card">
            <h2>Équipements</h2>
            <div class="ad-chips">
              {Object.entries(AMENITIES).filter(([k]) => k !== "nosmoking").map(([k, a]) => (
                <label class={`ad-chip ${r.amenities.includes(k) ? "is-on" : ""}`}>
                  <input type="checkbox" checked={r.amenities.includes(k)} onChange={() => set("amenities", r.amenities.includes(k) ? r.amenities.filter((x) => x !== k) : [...r.amenities, k])} />
                  {a.label}
                </label>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
