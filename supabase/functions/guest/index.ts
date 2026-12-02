// Espace voyageur : consulter sa réservation et échanger avec l'hôte (accès par référence + jeton secret).
import { adminClient, cors, emailLayout, env, esc, fail, json, loadSettings, sendEmail } from "../_shared/util.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { action, ref, token, body } = await req.json();
    const sb = adminClient();
    const { data: b } = await sb.from("bookings").select("*, rooms(name, photos, color)").eq("ref", ref).maybeSingle();
    if (!b || !token || b.access_token !== token) return fail("Réservation introuvable", 404);

    if (action === "message") {
      const text = String(body || "").trim().slice(0, 5000);
      if (!text) return fail("Message vide");
      await sb.from("messages").insert({ booking_id: b.id, sender: "guest", body: text });
      await sendEmail(
        env("HOST_EMAIL"),
        `Message de ${b.guest_name} (${b.ref})`,
        emailLayout(`Nouveau message de ${esc(b.guest_name)}`, `<p style="white-space:pre-wrap">${esc(text)}</p>`,
          { label: "Répondre", url: `${env("SITE_URL")}/admin/#messages/${b.id}` }),
        b.email,
      );
    }

    // Marque les messages de l'hôte comme lus
    await sb.from("messages").update({ read_at: new Date().toISOString() }).eq("booking_id", b.id).eq("sender", "host").is("read_at", null);

    const [{ data: messages }, settings] = await Promise.all([
      sb.from("messages").select("id, sender, body, created_at").eq("booking_id", b.id).order("created_at"),
      loadSettings(sb),
    ]);

    const { access_token: _t, stripe_session_id: _s, stripe_payment_intent: _p, note: _n, ...safe } = b;
    return json({
      booking: safe,
      messages,
      arrival_instructions: b.status === "confirmed" ? settings.arrival_instructions : null,
    });
  } catch (e) {
    return fail(String((e as Error).message), 500);
  }
});
