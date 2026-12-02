// @ts-check
import { defineConfig } from "astro/config";
import preact from "@astrojs/preact";
import sitemap from "@astrojs/sitemap";

// SITE_URL : adresse publique finale (ex. https://www.wisteria-villa.fr)
// BASE_PATH : "/" avec un nom de domaine, "/nom-du-depot" sur github.io sans domaine
const site = process.env.SITE_URL || "https://www.hebergement-ecully.fr";
const base = process.env.BASE_PATH || "/";

export default defineConfig({
  site,
  base,
  trailingSlash: "always",
  // Anciennes adresses du site WordPress → nouvelles pages (les chambres gardent la même URL)
  redirects: {
    "/experiences": "/#faq",
    "/politique-des-protections-des-donnees-personnelles": "/politique-de-confidentialite/",
  },
  integrations: [
    preact(),
    sitemap({
      filter: (page) => !/\/(admin|reserver|ma-reservation)\//.test(page),
      i18n: { defaultLocale: "fr", locales: { fr: "fr-FR" } },
    }),
  ],
  image: { domains: ["supabase.co"] },
  build: { inlineStylesheets: "auto" },
});
