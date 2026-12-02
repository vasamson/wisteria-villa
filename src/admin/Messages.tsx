import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { useAdmin, fr, firstName, frTime, go, roomOf } from "./store";
import { Empty, Icon } from "./ui";
import { admin } from "../lib/api";
import { todayStr } from "../../supabase/functions/_shared/pricing.ts";

export default function Messages({ openId }: { openId?: string }) {
  const { state, reload, toast } = useAdmin();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [filter, setFilter] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const t = todayStr();

  // Conversations : séjours avec messages + séjours à venir (pour écrire en premier)
  const convs = useMemo(() => {
    const withMsg = new Set(state.messages.map((m) => m.booking_id));
    return state.bookings
      .filter((b) => b.status !== "blocked" && b.email && (withMsg.has(b.id) || (b.status === "confirmed" && b.check_out >= t)))
      .map((b) => {
        const ms = state.messages.filter((m) => m.booking_id === b.id);
        const last = ms.at(-1);
        return { b, last, unread: ms.filter((m) => m.sender === "guest" && !m.read_at).length, sortKey: last?.created_at || b.created_at };
      })
      .filter((c) => !filter || c.b.guest_name.toLowerCase().includes(filter.toLowerCase()))
      .sort((a, b) => (b.unread - a.unread) || b.sortKey.localeCompare(a.sortKey));
  }, [state, filter]);

  const current = openId ? state.bookings.find((b) => b.id === openId) : undefined;
  const thread = current ? state.messages.filter((m) => m.booking_id === current.id) : [];
  const room = current ? roomOf(state, current.room_id) : undefined;

  useEffect(() => {
    if (current && thread.some((m) => m.sender === "guest" && !m.read_at)) admin.markRead(current.id).then(reload);
    endRef.current?.scrollIntoView({ block: "end" });
  }, [openId, thread.length]);

  useEffect(() => setText(""), [openId]);

  const fill = (body: string) =>
    body.replaceAll("{prenom}", firstName(current?.guest_name || "")).replaceAll("{arrivee}", current ? fr(current.check_in, { weekday: "long", day: "numeric", month: "long" }) : "")
      .replaceAll("{chambre}", room?.name || "");

  async function send(e?: Event) {
    e?.preventDefault();
    if (!current || !text.trim()) return;
    setSending(true);
    try { await admin.sendMessage(current.id, text.trim()); setText(""); await reload(); toast("Message envoyé"); }
    catch (err) { toast((err as Error).message, "error"); }
    setSending(false);
  }

  return (
    <div class={`ad-page ad-inbox ${current ? "has-thread" : ""}`}>
      <aside class="ad-convs">
        <header class="ad-convs-head">
          <h1>Messages</h1>
          <input class="ad-input" type="search" placeholder="Rechercher…" value={filter} onInput={(e) => setFilter((e.target as HTMLInputElement).value)} />
        </header>
        <div class="ad-convs-list">
          {convs.length === 0 && <Empty>Aucune conversation pour le moment.</Empty>}
          {convs.map(({ b, last, unread }) => (
            <button type="button" key={b.id} class={`ad-conv ${openId === b.id ? "is-on" : ""} ${unread ? "is-unread" : ""}`} onClick={() => go(`messages/${b.id}`)}>
              <span class="ad-avatar" style={{ background: roomOf(state, b.room_id)?.color }}>{(b.guest_name || "?")[0]}</span>
              <span class="ad-conv-main">
                <span class="ad-conv-top"><strong>{b.guest_name}</strong><time>{last ? frTime(last.created_at) : ""}</time></span>
                <small>{roomOf(state, b.room_id)?.name} · {fr(b.check_in)} → {fr(b.check_out)}</small>
                <span class="ad-conv-last">{last ? `${last.sender === "host" ? "Vous : " : ""}${last.body}` : "Aucun message, écrivez en premier"}</span>
              </span>
              {unread > 0 && <span class="ad-count">{unread}</span>}
            </button>
          ))}
        </div>
      </aside>

      <section class="ad-thread">
        {!current ? (
          <div class="ad-thread-empty"><Icon name="chat" size={40} /><p>Sélectionnez une conversation</p></div>
        ) : (
          <>
            <header class="ad-thread-head">
              <button type="button" class="ad-icon-btn ad-back" onClick={() => go("messages")} aria-label="Retour"><Icon name="left" /></button>
              <div>
                <strong>{current.guest_name}</strong>
                <small>{room?.name} · {fr(current.check_in)} → {fr(current.check_out)} · {current.adults + current.children} pers.</small>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => go(`bookings/${current.id}`)}>Réservation</button>
            </header>
            <div class="ad-thread-body">
              {thread.length === 0 && <Empty>Pas encore de message. Envoyez par exemple les instructions d'arrivée.</Empty>}
              {thread.map((m) => (
                <div key={m.id} class={`ad-msg is-${m.sender}`}>
                  <p>{m.body}</p>
                  <time>{new Date(m.created_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{m.sender === "host" && m.read_at ? " · Lu" : ""}</time>
                </div>
              ))}
              <div ref={endRef} />
            </div>
            <form class="ad-compose" onSubmit={send}>
              <div class="ad-templates">
                {state.settings.templates.map((tpl) => (
                  <button type="button" onClick={() => setText(fill(tpl.body))}>{tpl.title}</button>
                ))}
              </div>
              <div class="ad-compose-row">
                <textarea class="ad-input" rows={3} placeholder={`Répondre à ${firstName(current.guest_name)}… (le voyageur est prévenu par e-mail)`} value={text}
                  onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }} />
                <button class="btn" disabled={sending || !text.trim()} aria-label="Envoyer">{sending ? <span class="spinner" /> : <Icon name="send" size={18} />}</button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
