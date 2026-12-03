"use client";

import { useCallback, useEffect, useState } from "react";
import * as I from "@/components/icons";
import type { EventItem } from "@/lib/content/events";
import { answerText, APP_STATUSES, REVIEW_STATUSES, STATUS_LABEL, STATUS_TONE, type AppStatus, type ApplicationCfg, type FileMeta, type HistoryItem } from "@/lib/eventForms";

// Заявки на ивенты UniHelper: то же, что владелец видит в боте, — ответы, согласия, файлы и чек, решение и ответ ученику.

type App = {
  id: string; event_id: string; status: AppStatus; answers: Record<string, string | string[] | boolean>; consents: Record<string, { text: string; at: string }>;
  files: FileMeta[]; payment: { amount: number | null; currency: string } | null; reply: string | null; history: HistoryItem[]; owner_tg: number | null;
  delivered_at: string | null; created_at: string; updated_at: string;
};
const when = (s: string) => new Date(s).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" });

export default function AdminApplications() {
  const [events, setEvents] = useState<(EventItem & { application: ApplicationCfg })[]>([]);
  const [eventId, setEventId] = useState("");
  const [status, setStatus] = useState<AppStatus | "all">("all");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ rows: App[]; total: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/content").then((r) => r.json()).then((j: { events: EventItem[] }) => setEvents(j.events.filter((e) => e.registrationMode === "application" && e.application) as (EventItem & { application: ApplicationCfg })[])).catch(() => {});
  }, []);
  const load = useCallback(async () => {
    const sp = new URLSearchParams({ status, page: String(page), ...(eventId ? { event: eventId } : {}) });
    const r = await fetch(`/api/admin/events/applications?${sp}`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return setErr("Не удалось загрузить заявки");
    setErr(null);
    setData(await r.json());
  }, [eventId, status, page]);
  useEffect(() => { void load(); }, [load]);

  async function act(id: string, body: { status?: AppStatus; reply?: string | null }) {
    const r = await fetch("/api/admin/events/applications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ...body }) }).catch(() => null);
    if (!r?.ok) return setErr("Не удалось сохранить");
    void load();
  }

  const evOf = (id: string) => events.find((e) => e.id === id);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-extrabold">Заявки на ивенты</h1>
        <p className="mt-1 max-w-3xl text-sm text-body">Ивенты в режиме «по заявке». Заявки приходят владельцу ивента в Telegram-бот с кнопками решения; здесь — то же для команды: статус, ответ ученику, чек и файлы (ссылка действует 5 минут). Ученик получает уведомление на сайте и в боте.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select className="input w-auto" value={eventId} onChange={(e) => { setEventId(e.target.value); setPage(0); }} aria-label="Ивент">
          <option value="">Все ивенты по заявке</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value as AppStatus | "all"); setPage(0); }} aria-label="Статус">
          <option value="all">Все статусы</option>
          {APP_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>
      {err && <p className="rounded-xl bg-red-soft px-4 py-3 text-sm text-red">{err}</p>}
      {data && <p className="text-sm text-muted">{`Найдено: ${data.total}`}</p>}
      <div className="space-y-3">
        {data?.rows.map((a) => <AppCard key={a.id} a={a} ev={evOf(a.event_id)} onAct={(b) => act(a.id, b)} />)}
        {data && !data.rows.length && <p className="text-sm text-muted">Заявок нет.</p>}
      </div>
      {data && data.total > 30 && (
        <div className="flex items-center gap-2">
          <button className="btn-secondary py-2 text-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Назад</button>
          <span className="text-sm text-muted">{`${page + 1} из ${Math.ceil(data.total / 30)}`}</span>
          <button className="btn-secondary py-2 text-sm" disabled={(page + 1) * 30 >= data.total} onClick={() => setPage(page + 1)}>Дальше</button>
        </div>
      )}
    </div>
  );
}

function AppCard({ a, ev, onAct }: { a: App; ev?: EventItem & { application: ApplicationCfg }; onAct: (b: { status?: AppStatus; reply?: string | null }) => void }) {
  const [reply, setReply] = useState(a.reply ?? "");
  const cfg = ev?.application;
  return (
    <article className="card space-y-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="m-0 text-base font-extrabold">{ev?.title ?? a.event_id}</h3>
          <p className="text-xs text-muted">{`№${a.id.slice(0, 8)} · подана ${when(a.created_at)} · обновлена ${when(a.updated_at)} · ${a.delivered_at ? "доставлена владельцу в бот" : "владельцу ещё не доставлена (он не писал боту)"}`}</p>
        </div>
        <span className={`pill ${STATUS_TONE[a.status]}`}>{STATUS_LABEL[a.status]}</span>
      </div>
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {(cfg?.fields ?? []).filter((f) => f.type !== "info" && f.type !== "file").map((f) => (
          <div key={f.id}><dt className="inline text-muted">{f.label}: </dt><dd className="inline font-semibold">{answerText(f, a.answers[f.id])}</dd></div>
        ))}
      </dl>
      {a.files.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {a.files.map((f) => (
            <a key={f.path} className="inline-flex items-center gap-1 font-bold text-primary" target="_blank" rel="noreferrer" href={`/api/admin/events/applications?id=${a.id}&file=${encodeURIComponent(f.path)}`}>
              {f.field === "receipt" ? "Чек об оплате" : cfg?.fields.find((x) => x.id === f.field)?.label ?? f.name} <I.External size={12} />
            </a>
          ))}
        </div>
      )}
      {a.payment && <p>{`Оплата: ${a.payment.amount != null ? `${a.payment.amount.toLocaleString("ru-RU")} ${a.payment.currency}` : "сумма не указана"} · чек ${a.files.some((f) => f.field === "receipt") ? "приложен" : "нет"}`}</p>}
      {Object.keys(a.consents).length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">{`Согласия (${Object.keys(a.consents).length})`}</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5">{Object.values(a.consents).map((c, i) => <li key={i}>{`${c.text} — ${when(c.at)}`}</li>)}</ul>
        </details>
      )}
      <details>
        <summary className="cursor-pointer font-semibold">{`История (${a.history.length})`}</summary>
        <ul className="mt-1 space-y-1">{a.history.map((h, i) => <li key={i}>{`${when(h.at)} · ${STATUS_LABEL[h.status]} · ${h.by === "student" ? "ученик" : h.by === "owner" ? "владелец (бот)" : "админ"}${h.reply ? ` · ответ: ${h.reply}` : ""}`}</li>)}</ul>
      </details>
      {a.status !== "cancelled" && (
        <>
          <div className="flex flex-wrap gap-2">
            {REVIEW_STATUSES.map((s) => (
              <button key={s} className={a.status === s ? "btn-primary py-2 text-sm" : "btn-secondary py-2 text-sm"} disabled={a.status === s} onClick={() => onAct({ status: s })}>{STATUS_LABEL[s]}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <textarea className="input min-h-16 flex-[1_1_320px] font-normal" value={reply} placeholder="Ответ ученику — придёт на сайт и в бот" onChange={(e) => setReply(e.target.value)} />
            <button className="btn-secondary self-start py-2 text-sm" disabled={reply.trim() === (a.reply ?? "")} onClick={() => onAct({ reply: reply.trim() || null })}>Отправить ответ</button>
          </div>
        </>
      )}
    </article>
  );
}
