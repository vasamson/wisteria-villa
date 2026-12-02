// Outils communs aux fonctions serveur (Deno / Supabase Edge Functions)
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const env = (k: string, fallback = "") => Deno.env.get(k) ?? fallback;

export const SITE_URL = () => env("SITE_URL", "http://localhost:4321").replace(/\/$/, "");

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export function fail(message: string, status = 400) {
  return json({ error: message }, status);
}

/** Client avec la clé service (contourne la RLS) : uniquement côté serveur. */
export function adminClient(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}

/** Vérifie que l'appelant est un administrateur connecté. */
export async function requireAdmin(req: Request): Promise<boolean> {
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  if (!token) return false;
  const sb = adminClient();
  const { data } = await sb.auth.getUser(token);
  if (!data?.user) return false;
  const { data: row } = await sb.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  return !!row;
}

export async function loadSettings(sb: SupabaseClient) {
  const { data } = await sb.from("settings").select("data").eq("id", 1).maybeSingle();
  return (data?.data ?? {}) as Record<string, any>;
}

// ---------------------------------------------------------------- Stripe (API REST, sans SDK)
function formEncode(obj: Record<string, unknown>, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") out.push(...formEncode(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

export async function stripe(path: string, body?: Record<string, unknown>, method = "POST") {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body ? formEncode(body).join("&") : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Erreur Stripe");
  return data;
}

/** Vérification de la signature des webhooks Stripe (HMAC SHA-256). */
export async function verifyStripeSignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = parts["t"];
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.includes(hex);
}

// ---------------------------------------------------------------- E-mails (Resend)
export async function sendEmail(to: string, subject: string, html: string, replyTo?: string) {
  const key = env("RESEND_API_KEY");
  if (!key || !to) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env("EMAIL_FROM", "Wisteria Villa <bienvenue@hebergement-ecully.fr>"),
      to: [to],
      subject,
      html,
      reply_to: replyTo,
    }),
  }).catch((e) => console.error("email", e));
}

const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function emailLayout(title: string, bodyHtml: string, cta?: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f5f1ea;font-family:Georgia,serif;color:#001b3f">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px">
    <p style="letter-spacing:.2em;font-size:12px;text-transform:uppercase;margin:0 0 24px">Wisteria Villa · Écully</p>
    <div style="background:#fff;border-radius:16px;padding:32px">
      <h1 style="font-weight:400;font-size:26px;margin:0 0 16px">${esc(title)}</h1>
      <div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#2b3550">${bodyHtml}</div>
      ${cta ? `<p style="margin:28px 0 0"><a href="${cta.url}" style="background:#001b3f;color:#fff;text-decoration:none;padding:14px 22px;border-radius:999px;font-family:Helvetica,Arial,sans-serif;font-size:14px">${esc(cta.label)}</a></p>` : ""}
    </div>
    <p style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#6b7280;margin-top:20px">14 avenue Édouard Payen, 69130 Écully · 06 71 02 82 05</p>
  </div></body></html>`;
}

export { esc };

export function frDate(s: string) {
  return new Date(s + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
}

export function guestLink(b: { ref: string; access_token: string }) {
  return `${SITE_URL()}/ma-reservation/?ref=${encodeURIComponent(b.ref)}&t=${encodeURIComponent(b.access_token)}`;
}
