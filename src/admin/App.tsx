import { useEffect, useState } from "preact/hooks";
import "../styles/admin.css";
import { admin } from "../lib/api";
import { DEMO, url } from "../lib/config";
import { AdminCtx, useAdminLoader } from "./store";
import { Icon } from "./ui";
import Dashboard from "./Dashboard";
import CalendarView from "./CalendarView";
import Bookings from "./Bookings";
import Messages from "./Messages";
import Rooms from "./Rooms";
import SettingsView from "./SettingsView";
import Guests from "./Guests";
import Invoices from "./Invoices";

const NAV = [
  ["dashboard", "Accueil", "home"],
  ["calendar", "Calendrier", "calendar"],
  ["bookings", "Réservations", "list"],
  ["messages", "Messages", "chat"],
  ["guests", "Clients", "user"],
  ["invoices", "Factures", "doc"],
  ["rooms", "Chambres", "bed"],
  ["settings", "Réglages", "settings"],
] as const;

function useHash() {
  const [h, setH] = useState(() => location.hash.slice(1) || "dashboard");
  useEffect(() => {
    const on = () => setH(location.hash.slice(1) || "dashboard");
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return h;
}

export default function App({ photos }: { photos: Record<string, string> }) {
  const [session, setSession] = useState<{ email: string } | null | undefined>(undefined);
  useEffect(() => { admin.session().then(setSession); }, []);
  if (session === undefined) return <div class="ad-boot"><span class="spinner" /></div>;
  if (!session) return <Login onDone={() => admin.session().then(setSession)} />;
  return <Shell photos={photos} onSignOut={async () => { await admin.signOut(); setSession(null); }} />;
}

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(DEMO ? "evelyne@wisteria-villa.fr" : "");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <div class="ad-login">
      <form class="ad-login-card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr("");
        try { await admin.signIn(email, pw); onDone(); } catch (x) { setErr((x as Error).message); }
        setBusy(false);
      }}>
        <p class="ad-login-brand">Wisteria Villa</p>
        <h1>Espace propriétaire</h1>
        <label class="ad-field"><span>E-mail</span><input class="ad-input" type="email" autocomplete="username" required value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} /></label>
        <label class="ad-field"><span>Mot de passe</span><input class="ad-input" type="password" autocomplete="current-password" required value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /></label>
        {DEMO && <p class="ad-note">Démonstration : le mot de passe est <strong>demo</strong>.</p>}
        {err && <p class="ad-error">{err}</p>}
        <button class="btn btn-lg btn-block" disabled={busy}>{busy ? <span class="spinner" /> : "Se connecter"}</button>
        {!DEMO && (
          <button type="button" class="ad-link" onClick={async () => { if (!email) { setErr("Saisissez votre e-mail."); return; } await admin.resetPassword(email); setSent(true); }}>
            {sent ? "E-mail de réinitialisation envoyé ✓" : "Mot de passe oublié ?"}
          </button>
        )}
        <a class="ad-link" href={url("/")}>← Retour au site</a>
      </form>
    </div>
  );
}

function Shell({ photos, onSignOut }: { photos: Record<string, string>; onSignOut: () => void }) {
  const { state, error, reload } = useAdminLoader();
  const hash = useHash();
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: string }[]>([]);
  const toast = (msg: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3200);
  };

  if (error) return <div class="ad-boot"><p class="ad-error">Erreur : {error}</p></div>;
  if (!state) return <div class="ad-boot"><span class="spinner" /></div>;

  const [section, id] = hash.split("/");
  const unread = state.messages.filter((m) => m.sender === "guest" && !m.read_at).length;

  let page;
  switch (section) {
    case "calendar": page = <CalendarView />; break;
    case "bookings": page = <Bookings openId={id} />; break;
    case "messages": page = <Messages openId={id} />; break;
    case "guests": page = <Guests openId={id} />; break;
    case "invoices": page = <Invoices openId={id} />; break;
    case "rooms": page = <Rooms openId={id} />; break;
    case "settings": page = <SettingsView onSignOut={onSignOut} />; break;
    default: page = <Dashboard />;
  }

  return (
    <AdminCtx.Provider value={{ state, reload, photos, toast }}>
      <div class="ad-shell">
        <nav class="ad-nav" aria-label="Administration">
          <a class="ad-brand" href="#dashboard"><span>W</span><b>Wisteria Villa</b></a>
          {NAV.map(([k, label, icon]) => (
            <a href={`#${k}`} class={section === k || (!section && k === "dashboard") || (section === "" && k === "dashboard") ? "is-on" : ""} aria-current={section === k ? "page" : undefined}>
              <Icon name={icon} /><span>{label}</span>
              {k === "messages" && unread > 0 && <em class="ad-count">{unread}</em>}
            </a>
          ))}
          <a class="ad-nav-site" href={url("/")} target="_blank"><Icon name="ext" /><span>Voir le site</span></a>
        </nav>
        <main class="ad-main">
          {DEMO && <div class="ad-demo">Mode démonstration : les données sont fictives et restent dans ce navigateur. Faites une réservation sur le site pour la voir apparaître ici.</div>}
          {page}
        </main>
        <div class="ad-toasts" aria-live="polite">
          {toasts.map((t) => <p key={t.id} class={`ad-toast is-${t.tone}`}>{t.msg}</p>)}
        </div>
      </div>
    </AdminCtx.Provider>
  );
}
