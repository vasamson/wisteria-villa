import { useAdmin, ACTIVE, fr, firstName, go, roomOf } from "./store";
import { Badge, Empty, Icon } from "./ui";
import { addDays, euro, nightsBetween, todayStr } from "../../supabase/functions/_shared/pricing.ts";

export default function Dashboard() {
  const { state } = useAdmin();
  const t = todayStr();
  const tomorrow = addDays(t, 1);
  const real = state.bookings.filter((b) => b.status === "confirmed" || b.status === "pending");
  const arrivals = real.filter((b) => b.check_in === t);
  const departures = real.filter((b) => b.check_out === t);
  const inHouse = real.filter((b) => b.check_in <= t && b.check_out > t);
  const upcoming = real.filter((b) => b.check_in > t && b.check_in <= addDays(t, 14)).sort((a, b) => a.check_in.localeCompare(b.check_in));

  // Occupation sur les 30 prochains jours (réservations + blocages)
  const horizon = nightsBetween(t, addDays(t, 30));
  const occ = state.rooms.map((r) => {
    const taken = new Set<string>();
    state.bookings.filter((b) => b.room_id === r.id && ACTIVE.includes(b.status)).forEach((b) => nightsBetween(b.check_in, b.check_out).forEach((n) => taken.add(n)));
    const n = horizon.filter((d) => taken.has(d)).length;
    return { room: r, pct: Math.round((n / horizon.length) * 100), nights: n };
  });
  const occAll = Math.round(occ.reduce((s, o) => s + o.nights, 0) / (horizon.length * Math.max(1, state.rooms.length)) * 100);

  const month = t.slice(0, 7);
  const revenue = state.bookings
    .filter((b) => ["confirmed", "refunded"].includes(b.status) && b.check_in.slice(0, 7) === month)
    .reduce((s, b) => s + Number(b.amount_paid || 0) - Number(b.amount_refunded || 0), 0);
  const monthName = new Date().toLocaleDateString("fr-FR", { month: "long" });

  const unread = state.messages.filter((m) => m.sender === "guest" && !m.read_at);
  const unreadByBooking = [...new Set(unread.map((m) => m.booking_id))].map((id) => ({
    booking: state.bookings.find((b) => b.id === id)!,
    last: unread.filter((m) => m.booking_id === id).at(-1)!,
  })).filter((x) => x.booking);

  const hour = new Date().getHours();
  const hello = hour < 18 ? "Bonjour" : "Bonsoir";

  const Row = ({ b, kind }: { b: (typeof real)[number]; kind: string }) => {
    const r = roomOf(state, b.room_id);
    return (
      <button type="button" class="ad-row" onClick={() => go(`bookings/${b.id}`)}>
        <span class="ad-dot" style={{ background: r?.color }} />
        <span class="ad-row-main"><strong>{b.guest_name || "Sans nom"}</strong><small>{r?.name} · {b.adults + b.children} pers. · {nightsBetween(b.check_in, b.check_out).length} nuit(s)</small></span>
        <span class="ad-row-side">{kind}</span>
      </button>
    );
  };

  return (
    <div class="ad-page">
      <header class="ad-page-head">
        <div>
          <p class="ad-kicker">{new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1>{hello} {firstName(state.settings.owner)} <span class="ad-wave">✿</span></h1>
        </div>
        <button type="button" class="btn" onClick={() => go("calendar")}><Icon name="calendar" size={18} /> Ouvrir le calendrier</button>
      </header>

      <section class="ad-tiles">
        <div class="ad-tile"><span>Arrivées aujourd'hui</span><strong>{arrivals.length}</strong><small>{departures.length} départ(s) · {inHouse.length} chambre(s) occupée(s)</small></div>
        <div class="ad-tile"><span>Occupation · 30 jours</span><strong>{occAll} %</strong><small>toutes chambres confondues</small></div>
        <div class="ad-tile"><span>Encaissé en {monthName}</span><strong>{euro(revenue)}</strong><small>séjours débutant ce mois-ci</small></div>
        <button type="button" class={`ad-tile ${unread.length ? "is-alert" : ""}`} onClick={() => go("messages")}>
          <span>Messages non lus</span><strong>{unread.length}</strong><small>{unread.length ? "Répondre maintenant →" : "Vous êtes à jour"}</small>
        </button>
      </section>

      <div class="ad-cols">
        <section class="ad-card">
          <h2>Aujourd'hui</h2>
          {arrivals.length + departures.length === 0 && <Empty>Aucune arrivée ni départ aujourd'hui.</Empty>}
          {arrivals.map((b) => <Row b={b} kind="Arrivée" />)}
          {departures.map((b) => <Row b={b} kind="Départ" />)}
          <h2 class="ad-mt">Prochaines arrivées</h2>
          {upcoming.length === 0 && <Empty>Pas d'arrivée prévue dans les 14 prochains jours.</Empty>}
          {upcoming.map((b) => <Row b={b} kind={b.check_in === tomorrow ? "Demain" : fr(b.check_in, { weekday: "short", day: "numeric", month: "short" })} />)}
        </section>

        <div class="ad-stack">
          <section class="ad-card">
            <h2>Messages en attente</h2>
            {unreadByBooking.length === 0 && <Empty>Aucun message en attente de réponse.</Empty>}
            {unreadByBooking.map(({ booking, last }) => (
              <button type="button" class="ad-row" onClick={() => go(`messages/${booking.id}`)}>
                <span class="ad-avatar">{(booking.guest_name || "?")[0]}</span>
                <span class="ad-row-main"><strong>{booking.guest_name}</strong><small class="ad-ellipsis">{last.body}</small></span>
                <Badge tone="warn">Nouveau</Badge>
              </button>
            ))}
          </section>

          <section class="ad-card">
            <h2>Remplissage des 30 prochains jours</h2>
            <ul class="ad-meters">
              {occ.map((o) => (
                <li>
                  <span class="ad-meter-label">{o.room.name}<b>{o.pct} %</b></span>
                  <span class="ad-meter" role="meter" aria-valuenow={o.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Occupation ${o.room.name}`}>
                    <i style={{ width: `${o.pct}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
