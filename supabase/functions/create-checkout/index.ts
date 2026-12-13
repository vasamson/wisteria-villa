// Crée une réservation "en attente" puis une session de paiement Stripe Checkout.
// Le prix est TOUJOURS recalculé ici, côté serveur : le navigateur ne fait que l'afficher.
import { adminClient, cors, env, fail, json, loadSettings, SITE_URL, stripe, guestLink } from "../_shared/util.ts";
import { diffDays, quote, todayStr } from "../_shared/pricing.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("Méthode non autorisée", 405);

  try {
    const b = await req.json();
    const { room_id, check_in, check_out } = b;
    const adults = Math.max(1, Number(b.adults) || 1);
    const children = Math.max(0, Number(b.children) || 0);
    const babies = Math.max(0, Number(b.babies) || 0);
    const guest_name = String(b.guest_name || "").trim().slice(0, 120);
    const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
    const phone = String(b.phone || "").trim().slice(0, 40);
    const message = String(b.message || "").trim().slice(0, 2000);
    const bed_choice = String(b.bed_choice || "").trim().slice(0, 120);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(check_in) || !/^\d{4}-\d{2}-\d{2}$/.test(check_out)) return fail("Dates invalides");
    if (!guest_name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Nom et e-mail valides requis");
    if (!b.accept_terms) return fail("Merci d'accepter les conditions générales de vente");

    const sb = adminClient();
    await sb.rpc("release_expired");

    const [{ data: room }, settings] = await Promise.all([
      sb.from("rooms").select("*").eq("id", room_id).eq("active", true).maybeSingle(),
      loadSettings(sb),
    ]);
    if (!room) return fail("Logement introuvable");
    const bedOptions: string[] = Array.isArray(room.bed_options) ? room.bed_options : [];
    if (bedOptions.length && !bedOptions.includes(bed_choice)) return fail("Choisissez la configuration du couchage");

    const window = Number(settings.booking_window_days || 365);
    if (diffDays(todayStr(), check_in) > window) return fail("Ces dates ne sont pas encore ouvertes à la réservation");

    const { data: rateRows } = await sb.from("rates").select("*").eq("room_id", room_id).gte("date", check_in).lt("date", check_out);
    const rates = Object.fromEntries((rateRows || []).map((r) => [r.date, r]));
    const { data: booked } = await sb.rpc("public_availability", { p_from: check_in, p_to: check_out });
    const ranges = (booked || []).filter((r: any) => r.room_id === room_id);

    const q = quote(room, rates, settings as any, check_in, check_out, adults, children, ranges);
    if (q.errors.length) return fail(q.errors[0]);

    // Réservation bloquée 30 minutes pendant le paiement (la contrainte SQL empêche tout chevauchement)
    const { data: booking, error } = await sb.from("bookings").insert({
      room_id, check_in, check_out, adults, children, babies, bed_choice: bedOptions.length ? bed_choice : "", guest_name, email, phone, message,
      amount_total: q.total, quote: q, status: "pending", source: "site",
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    }).select().single();
    if (error) return fail(error.code === "23P01" ? "Ces dates viennent d'être réservées. Choisissez d'autres dates." : error.message);

    if (message) await sb.from("messages").insert({ booking_id: booking.id, sender: "guest", body: message });

    const site = SITE_URL();
    const session = await stripe("checkout/sessions", {
      mode: "payment",
      payment_method_types: { 0: "card" }, // carte bancaire uniquement
      customer_email: email,
      client_reference_id: booking.id,
      locale: "fr",
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60 + 60,
      success_url: guestLink(booking) + "&paid=1",
      cancel_url: `${site}/reserver/?room=${room_id}&in=${check_in}&out=${check_out}&adults=${adults}&children=${children}&cancelled=1`,
      metadata: { booking_id: booking.id, ref: booking.ref },
      payment_intent_data: { metadata: { booking_id: booking.id, ref: booking.ref }, description: `${room.name} · ${check_in} → ${check_out}` },
      line_items: {
        0: {
          quantity: 1,
          price_data: {
            currency: "eur",
            unit_amount: Math.round(q.total * 100),
            product_data: {
              name: `${room.name} — ${q.nights} nuit${q.nights > 1 ? "s" : ""}`,
              description: `Du ${check_in} au ${check_out} · ${adults + children} voyageur(s)${bedOptions.length ? ` · ${bed_choice}` : ""} · petit-déjeuner inclus${q.touristTax ? " · taxe de séjour incluse" : ""}`,
            },
          },
        },
      },
    });

    await sb.from("bookings").update({ stripe_session_id: session.id }).eq("id", booking.id);
    return json({ url: session.url, ref: booking.ref });
  } catch (e) {
    console.error(e);
    return fail(env("STRIPE_SECRET_KEY") ? String((e as Error).message) : "Paiement non configuré (STRIPE_SECRET_KEY manquante)", 500);
  }
});

