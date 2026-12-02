// Export iCal d'une chambre, à coller dans Booking.com / Airbnb pour bloquer automatiquement les dates réservées ici.
// URL : /functions/v1/ical?room=reve-en-soie&key=<ICAL_KEY>
import { adminClient, env } from "../_shared/util.ts";

const d = (s: string) => s.replaceAll("-", "");

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const room = url.searchParams.get("room") || "";
  if (url.searchParams.get("key") !== env("ICAL_KEY")) return new Response("Forbidden", { status: 403 });

  const sb = adminClient();
  const { data } = await sb.from("bookings")
    .select("id, ref, check_in, check_out, status, source")
    .eq("room_id", room)
    .in("status", ["confirmed", "blocked", "pending"])
    .gte("check_out", new Date().toISOString().slice(0, 10))
    // On n'exporte pas ce qui vient d'un flux importé, pour éviter les boucles
    .neq("source", "ical");

  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const events = (data || []).map((b) => [
    "BEGIN:VEVENT",
    `UID:${b.id}@wisteria-villa`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${d(b.check_in)}`,
    `DTEND;VALUE=DATE:${d(b.check_out)}`,
    `SUMMARY:${b.status === "blocked" ? "Indisponible" : "Réservé"} (${b.ref})`,
    "END:VEVENT",
  ].join("\r\n"));

  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Wisteria Villa//FR", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-cache" } });
});
