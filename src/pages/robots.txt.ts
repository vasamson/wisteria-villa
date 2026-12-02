import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  // Version de test (PREVIEW=1 au build) : tout bloquer
  if (process.env.PREVIEW === "1") {
    return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const body = [
    "User-agent: *",
    "Allow: /",
    `Disallow: ${base}/admin/`,
    `Disallow: ${base}/reserver/`,
    `Disallow: ${base}/ma-reservation/`,
    "",
    `Sitemap: ${new URL(`${base}/sitemap-index.xml`, site).href}`,
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
