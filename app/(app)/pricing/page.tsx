"use client";

import { track } from "@/lib/analytics";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteFooter } from "@/components/site/SiteChrome";
import PageHeader from "@/components/ui/PageHeader";
import { apiFetch, useAuth, usePlan } from "@/lib/auth";
import { FEATURE_ROWS } from "@/lib/plans";

export default function PricingPage() {
  const { plan, isPro, planExpiresAt, testProAllowed, setPlan } = usePlan();
  const { user, earlyAccessUntil, refreshPlan } = useAuth();
  useEffect(() => { void refreshPlan(); }, [refreshPlan]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Платный ранний доступ показываем, только если оплата настроена (есть карта) или он уже куплен.
  const [payable, setPayable] = useState(false);
  useEffect(() => {
    if (!user) return;
    apiFetch("/api/plan/payments", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setPayable(Boolean(d?.card))).catch(() => {});
  }, [user]);

  async function act(a: "activate-test" | "cancel") {
    setBusy(true);
    setMsg(null);
    const ok = await setPlan(a);
    if (ok && a === "activate-test") track("pro_test_activate");
    setBusy(false);
    setMsg(ok ? (a === "activate-test" ? "Бесплатный Pro включён на 30 дней." : "Тариф снова Free.") : "Не получилось, попробуй ещё раз.");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={<>Free и <span className="serif-accent text-primary">Pro</span></>}
        lead={
          user ? (
            <>Сейчас у тебя: <b>{plan === "pro" ? "Pro" : "Free"}</b>{isPro && planExpiresAt ? ` до ${new Date(planExpiresAt).toLocaleDateString("ru-RU")}` : ""}.</>
          ) : (
            "Главное — бесплатно: сила профиля, подбор программ, план и моки. Pro снимает лимиты и открывает хард-режим и больше проверок ИИ."
          )
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card flex flex-col gap-3">
          <div className="font-extrabold">Free</div>
          <div className="text-[32px] font-extrabold">0 сум</div>
          <p className="text-sm text-body">Чтобы увидеть силу профиля и подходящие программы и начать готовиться.</p>
          {!user && <Link href="/quiz?next=/pricing" className="btn-secondary mt-auto self-start">Оценить профиль</Link>}
        </div>
        <div className="inv-card flex flex-col gap-3 rounded-[24px] p-6">
          <div className="flex items-center justify-between"><span className="font-extrabold">Pro</span><span className="rounded-full bg-orange-strong px-2.5 py-1 text-xs font-extrabold text-white">популярный</span></div>
          <div className="text-[32px] font-extrabold">120 000 сум <span className="text-base font-semibold text-navy-text">/ мес</span></div>
          <p className="text-sm text-navy-text">Сезон — 550 000 сум за 6 месяцев.</p>
          {testProAllowed && (
            <div className="mt-2 rounded-2xl bg-navy-2 p-4">
              <p className="text-sm text-navy-text">
                <b className="text-white">Попробовать бесплатно:</b> {user ? "в честь открытия — Pro на 30 дней, сохранится в аккаунте." : "в честь открытия — Pro на 30 дней после входа."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!user ? (
                  <Link href="/quiz?next=/pricing" className="btn-primary">Войти и получить Pro</Link>
                ) : earlyAccessUntil ? null : isPro ? (
                  <button className="rounded-xl border border-navy-line px-4 py-2.5 text-sm font-bold" disabled={busy} onClick={() => act("cancel")}>Вернуться на Free</button>
                ) : (
                  <button className="btn-primary" disabled={busy} onClick={() => act("activate-test")}>{busy ? "Включаем…" : "Получить бесплатно"}</button>
                )}
              </div>
            </div>
          )}
          {user && (payable || earlyAccessUntil) && (
          <div className="mt-2 rounded-2xl bg-navy-2 p-4">
            <p className="text-sm text-navy-text"><b className="text-white">Ранний доступ</b> — Pro на 2 месяца за 30 000 сум и новые функции раньше всех.</p>
            {earlyAccessUntil ? (
              <p className="mt-3 text-sm font-bold">Ранний доступ до {new Date(earlyAccessUntil).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" })}</p>
            ) : (
              <Link className="btn-primary mt-3 inline-flex" href="/pricing/buy">Купить за 30 000 сум</Link>
            )}
          </div>
          )}
        </div>
      </div>
      {msg && <p className="rounded-2xl bg-green-soft px-5 py-3 text-sm font-semibold text-green">{msg}</p>}

      {/* На телефоне — список: подпись и две плашки; таблица — с sm. */}
      <section className="card p-0 sm:hidden">
        <ul className="divide-y divide-line-3">
          {FEATURE_ROWS.map((r) => (
            <li key={r.label} className="px-5 py-3.5">
              <div className="font-semibold">{r.label}</div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-line-3 px-3 py-2"><span className="block text-xs font-bold text-muted">Free</span>{r.free}</div>
                <div className="rounded-xl bg-primary-soft px-3 py-2 font-semibold text-primary-ink"><span className="block text-xs font-bold">Pro</span>{r.pro}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="card hidden overflow-x-auto p-0 sm:block">
        <table className="w-full text-left text-[15px]">
          <thead className="text-sm text-muted">
            <tr><th className="px-6 py-4 font-semibold">Возможность</th><th className="px-6 py-4 font-semibold">Free</th><th className="px-6 py-4 font-semibold text-primary-ink">Pro</th></tr>
          </thead>
          <tbody>
            {FEATURE_ROWS.map((r) => (
              <tr key={r.label} className="border-t border-line-3">
                <td className="px-6 py-3.5 font-semibold">{r.label}</td>
                <td className="px-6 py-3.5 text-body">{r.free}</td>
                <td className="px-6 py-3.5 font-bold">{r.pro}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-sm text-muted">Для школ — от 30 000 сум за ученика в месяц: кабинет консультанта и классные пробники. <Link href="/demo#partners" className="font-bold text-primary">Написать нам</Link></p>
      {/* Гость пришёл с лендинга или блога: внизу — подвал сайта, чтобы было куда идти дальше. */}
      <div className="guest-only -mx-4 sm:-mx-8"><SiteFooter /></div>
    </div>
  );
}
