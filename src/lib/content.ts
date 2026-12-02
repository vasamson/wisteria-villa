// Contenu lu au moment de la construction du site (pour des pages HTML statiques, idéales pour Google).
// Avec Supabase configuré, on lit les textes/photos modifiés depuis l'admin ; sinon les fichiers JSON.
import roomsJson from "../data/rooms.json";
import settingsJson from "../data/settings.json";
import type { Room, Settings } from "./types";
import { createClient } from "@supabase/supabase-js";
import { DEMO, SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

let cache: Promise<{ rooms: Room[]; settings: Settings }> | null = null;

export function getContent() {
  cache ??= (async () => {
    if (!DEMO) {
      try {
        const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        const [r, s] = await Promise.all([
          sb.from("rooms").select("*").eq("active", true).order("sort"),
          sb.from("settings").select("data").eq("id", 1).single(),
        ]);
        if (!r.error && r.data?.length && !s.error) {
          return { rooms: r.data as Room[], settings: { ...(settingsJson as Settings), ...(s.data as any).data } };
        }
        console.warn("[content] Supabase indisponible, repli sur les fichiers JSON", r.error || s.error);
      } catch (e) {
        console.warn("[content] Supabase indisponible", e);
      }
    }
    return {
      rooms: (roomsJson as Room[]).filter((r) => r.active).sort((a, b) => a.sort - b.sort),
      settings: settingsJson as Settings,
    };
  })();
  return cache;
}
