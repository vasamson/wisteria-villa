export const SUPABASE_URL = (import.meta.env.PUBLIC_SUPABASE_URL as string) || "";
export const SUPABASE_ANON_KEY = (import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string) || "";

/** Sans Supabase configuré, le site tourne en démonstration (données dans le navigateur). */
export const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;

const BASE = (import.meta.env.BASE_URL as string) || "/";

/** Construit un lien interne en tenant compte d'un éventuel sous-dossier (GitHub Pages). */
export function url(path = "/"): string {
  const b = BASE.endsWith("/") ? BASE : BASE + "/";
  return b + path.replace(/^\//, "");
}
