// Importe les calendriers Booking.com / Airbnb (iCal) et bloque les dates correspondantes.
// Appelée toutes les 30 minutes par GitHub Actions (ou à la demande depuis l'admin).
import { adminClient, env, fail, json } from "../_shared/util.ts";

function parseIcs(text: string) {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const events: { uid: string; start: string; end: string; summary: string }[] = [];
  for (const block of unfolded.split("BEGIN:VEVENT").slice(1)) {
    const get = (k: string) => block.match(new RegExp(`^${k}[^:\\n]*:(.*)$`, "m"))?.[1]?.trim() ?? "";
    const toDate = (v: string) => (v ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : "");
    const start = toDate(get("DTSTART"));
    let end = toDate(get("DTEND"));
    if (start && (!end || end <= start)) {
      const e = new Date(start + "T00:00:00Z");
      e.setUTCDate(e.getUTCDate() + 1);
      end = e.toISOString().slice(0, 10);
    }
    if (start) events.push({ uid: get("UID") || `${start}-${end}`, start, end, summary: get("SUMMARY") });
  }
  return events;
}

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== env("CRON_SECRET")) return fail("Forbidden", 403);
  const sb = adminClient();
  const { data: feeds } = await sb.from("ical_feeds").select("*");
  const today = new Date().toISOString().slice(0, 10);
  const report: Record<string, unknown>[] = [];

  for (const f of feeds || []) {
    try {
      const res = await fetch(f.url, { headers: { "User-Agent": "WisteriaVilla-iCal/1.0" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const events = parseIcs(await res.text()).filter((e) => e.end >= today);
      const prefix = `${f.id}:`;
      const seen = new Set<string>();
      let added = 0, conflicts = 0;

      for (const e of events) {
        const uid = prefix + e.uid;
        seen.add(uid);
        const row = {
          room_id: f.room_id, check_in: e.start, check_out: e.end, status: "blocked", source: "ical",
          external_uid: uid, guest_name: f.label, note: e.summary,
        };
        const { data: existing } = await sb.from("bookings").select("id").eq("room_id", f.room_id).eq("external_uid", uid).maybeSingle();
        const { error } = existing
          ? await sb.from("bookings").update(row).eq("id", existing.id)
          : await sb.from("bookings").insert(row);
        if (error) conflicts++; else if (!existing) added++;
      }

      // Supprime les blocages qui ont disparu du flux (annulations côté Booking/Airbnb)
      const { data: current } = await sb.from("bookings").select("id, external_uid").eq("room_id", f.room_id).like("external_uid", `${prefix}%`);
      const stale = (current || []).filter((c) => !seen.has(c.external_uid)).map((c) => c.id);
      if (stale.length) await sb.from("bookings").delete().in("id", stale);

      await sb.from("ical_feeds").update({ last_sync: new Date().toISOString(), last_error: conflicts ? `${conflicts} chevauchement(s) avec des réservations existantes` : null }).eq("id", f.id);
      report.push({ feed: f.label, room: f.room_id, events: events.length, added, removed: stale.length, conflicts });
    } catch (e) {
      await sb.from("ical_feeds").update({ last_error: String((e as Error).message) }).eq("id", f.id);
      report.push({ feed: f.label, room: f.room_id, error: String((e as Error).message) });
    }
  }
  return json({ ok: true, report });
});
