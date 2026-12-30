"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, Avatar, personMeta, ReportButton } from "@/components/community/ui";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth";
import type { PublicProfile } from "@/lib/community";
import { friendBotLink, friendLink, matchPerson, parseFriendCode, type FriendPerson, type FriendsState, type Relation } from "@/lib/friends";
import { SITE_URL } from "@/lib/site";
import { tgHaptic, tgOpenLink, useTgMode } from "@/lib/telegramApp";
import { useProfile } from "@/lib/useProfile";

// Друзья (комьюнити): моя ссылка «добавь меня в друзья», добавить по коду, заявки мне и от меня, список друзей с поиском.
// «Написать» открывает личный чат комьюнити. Контактов нет — только карточка участника. Блокировка прячет людей
// друг от друга и удаляет дружбу (сервер). addCode — код из ссылки /f/<код> (страница /community/friends?add=…).

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;

export default function Friends({ addCode, onAddDone }: { addCode?: string | null; onAddDone?: () => void }) {
  const router = useRouter();
  const [st, setSt] = useState<FriendsState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notReady, setNotReady] = useState(false);
  const [preview, setPreview] = useState<string | null>(addCode ?? null);
  const [actErr, setActErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api<FriendsState>("/api/friends");
    if (r.ok) {
      setSt(r.data);
      setErr(null);
    } else if (r.data.error === "not_ready") setNotReady(true);
    else setErr(r.data.message ?? "Друзья сейчас недоступны. Попробуй позже.");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (addCode) setPreview(addCode);
  }, [addCode]);

  async function act(action: "accept" | "decline" | "cancel" | "remove" | "request", userId: string) {
    setActErr(null);
    tgHaptic("select");
    const r = await api("/api/friends", { method: "POST", json: { action, userId } });
    if (!r.ok) setActErr(r.data.message ?? "Не получилось. Попробуй ещё раз.");
    else if (action === "accept") track("friend_accept");
    await load();
  }
  async function block(userId: string) {
    if (!confirm("Заблокировать? Вы перестанете видеть друг друга, дружба и переписка закроются.")) return;
    await api("/api/community/block", { method: "POST", json: { userId, block: true } });
    await load();
  }
  async function write(userId: string) {
    setActErr(null);
    const r = await api<{ id: string }>("/api/community/chats", { method: "POST", json: { userId } });
    if (r.ok) router.push(`/community/chats?c=${r.data.id}`);
    else setActErr(r.data.message ?? "Не удалось открыть чат.");
  }

  if (notReady) {
    return <EmptyState icon={<I.UserPlus size={20} />} title="Друзья появятся совсем скоро" text="Раздел ещё настраивается. Пока можно звать на ивенты ссылкой — кнопка «Поделиться ссылкой на ивент» в ленте ивентов." action={<Link href="/events" className="btn-secondary py-2.5 text-sm">Ивенты</Link>} />;
  }
  if (err) return <p className="rounded-2xl bg-orange-soft px-5 py-3 text-sm font-semibold text-orange-ink-2">{err}</p>;
  if (!st) return <p className="text-muted">Загрузка…</p>;

  return (
    <div className="space-y-5">
      {preview && (
        <AddPreview
          code={preview}
          hasCard={st.hasCard}
          onClose={() => {
            setPreview(null);
            onAddDone?.();
          }}
          onChanged={load}
          onWrite={write}
        />
      )}
      {!st.hasCard ? <QuickCard onCreated={load} /> : <MyLink code={st.code} onReset={(code) => setSt({ ...st, code })} onPreview={setPreview} />}
      {actErr && <p className="text-sm font-semibold text-red" role="alert">{actErr}</p>}

      {st.incoming.length > 0 && (
        <section className="space-y-2" aria-labelledby="frIn">
          <h2 id="frIn" className="text-lg font-extrabold">Заявки в друзья <span className="text-muted">· {st.incoming.length}</span></h2>
          <ul className="card divide-y divide-line-3 p-0">
            {st.incoming.map((p) => (
              <PersonRow key={p.userId} p={p}>
                <button className="btn-primary px-3.5 py-2 text-sm" onClick={() => act("accept", p.userId)}>Принять</button>
                <button className="btn-secondary px-3.5 py-2 text-sm" onClick={() => act("decline", p.userId)}>Отклонить</button>
              </PersonRow>
            ))}
          </ul>
        </section>
      )}

      <FriendList friends={st.friends} onWrite={write} onRemove={(id) => confirm("Удалить из друзей? Переписка останется.") && act("remove", id)} onBlock={block} />

      {st.outgoing.length > 0 && (
        <section className="space-y-2" aria-labelledby="frOut">
          <h2 id="frOut" className="text-lg font-extrabold">Ждут ответа <span className="text-muted">· {st.outgoing.length}</span></h2>
          <ul className="card divide-y divide-line-3 p-0">
            {st.outgoing.map((p) => (
              <PersonRow key={p.userId} p={p} note="заявка отправлена">
                <button className="btn-secondary px-3.5 py-2 text-sm" onClick={() => act("cancel", p.userId)}>Отменить</button>
              </PersonRow>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PersonRow({ p, note, children }: { p: PublicProfile; note?: string; children?: React.ReactNode }) {
  const meta = personMeta(p);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar name={p.name} avatar={p.avatar} size={44} />
      <div className="min-w-0 flex-[1_1_140px]">
        <div className="truncate font-extrabold" translate="no">{p.name}</div>
        {(meta || note) && <div className="truncate text-xs text-muted">{[meta, note].filter(Boolean).join(" · ")}</div>}
      </div>
      {children && <div className="flex flex-none flex-wrap gap-2">{children}</div>}
    </li>
  );
}

function FriendList({ friends, onWrite, onRemove, onBlock }: { friends: FriendPerson[]; onWrite: (id: string) => void; onRemove: (id: string) => void; onBlock: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = friends.filter((p) => matchPerson(p, q));
  return (
    <section className="space-y-2" aria-labelledby="frList">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="frList" className="text-lg font-extrabold">Мои друзья <span className="text-muted">· {friends.length}</span></h2>
        {friends.length > 5 && <input className="input w-full py-2 text-sm sm:w-64" placeholder="Найти друга" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Найти друга" />}
      </div>
      {!friends.length ? (
        <EmptyState
          icon={<I.Users size={20} />}
          title="Друзей пока нет"
          text="Отправь свою ссылку однокласснику или добавь человека из раздела «Люди» — кнопкой «В друзья» на карточке."
          action={<Link href="/community?tab=people" className="btn-secondary py-2.5 text-sm">Люди в комьюнити</Link>}
        />
      ) : !list.length ? (
        <p className="text-sm text-muted">Никого не нашли по этому слову.</p>
      ) : (
        <ul className="card divide-y divide-line-3 p-0">
          {list.map((p) => (
            <li key={p.userId}>
              <div className="flex items-center gap-3 px-4 py-3">
                <Avatar name={p.name} avatar={p.avatar} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-extrabold" translate="no">{p.name}</div>
                  {personMeta(p) && <div className="truncate text-xs text-muted">{personMeta(p)}</div>}
                </div>
                <button className="btn-primary flex-none px-3.5 py-2 text-sm" onClick={() => onWrite(p.userId)}>Написать</button>
                <button
                  className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted hover:bg-line-3"
                  aria-label={`Ещё: ${p.name}`}
                  aria-expanded={open === p.userId}
                  onClick={() => setOpen(open === p.userId ? null : p.userId)}
                >
                  <I.More size={18} />
                </button>
              </div>
              {open === p.userId && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pb-3 pl-[72px]">
                  <button className="inline-flex min-h-9 items-center text-xs font-bold text-muted hover:text-ink" onClick={() => onRemove(p.userId)}>Удалить из друзей</button>
                  <ReportButton type="profile" id={p.userId} className="inline-flex min-h-9 items-center" />
                  <button className="inline-flex min-h-9 items-center text-xs font-bold text-muted hover:text-red" onClick={() => onBlock(p.userId)}>Заблокировать</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Моя ссылка для друзей: копировать или поделиться (в Telegram — ссылкой на бота), сменить; добавить по коду друга. */
function MyLink({ code, onReset, onPreview }: { code: string | null; onReset: (code: string) => void; onPreview: (code: string) => void }) {
  const tg = useTgMode();
  const [done, setDone] = useState(false);
  const [input, setInput] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!code) return null;
  const link = friendLink(SITE_URL, code);
  async function share() {
    tgHaptic();
    const text = "Добавь меня в друзья в UniHelper";
    // В мини-приложении — окно «Поделиться» Telegram со ссылкой на бота (друг откроет её прямо в Telegram).
    if (tg && BOT && tgOpenLink(`https://t.me/share/url?url=${encodeURIComponent(friendBotLink(BOT, code!))}&text=${encodeURIComponent(text)}`)) return;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ url: link, text });
      else {
        await navigator.clipboard.writeText(link);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }
    } catch {}
  }
  async function reset() {
    if (!confirm("Сменить ссылку? Старая перестанет работать — заявки по ней больше не придут.")) return;
    setBusy(true);
    const r = await api<{ code: string }>("/api/friends/code", { method: "POST" });
    setBusy(false);
    if (r.ok) onReset(r.data.code);
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    const c = parseFriendCode(input);
    setBad(!c);
    if (c) {
      onPreview(c);
      setInput("");
    }
  }
  return (
    <section className="card space-y-4" aria-labelledby="frLink">
      <div>
        <h2 id="frLink" className="text-lg font-extrabold">Позови одноклассников</h2>
        <p className="mt-1 text-sm text-body">Отправь ссылку другу: он откроет её, войдёт в UniHelper и пришлёт заявку — ты её примешь. Телефон и почта не показываются.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-[1_1_220px] truncate rounded-xl bg-line-3 px-3 py-2.5 text-sm font-bold" translate="no">{link.replace(/^https?:\/\//, "")}</code>
        <button className="btn-primary py-2.5 text-sm" onClick={share}>
          {done ? <I.Check size={16} /> : <I.Share size={16} />}
          {done ? "Скопировано" : "Поделиться"}
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted">
        <span>Код для друга: <b className="tracking-[0.12em] text-ink" translate="no">{code}</b></span>
        <button className="inline-flex min-h-9 items-center font-bold text-primary" disabled={busy} onClick={reset}>Сменить ссылку</button>
      </div>
      <form className="flex flex-wrap gap-2 border-t border-line-3 pt-4" onSubmit={add}>
        <label className="sr-only" htmlFor="frCode">Код или ссылка друга</label>
        <input id="frCode" className="input min-w-0 flex-[1_1_200px] py-2.5 uppercase placeholder:normal-case" placeholder="Код или ссылка друга" value={input} maxLength={300} onChange={(e) => { setInput(e.target.value); setBad(false); }} autoComplete="off" />
        <button type="submit" className="btn-secondary py-2.5 text-sm" disabled={!input.trim()}>
          <I.UserPlus size={16} /> Найти
        </button>
        {bad && <p className="basis-full text-sm font-semibold text-red">Это не похоже на код: 8 букв и цифр, например K7M2Q9XA.</p>}
      </form>
    </section>
  );
}

/** Карточка по ссылке /f/<код>: кто зовёт и кнопка по тому, кто мы друг другу. */
function AddPreview({ code, hasCard, onClose, onChanged, onWrite }: { code: string; hasCard: boolean; onClose: () => void; onChanged: () => void; onWrite: (id: string) => void }) {
  const [d, setD] = useState<{ person: PublicProfile; relation: Relation } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = false;
    setD(null);
    setErr(null);
    api<{ person: PublicProfile; relation: Relation }>(`/api/friends/code?code=${encodeURIComponent(code)}`).then((r) => {
      if (off) return;
      if (r.ok) setD(r.data);
      else setErr(r.data.message ?? "Ссылка не работает. Попроси друга прислать новую.");
    });
    return () => {
      off = true;
    };
  }, [code]);
  async function send(action: "request" | "accept") {
    if (!d) return;
    setBusy(true);
    setErr(null);
    const r = await api<{ relation: Relation }>("/api/friends", { method: "POST", json: action === "request" ? { action, code } : { action, userId: d.person.userId } });
    setBusy(false);
    if (!r.ok) return setErr(r.data.message ?? "Не получилось. Попробуй ещё раз.");
    track(action === "request" ? "friend_request" : "friend_accept", { source: "link" });
    setD({ ...d, relation: r.data.relation ?? (action === "accept" ? "friends" : "outgoing") });
    onChanged();
  }
  const p = d?.person;
  return (
    <section className="card space-y-3 border-2 border-primary" aria-label="Добавить в друзья">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-extrabold uppercase tracking-[0.1em] text-primary-ink">Приглашение в друзья</div>
        <button className="-m-2 flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted" aria-label="Закрыть" onClick={onClose}><I.Close size={18} /></button>
      </div>
      {!d && !err && <p className="text-muted">Загрузка…</p>}
      {err && <p className="text-sm font-semibold text-red">{err}</p>}
      {p && d && (
        <>
          <div className="flex items-center gap-3">
            <Avatar name={p.name} avatar={p.avatar} size={56} />
            <div className="min-w-0">
              <div className="truncate text-lg font-extrabold" translate="no">{p.name}</div>
              {personMeta(p) && <div className="truncate text-sm text-muted">{personMeta(p)}</div>}
            </div>
          </div>
          {p.bio && <p className="line-clamp-3 text-sm text-body" translate="no">{p.bio}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {d.relation === "self" ? (
              <p className="text-sm text-body">Это твоя ссылка — отправь её друзьям.</p>
            ) : d.relation === "friends" ? (
              <>
                <span className="pill gap-1 bg-green-soft text-green"><I.Check size={13} /> вы друзья</span>
                <button className="btn-primary py-2.5 text-sm" onClick={() => onWrite(p.userId)}>Написать</button>
              </>
            ) : d.relation === "outgoing" ? (
              <span className="text-sm font-semibold text-body">Заявка отправлена — когда друг примет её, он появится в списке.</span>
            ) : !hasCard ? (
              <span className="text-sm text-body">Сначала создай карточку участника ниже — по ней друг поймёт, кто ты.</span>
            ) : d.relation === "incoming" ? (
              <button className="btn-primary py-2.5 text-sm" disabled={busy} onClick={() => send("accept")}>Принять заявку</button>
            ) : (
              <button className="btn-primary py-2.5 text-sm" disabled={busy} onClick={() => send("request")}><I.UserPlus size={16} /> Добавить в друзья</button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Нет карточки участника: одна кнопка — имя, класс, город и направление из анкеты; в поиске людей карточку не показываем. */
function QuickCard({ onCreated }: { onCreated: () => void }) {
  const { profile, store } = useProfile();
  const { user } = useAuth();
  // Имя и первая буква фамилии — как в карточке комьюнити; анкета может прийти позже формы — подставим, пока поле пустое.
  const words = (store?.contact?.fullName || user?.name || "").split(/\s+/).filter(Boolean);
  const suggested = words[0] ? `${words[0]}${words[1] ? ` ${words[1][0]}.` : ""}` : "";
  const [name, setName] = useState(suggested);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched && suggested) setName(suggested);
  }, [suggested, touched]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function create() {
    setBusy(true);
    setMsg(null);
    const r = await api("/api/community/me", {
      method: "PUT",
      json: { name: name.trim(), grade: profile?.grade ?? null, city: profile?.city || null, major: profile?.major || null, bio: "", skills: [], lookingFor: "", visible: false },
    });
    setBusy(false);
    if (r.ok) onCreated();
    else setMsg(r.data.message ?? "Не удалось сохранить.");
  }
  return (
    <section className="card space-y-3" aria-labelledby="frCard">
      <h2 id="frCard" className="text-lg font-extrabold">Как тебя увидят друзья</h2>
      <p className="text-sm text-body">Друзья видят имя, класс, город и направление из анкеты — без телефона и почты. В общем поиске людей карточку не покажем, это можно включить в комьюнити.</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-[1_1_200px] text-sm font-semibold">
          Имя для друзей
          <input className="input mt-1.5" value={name} maxLength={60} onChange={(e) => { setTouched(true); setName(e.target.value); }} placeholder="Азиз К." />
        </label>
        <button className="btn-primary" disabled={busy || name.trim().length < 2} onClick={create}>{busy ? "Сохраняем…" : "Готово"}</button>
      </div>
      {msg && <p className="text-sm font-semibold text-red">{msg}</p>}
    </section>
  );
}
