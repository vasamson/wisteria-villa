// Actions sensibles de l'administration : remboursement, annulation, message à un voyageur, publication du site.
import { adminClient, cors, emailLayout, env, esc, fail, frDate, guestLink, json, requireAdmin, sendEmail, stripe } from "../_shared/util.ts";
import { euro } from "../_shared/pricing.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await requireAdmin(req))) return fail("Accès refusé", 401);

  try {
    const { action, booking_id, amount, body, notify } = await req.json();
    const sb = adminClient();
    const getBooking = async () => {
      const { data } = await sb.from("bookings").select("*, rooms(name)").eq("id", booking_id).single();
      return data;
    };

    if (action === "message") {
      const b = await getBooking();
      const text = String(body || "").trim();
      if (!b || !text) return fail("Message vide");
      const { data: msg } = await sb.from("messages").insert({ booking_id, sender: "host", body: text }).select().single();
      await sendEmail(b.email, `Message de Wisteria Villa (${b.ref})`,
        emailLayout(`Bonjour ${esc((b.guest_name || "").split(" ")[0])},`, `<p style="white-space:pre-wrap">${esc(text)}</p>`,
          { label: "Répondre à Evelyne", url: guestLink(b) }), env("HOST_EMAIL"));
      return json({ message: msg });
    }

    if (action === "refund" || action === "cancel") {
      const b = await getBooking();
      if (!b) return fail("Réservation introuvable", 404);
      let refunded = Number(b.amount_refunded || 0);
      if (action === "refund") {
        const max = Number(b.amount_paid || 0) - refunded;
        const amt = Math.min(Number(amount) || max, max);
        if (amt <= 0 || !b.stripe_payment_intent) return fail("Rien à rembourser");
        await stripe("refunds", { payment_intent: b.stripe_payment_intent, amount: Math.round(amt * 100) });
        refunded += amt;
      }
      await sb.from("bookings").update({
        status: refunded > 0 ? "refunded" : "cancelled",
        amount_refunded: refunded,
      }).eq("id", booking_id);
      if (notify !== false && b.email) {
        await sendEmail(b.email, `Annulation de votre réservation ${b.ref}`,
          emailLayout("Votre réservation a été annulée",
            `<p>${esc(b.rooms?.name ?? "")} · du ${frDate(b.check_in)} au ${frDate(b.check_out)}.</p>${refunded > 0 ? `<p>Un remboursement de <strong>${euro(refunded)}</strong> a été effectué. Il apparaîtra sur votre compte sous 5 à 10 jours.</p>` : ""}`));
      }
      return json({ ok: true, refunded });
    }

    if (action === "publish") {
      // Relance la construction du site (GitHub Actions) pour mettre à jour textes et photos
      const repo = env("GITHUB_REPO"); // ex. "utilisateur/wisteria-villa"
      const res = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
        method: "POST",
        headers: { Authorization: `Bearer ${env("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json" },
        body: JSON.stringify({ event_type: "publish" }),
      });
      if (!res.ok) return fail("Publication impossible : " + (await res.text()), 500);
      return json({ ok: true });
    }

    if (action === "ical-key") return json({ key: env("ICAL_KEY") });

    if (action === "ical-sync") {
      const res = await fetch(`${env("SUPABASE_URL")}/functions/v1/ical-sync`, {
        method: "POST",
        headers: { "x-cron-secret": env("CRON_SECRET") },
      });
      return json(await res.json());
    }

    return fail("Action inconnue");
  } catch (e) {
    return fail(String((e as Error).message), 500);
  }
});
