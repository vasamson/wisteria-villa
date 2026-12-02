import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";

const local = import.meta.glob<{ default: ImageMetadata }>("/src/assets/photos/**/*.{jpg,jpeg,png,webp}", { eager: true });

/** "local:dossier/fichier.jpg" → métadonnées de l'image optimisable par Astro */
export function localImage(src: string): ImageMetadata | undefined {
  if (!src?.startsWith("local:")) return undefined;
  return local["/src/assets/photos/" + src.slice(6)]?.default;
}

/** URL optimisée (WebP redimensionné) pour une photo locale, ou URL distante telle quelle. */
export async function photoUrl(src: string, width = 1200, format: "webp" | "jpg" = "webp"): Promise<string> {
  const meta = localImage(src);
  if (!meta) return src;
  const img = await getImage({ src: meta, width: Math.min(width, meta.width), format });
  return img.src;
}

/** Table de correspondance utilisée par les composants interactifs (admin, réservation). */
export async function photoMap(width = 640): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(local)) {
    const src = "local:" + key.replace("/src/assets/photos/", "");
    out[src] = await photoUrl(src, width);
  }
  return out;
}
