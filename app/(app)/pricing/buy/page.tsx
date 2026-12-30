"use client";

import { useIosApp } from "@/lib/appOs";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { BackLink } from "@/components/ui/PageHeader";
import { track } from "@/lib/analytics";
import { apiFetch, useAuth } from "@/lib/auth";
import { PRO_PRICE_LABEL } from "@/lib/plans";

type Payment = { status: "pending" | "approved" | "rejected"; access_until: string | null };
type Checkout = { card: string | null; payment: Payment | null };

const errors: Record<string, string> = {
  too_large: "Размер скриншота должен быть не больше 3 МБ.",
  invalid_image: "Прикрепи скриншот в формате PNG, JPEG или WebP.",
  duplicate: "Этот чек уже отправлен или у тебя есть чек на проверке.",
  active: "Pro уже оплачен.",
};

export default function BuyProPage() {
  const ios = useIosApp();
  const { user, refreshPlan } = useAuth();
  const userId = user?.id;
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    apiFetch("/api/plan/payments", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data: Checkout = await res.json();
        if (!current) return;
        setCheckout(data);
        if (data.payment?.status === "approved") void refreshPlan();
      })
      .catch(() => { if (current) setError("Не удалось загрузить страницу оплаты. Обнови страницу."); });
    return () => { current = false; };
  }, [userId, refreshPlan]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("receipt");
    if (!(file instanceof File) || !file.size) return;
    setError("");
    if (file.size > 3 * 1024 * 1024) {
      setError(errors.too_large);
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch("/api/plan/payments", { method: "POST", body: file });
      if (!res.ok) {
        const data = await res.json();
        setError(errors[data.error] ?? "Не удалось отправить чек. Попробуй ещё раз.");
        return;
      }
      setCheckout((previous) => previous && { ...previous, payment: { status: "pending", access_until: null } });
      track("pro_payment");
    } catch {
      setError("Не удалось отправить чек. Попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  const payment = checkout?.payment;
  const active = payment?.status === "approved" && payment.access_until && Date.parse(payment.access_until) > Date.now();
  // В приложении на iPhone оплаты картой нет (правило App Store 3.1.1) — только Pro за UniCoins.
  if (ios)
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <BackLink href="/pricing" label="К тарифам" />
        <section className="card space-y-3">
          <h1 className="text-3xl font-extrabold">Pro</h1>
          <p className="text-body">Pro на день или неделю можно открыть за UniCoins — монеты дают за задания, моки и шаги плана.</p>
          <Link className="btn-primary inline-flex" href="/coins">В магазин монет</Link>
        </section>
      </div>
    );
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <BackLink href="/pricing" label="К тарифам" />
      <section className="card space-y-4">
        <h1 className="text-3xl font-extrabold">Pro на месяц</h1>
        <p className="text-body">{`${PRO_PRICE_LABEL} — месяц всех функций Pro. Оплата переводом на карту, чек проверяем вручную; после подтверждения Pro включится сам.`}</p>
        {!userId ? <Link className="btn-primary inline-flex" href="/login?next=/pricing/buy">Войти для оплаты</Link> :
          payment?.status === "pending" ? <p role="status">Чек получен и ожидает подтверждения.</p> :
          checkout?.card ? (
            <form className="space-y-4" onSubmit={submit}>
              {active && <p role="status">Pro оплачен до {new Date(payment!.access_until!).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" })}. Можно продлить заранее — месяц добавится к сроку.</p>}
              {payment?.status === "rejected" && <p role="status">Чек отклонён. Если перевод уже сделан, приложи корректный скриншот.</p>}
              <p>Переведи {PRO_PRICE_LABEL} на карту <strong className="block text-xl tabular-nums" translate="no">{checkout.card}</strong></p>
              <label className="block text-sm font-semibold">
                Скриншот чека (PNG, JPEG или WebP, до 3 МБ)
                <input className="mt-2 block w-full" type="file" name="receipt" accept="image/png,image/jpeg,image/webp" required disabled={busy} />
              </label>
              <button className="btn-primary" disabled={busy}>{busy ? "Отправляем…" : "Отправить чек"}</button>
            </form>
          ) : checkout ? <p>Оплата пока недоступна.</p> : !error && <p role="status">Загружаем оплату…</p>}
        {error && <p role="alert" className="text-sm font-semibold text-red">{error}</p>}
      </section>
    </div>
  );
}
