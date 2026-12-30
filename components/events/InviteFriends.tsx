"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, Avatar, personMeta } from "@/components/community/ui";
import * as I from "@/components/icons";
import { track } from "@/lib/analytics";
import type { EventItem } from "@/lib/content/events";
import { eventShareUrl } from "@/lib/eventLinks";
import { matchPerson, type InviteCandidate } from "@/lib/friends";
import { SITE_URL } from "@/lib/site";
import { tgHaptic } from "@/lib/telegramApp";

// «Позвать друзей» на ивент: список друзей с галочками и поиском. Каждому выбранному — уведомление на сайте
// («<имя> зовёт тебя на ивент …») и сообщение в бот, если Telegram подключён и уведомления не выключены.
// Одного друга на один ивент зовём один раз, до 20 приглашений в сутки (сервер). Кто ещё не в UniHelper — ссылка на ивент.

type Data = { friends: InviteCandidate[]; left: number };

export default function InviteFriends({ e, onClose }: { e: Pick<EventItem, "id" | "title">; onClose: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "not_ready" | "no_card" | "error">("loading");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ sent: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    api<Data>(`/api/friends/invite?eventId=${encodeURIComponent(e.id)}`).then((r) => {
      if (off) return;
      if (r.ok) {
        setData(r.data);
        setState("ready");
      } else setState(r.data.error === "not_ready" ? "not_ready" : "error");
    });
    return () => {
      off = true;
    };
  }, [e.id]);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const friends = data?.friends ?? [];
  const list = friends.filter((p) => matchPerson(p, q));
  const left = data?.left ?? 0;
  const toggle = (id: string) => {
    tgHaptic("select");
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= left ? p : [...p, id]));
  };

  async function send() {
    setBusy(true);
    setErr(null);
    const r = await api<{ sent: number; left: number }>("/api/friends/invite", { method: "POST", json: { eventId: e.id, userIds: picked } });
    setBusy(false);
    if (!r.ok) {
      if (r.data.error === "no_profile") setState("no_card");
      return setErr(r.data.message ?? "Не получилось позвать. Попробуй ещё раз.");
    }
    track("event_invite", { cards: r.data.sent });
    setResult({ sent: r.data.sent });
    setData((d) => (d ? { left: r.data.left, friends: d.friends.map((f) => (picked.includes(f.userId) ? { ...f, invited: true } : f)) } : d));
    setPicked([]);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(10,14,28,.5)] sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-labelledby="invT"
        className="flex max-h-[88vh] w-full max-w-[520px] flex-col rounded-t-[26px] bg-surface-solid sm:rounded-[26px]"
        onClick={(ev) => ev.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-2 border-b border-line-3 px-5 pb-3 pt-5">
          <div className="min-w-0">
            <h2 id="invT" className="text-xl font-extrabold">Позвать друзей</h2>
            <p className="mt-0.5 truncate text-sm text-muted" translate="no">{e.title}</p>
          </div>
          <button className="-mr-2 flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted" aria-label="Закрыть" onClick={onClose}><I.Close size={18} /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {result && (
            <p className="flex items-start gap-2 rounded-xl bg-green-soft px-3 py-2.5 text-sm font-semibold text-green" role="status">
              <I.Check size={16} className="mt-0.5 flex-none" />
              {result.sent ? `Готово: позвали друзей — ${result.sent}. Им придёт уведомление на сайте и в Telegram, если он подключён.` : "Этих друзей ты уже звал(а) на этот ивент."}
            </p>
          )}
          {state === "loading" && <p className="text-muted">Загрузка…</p>}
          {state === "error" && <p className="text-sm font-semibold text-red">Не получилось загрузить друзей. Проверь интернет.</p>}
          {state === "not_ready" && <p className="text-sm text-body">Друзья появятся совсем скоро. Пока позови по ссылке — она ниже.</p>}
          {state === "no_card" && (
            <p className="text-sm text-body">
              Сначала создай карточку участника — по ней друзья поймут, кто зовёт. <Link href="/community/friends" className="font-bold text-primary">Открыть «Друзья»</Link>
            </p>
          )}
          {state === "ready" && !friends.length && (
            <div className="rounded-2xl border border-dashed border-line p-4 text-sm text-body">
              <p className="font-extrabold text-ink">Друзей пока нет</p>
              <p className="mt-1">Добавь одноклассников в разделе «Друзья» — и зови их на ивенты в пару касаний.</p>
              <Link href="/community/friends" className="btn-secondary mt-3 py-2.5 text-sm"><I.UserPlus size={16} /> Найти друзей</Link>
            </div>
          )}
          {state === "ready" && friends.length > 0 && (
            <>
              {friends.length > 6 && <input className="input py-2.5" placeholder="Найти друга" value={q} onChange={(ev) => setQ(ev.target.value)} aria-label="Найти друга" />}
              <ul className="space-y-1" aria-label="Друзья">
                {list.map((p) => {
                  const off = p.invited || p.going;
                  const on = picked.includes(p.userId);
                  return (
                    <li key={p.userId}>
                      <label className={`flex min-h-14 items-center gap-3 rounded-2xl px-2 py-1.5 ${off ? "opacity-60" : "cursor-pointer hover:bg-line-3"}`}>
                        <input type="checkbox" className="h-5 w-5 flex-none" checked={on || off} disabled={off || (!on && picked.length >= left)} onChange={() => toggle(p.userId)} />
                        <Avatar name={p.name} avatar={p.avatar} size={40} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold" translate="no">{p.name}</span>
                          <span className="block truncate text-xs text-muted">{p.going ? "уже записан(а)" : p.invited ? "уже позван(а)" : personMeta(p)}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
                {!list.length && <li className="px-2 py-3 text-sm text-muted">Никого не нашли.</li>}
              </ul>
            </>
          )}
          <ShareRow id={e.id} />
        </div>

        {state === "ready" && friends.length > 0 && (
          <footer className="space-y-2 border-t border-line-3 px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
            {err && <p className="text-sm font-semibold text-red" role="alert">{err}</p>}
            <button className="btn-primary w-full" disabled={busy || !picked.length} onClick={send}>
              {busy ? "Зовём…" : picked.length ? `Позвать: ${picked.length}` : "Выбери друзей"}
            </button>
            <p className="text-center text-xs text-muted">{left ? `Сегодня можно позвать ещё ${left}` : "На сегодня приглашения закончились — продолжи завтра."}</p>
          </footer>
        )}
      </div>
    </div>
  );
}

/** Для тех, кто ещё не в друзьях или не в UniHelper: ссылка на ивент (после входа и анкеты сразу запись). */
function ShareRow({ id }: { id: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    const url = eventShareUrl(SITE_URL, id);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ url });
      else await navigator.clipboard.writeText(url);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {}
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-line-3 px-3 py-2.5">
      <I.Share size={18} className="flex-none text-primary" />
      <p className="min-w-0 flex-1 text-sm text-body">Друг ещё не в UniHelper? Отправь ссылку — после входа он сразу попадёт на запись.</p>
      <button type="button" className="btn-secondary flex-none px-3 py-2 text-sm" onClick={copy}>
        {done ? <I.Check size={15} /> : <I.Copy size={15} />}
        {done ? "Готово" : "Ссылка"}
      </button>
    </div>
  );
}
