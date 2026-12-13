// Reçoit les notifications de Stripe : confirme la réservation après paiement, envoie les e-mails.
import { adminClient, emailLayout, env, esc, frDate, guestLink, loadSettings, sendEmail, stripe, verifyStripeSignature } from "../_shared/util.ts";
import { euro } from "../_shared/pricing.ts";

Deno.serve(async (req) => {
  const payload = await req.text();
  const ok = await verifyStripeSignature(payload, req.headers.get("stripe-signature") || "", env("STRIPE_WEBHOOK_SECRET"));
  if (!ok) return new Response("Signature invalide", { status: 400 });

  const event = JSON.parse(payload);
  const sb = adminClient();
  const session = event.data?.object;
  const bookingId = session?.metadata?.booking_id || session?.client_reference_id;

  if (event.type === "checkout.session.completed" && bookingId && session.payment_status === "paid") {
    const { data: b } = await sb.from("bookings").select("*, rooms(name)").eq("id", bookingId).maybeSingle();
    if (!b || b.status === "confirmed") return new Response("ok");

    const { error } = await sb.from("bookings").update({
      status: "confirmed",
      amount_paid: (session.amount_total || 0) / 100,
      stripe_payment_intent: session.payment_intent,
      expires_at: null,
    }).eq("id", bookingId);

    if (error) {
      // Cas extrême : les dates ont été prises entre-temps (réservation expirée puis payée) → remboursement auto
      console.error("confirm failed", error);
      if (session.payment_intent) {
        await stripe("refunds", { payment_intent: session.payment_intent }).catch(console.error);
        await sb.from("bookings").update({ status: "refunded", amount_refunded: (session.amount_total || 0) / 100 }).eq("id", bookingId);
        await sendEmail(b.email, "Votre réservation n'a pas pu être confirmée",
          emailLayout("Désolés, ces dates ne sont plus disponibles", "<p>Votre paiement a été intégralement remboursé. N'hésitez pas à choisir d'autres dates ou à nous contacter.</p>"));
      }
      return new Response("conflict", { status: 200 });
    }

    const s = await loadSettings(sb);
    const roomName = b.rooms?.name ?? b.room_id;
    const recap = `<p><strong>${esc(roomName)}</strong><br>Du ${frDate(b.check_in)} au ${frDate(b.check_out)}<br>
      ${b.adults} adulte(s)${b.children ? `, ${b.children} enfant(s)` : ""}${b.babies ? `, ${b.babies} bébé(s)` : ""}<br>
      ${b.bed_choice ? `Couchage : ${esc(b.bed_choice)}<br>` : ""}
      Montant réglé : <strong>${euro((session.amount_total || 0) / 100)}</strong><br>Référence : ${esc(b.ref)}</p>`;

    await sendEmail(
      b.email,
      `Votre réservation à Wisteria Villa est confirmée (${b.ref})`,
      emailLayout(
        `Merci ${esc(b.guest_name.split(" ")[0])}, à très bientôt !`,
        `${recap}<p>${esc(s.arrival_instructions || "")}</p><p>Une question ? Répondez depuis votre espace de réservation : Evelyne vous répond personnellement.</p>`,
        { label: "Voir ma réservation", url: guestLink(b) },
      ),
      env("HOST_EMAIL"),
    );
    await sendEmail(
      env("HOST_EMAIL"),
      `Nouvelle réservation : ${roomName}, ${b.check_in} → ${b.check_out}`,
      emailLayout("Nouvelle réservation payée", `${recap}<p>${esc(b.guest_name)} · ${esc(b.email)} · ${esc(b.phone)}</p>${b.message ? `<p><em>« ${esc(b.message)} »</em></p>` : ""}`,
        { label: "Ouvrir l'administration", url: `${env("SITE_URL")}/admin/` }),
      b.email,
    );
  }

  if (event.type === "checkout.session.expired" && bookingId) {
    await sb.from("bookings").update({ status: "cancelled" }).eq("id", bookingId).eq("status", "pending");
  }

  return new Response("ok");
});
