// Génère supabase/seed.sql à partir des fichiers de contenu (chambres + réglages).
// Usage : node scripts/seed-sql.mjs  puis exécuter le fichier dans Supabase (SQL Editor).
import { readFileSync, writeFileSync } from "node:fs";

const rooms = JSON.parse(readFileSync(new URL("../src/data/rooms.json", import.meta.url)));
const settings = JSON.parse(readFileSync(new URL("../src/data/settings.json", import.meta.url)));
const j = (v) => `$json$${JSON.stringify(v)}$json$::jsonb`;
const t = (v) => `$txt$${v}$txt$`;

const lines = ["-- Généré par scripts/seed-sql.mjs (contenu initial du site)", "begin;"];
for (const r of rooms) {
  lines.push(`insert into public.rooms (id, name, sort, active, color, accent, tagline, short_description, description, size_m2, bed, bed_options, base_guests, max_guests, base_price, extra_adult, extra_child, min_nights, amenities, photos)
values (${t(r.id)}, ${t(r.name)}, ${r.sort}, ${r.active}, ${t(r.color)}, ${t(r.accent)}, ${t(r.tagline)}, ${t(r.short_description)}, ${t(r.description)}, ${r.size_m2}, ${t(r.bed)}, ${j(r.bed_options || [])}, ${r.base_guests}, ${r.max_guests}, ${r.base_price}, ${r.extra_adult}, ${r.extra_child}, ${r.min_nights}, ${j(r.amenities)}, ${j(r.photos)})
on conflict (id) do nothing;`);
}
lines.push(`insert into public.settings (id, data) values (1, ${j(settings)}) on conflict (id) do nothing;`);
lines.push("commit;");
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), lines.join("\n\n") + "\n");
console.log("supabase/seed.sql généré");
