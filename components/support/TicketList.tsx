"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import { TZ } from "@/components/ui/DateBadge";
import EmptyState from "@/components/ui/EmptyState";
import { apiFetch } from "@/lib/auth";
import { KIND_LABEL, REPLY_MAX, STATUS_LABEL, supportError, ticketNo, type SupportTicket } from "@/lib/support";

// Мои обращения в поддержку: тип, статус, текст и переписка с командой; в открытое обращение можно дописать.

const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: TZ });
const TONE = { open: "bg-orange-soft text-orange-ink-2", answered: "bg-green-soft text-green", closed: "bg-line-3 text-muted" } as const;

export default function TicketList({ items, onChange }: { items: SupportTicket[]; onChange: () => void }) {
  if (!items.length)
    return <EmptyState icon={<I.Chat size={20} />} title="Обращений пока нет" text="Если что-то сломалось или есть идея — напиши выше. Ответ команды появится здесь." />;
  return (
    <ul className="space-y-3">
      {items.map((t) => <Ticket key={t.id} t={t} onChange={onChange} />)}
    </ul>
  );
}

function Ticket({ t, onChange }: { t: SupportTicket; onChange: () => void }) {
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    if (busy || reply.trim().length < 5) return setError("Напиши хотя бы пару слов.");
    setBusy(true);
    setError("");
    try {
      const r = await apiFetch("/api/support/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: t.id, text: reply.trim() }) });
      if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "network");
      setReply("");
      setOpen(false);
      onChange();
    } catch (e) {
      setError(supportError((e as Error).message));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li id={t.id} className="card scroll-mt-24 space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="pill bg-primary-soft text-primary-ink">{KIND_LABEL[t.kind]}</span>
        <span className={`pill ${TONE[t.status]}`}>{STATUS_LABEL[t.status]}</span>
        <span className="ml-auto text-xs text-muted">{`№${ticketNo(t.id)} · ${when(t.created_at)}`}</span>
      </div>
      <p className="whitespace-pre-line break-words text-[15px] leading-relaxed" translate="no">{t.text}</p>
      {t.has_screenshot && <p className="flex items-center gap-1.5 text-xs text-muted"><I.Check size={14} /> Скриншот приложен</p>}
      {t.replies.length > 0 && (
        <ol className="space-y-2 border-t border-line-3 pt-3">
          {t.replies.map((r) => (
            <li key={r.id} className={`rounded-2xl px-3.5 py-2.5 ${r.author === "staff" ? "bg-primary-soft" : "bg-line-3"}`}>
              <div className="text-xs font-extrabold">{r.author === "staff" ? "Команда UniHelper" : "Ты"} <span className="font-semibold text-muted">· {when(r.created_at)}</span></div>
              <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed" translate="no">{r.text}</p>
            </li>
          ))}
        </ol>
      )}
      {t.status !== "closed" && (open ? (
        <div className="space-y-2">
          <textarea className="input min-h-24" autoFocus value={reply} maxLength={REPLY_MAX} onChange={(e) => setReply(e.target.value)} placeholder="Уточнение или ответ команде" aria-label="Дописать в обращение" />
          {error && <p className="text-sm font-semibold text-red" role="alert">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary py-2.5 text-sm" disabled={busy} onClick={() => void send()}>{busy ? "Отправляем…" : "Отправить"}</button>
            <button type="button" className="btn-secondary py-2.5 text-sm" onClick={() => { setOpen(false); setError(""); }}>Отмена</button>
          </div>
        </div>
      ) : (
        <button type="button" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-primary" onClick={() => setOpen(true)}>
          <I.Pen size={16} /> Дописать
        </button>
      ))}
    </li>
  );
}
