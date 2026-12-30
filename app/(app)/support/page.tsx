"use client";

import { useCallback, useEffect, useState } from "react";
import SupportForm from "@/components/support/SupportForm";
import TicketList from "@/components/support/TicketList";
import PageHeader from "@/components/ui/PageHeader";
import { apiFetch, useAuth } from "@/lib/auth";
import { supportError, type SupportTicket } from "@/lib/support";

// Поддержка: «Сообщить о проблеме» и мои обращения с ответами команды (API /api/support).
export default function SupportPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await apiFetch("/api/support", { cache: "no-store" });
      const j = (await r.json().catch(() => null)) as { items?: SupportTicket[]; error?: string } | null;
      if (!r.ok) throw new Error(j?.error ?? "network");
      setItems(j?.items ?? []);
      setError("");
    } catch (e) {
      setItems((cur) => cur ?? []);
      setError(supportError((e as Error).message));
    }
  }, []);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  // Пришли по ссылке из уведомления (/support#<id>) — прокрутить к обращению, когда список загрузился.
  useEffect(() => {
    if (!items?.length || !location.hash) return;
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [items]);

  return (
    <div className="mx-auto max-w-[760px] space-y-6">
      <PageHeader title="Поддержка" lead="Нашёл ошибку, есть идея или вопрос по оплате — напиши нам. Читаем каждое обращение и отвечаем здесь." />
      {sent && (
        <p className="rounded-2xl bg-green-soft px-4 py-3 text-sm font-semibold text-green" role="status">
          Обращение отправлено. Команда ответит здесь — уведомление придёт на сайт и в Telegram-бот.
        </p>
      )}
      <SupportForm onSent={(t) => { setItems((cur) => [t, ...(cur ?? [])]); setSent(true); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
      <section className="space-y-3" aria-label="Мои обращения">
        <h2 className="m-0 text-xl font-extrabold">Мои обращения</h2>
        {error && <p className="text-sm text-muted" role="alert">{error}</p>}
        {items === null ? <div className="card h-28 animate-pulse" aria-busy /> : error && !items.length ? null : <TicketList items={items} onChange={() => void load()} />}
      </section>
    </div>
  );
}
