"use client";

import { useCallback, useEffect, useState } from "react";
import { KIND_LABEL, PLATFORM_LABEL, STATUS_LABEL, ticketNo, type StaffTicket, type SupportStatus } from "@/lib/support";

// Админка → «Поддержка»: обращения учеников с фильтром по статусу, скриншот, переписка, ответ и закрытие.
// Те же действия — в боте у команды (карточки с кнопками «Ответить» и «Закрыть», /support).

type Ticket = StaffTicket & { screenshot: boolean; closed_by: string | null; updated_at: string };
type Data = { items: Ticket[]; total: number; open: number };
const FILTERS: { key: SupportStatus | "all"; label: string }[] = [
  { key: "open", label: "Ждут ответа" }, { key: "answered", label: "С ответом" }, { key: "closed", label: "Закрытые" }, { key: "all", label: "Все" },
];
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" });

export default function AdminSupportPage() {
  const [status, setStatus] = useState<SupportStatus | "all">("open");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/support?status=${status}&page=${page}`, { cache: "no-store" });
    if (r.status === 503) throw new Error("unavailable");
    if (!r.ok) throw new Error("load");
    setData(await r.json());
    setError("");
  }, [status, page]);
  useEffect(() => {
    load().catch((e: Error) => setError(e.message === "unavailable" ? "Поддержка недоступна: примените миграцию 0051_support.sql." : "Не удалось загрузить обращения."));
  }, [load]);

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-extrabold">Поддержка</h1>
      <p className="max-w-[720px] text-sm text-body">
        Обращения из «Сообщить о проблеме» (сайт, мини-приложение, приложение). Ответ уходит ученику уведомлением на сайте и в бот.
        Команда бота видит те же обращения карточками и командой /support.
      </p>
      <div className="tabs-row" role="radiogroup" aria-label="Статус">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" role="radio" aria-checked={status === f.key} data-on={status === f.key} className="chip min-h-10 whitespace-nowrap px-4 text-sm"
            onClick={() => { setStatus(f.key); setPage(0); setData(null); }}>
            {f.label}{f.key === "open" && data ? ` · ${data.open}` : ""}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="font-semibold text-red">{error}</p>}
      {!data && !error && <div className="card h-28 animate-pulse" aria-busy />}
      {data && data.items.length === 0 && <p className="text-muted">Обращений нет.</p>}
      <ul className="space-y-3">
        {data?.items.map((t) => <Item key={t.id} t={t} onDone={() => void load()} />)}
      </ul>
      {data && data.total > 30 && (
        <div className="flex gap-2">
          <button className="btn-secondary py-2 text-sm" disabled={page === 0} onClick={() => { setPage(page - 1); setData(null); }}>Назад</button>
          <button className="btn-secondary py-2 text-sm" disabled={(page + 1) * 30 >= data.total} onClick={() => { setPage(page + 1); setData(null); }}>Дальше</button>
        </div>
      )}
    </div>
  );
}

function Item({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/admin/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: t.id, ...body }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr("Не получилось — обновите страницу и попробуйте ещё раз.");
    setText("");
    onDone();
  };
  return (
    <li className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="pill bg-primary-soft text-primary-ink">{KIND_LABEL[t.kind]}</span>
        <span className="pill bg-line-3 text-muted">{STATUS_LABEL[t.status]}{t.closed_by && t.status === "closed" ? ` · ${t.closed_by}` : ""}</span>
        <b translate="no">{t.user_name ?? "Без имени"}</b>
        {t.tg_username && <span className="text-muted" translate="no">@{t.tg_username}</span>}
        <span className="ml-auto text-xs text-muted">{`№${ticketNo(t.id)} · ${when(t.created_at)}`}</span>
      </div>
      <div className="text-xs text-muted">
        <span translate="no">{t.context.path}</span> · {PLATFORM_LABEL[t.context.platform] ?? t.context.platform}{t.context.appVersion ? ` ${t.context.appVersion}` : ""} · {t.context.lang} · аккаунт <code translate="no">{t.user_id}</code>
      </div>
      <p className="whitespace-pre-line break-words" translate="no">{t.text}</p>
      {t.screenshot && <a className="inline-flex min-h-9 items-center text-sm font-bold text-primary" href={`/api/admin/support?shot=${t.id}`} target="_blank" rel="noreferrer">Открыть скриншот</a>}
      {t.replies.length > 0 && (
        <ol className="space-y-2 border-t border-line-3 pt-3">
          {t.replies.map((r) => (
            <li key={r.id} className={`rounded-xl px-3 py-2 text-sm ${r.author === "staff" ? "bg-primary-soft" : "bg-line-3"}`}>
              <b>{r.author === "staff" ? `Команда${r.by ? ` (${r.by})` : ""}` : "Ученик"}</b> <span className="text-xs text-muted">{when(r.created_at)}</span>
              <p className="mt-0.5 whitespace-pre-line break-words" translate="no">{r.text}</p>
            </li>
          ))}
        </ol>
      )}
      <textarea className="input min-h-20" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Ответ ученику" aria-label="Ответ ученику" />
      {err && <p role="alert" className="text-sm font-semibold text-red">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary py-2.5 text-sm" disabled={busy || text.trim().length < 5} onClick={() => void act({ action: "reply", text: text.trim() })}>Ответить</button>
        {t.status === "closed"
          ? <button className="btn-secondary py-2.5 text-sm" disabled={busy} onClick={() => void act({ action: "reopen" })}>Открыть снова</button>
          : <button className="btn-secondary py-2.5 text-sm" disabled={busy} onClick={() => void act({ action: "close" })}>Закрыть</button>}
      </div>
    </li>
  );
}
