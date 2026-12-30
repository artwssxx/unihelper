"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteFooter } from "@/components/site/SiteChrome";
import PageHeader from "@/components/ui/PageHeader";
import { useIosApp } from "@/lib/appOs";
import { apiFetch, useAuth, usePlan } from "@/lib/auth";
import { FEATURE_ROWS, PRO_PRICE_LABEL, TRIAL_DAYS } from "@/lib/plans";

const until = (ms: number) => new Date(ms).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent", day: "numeric", month: "long" });

export default function PricingPage() {
  const ios = useIosApp();
  const { plan, isPro, planExpiresAt } = usePlan();
  const { user, earlyAccessUntil, planSource, refreshPlan } = useAuth();
  useEffect(() => { void refreshPlan(); }, [refreshPlan]);
  // Купить можно, только если оплата настроена (есть карта для перевода).
  const [payable, setPayable] = useState(false);
  useEffect(() => {
    if (!user) return;
    apiFetch("/api/plan/payments", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setPayable(Boolean(d?.card))).catch(() => {});
  }, [user]);

  const paid = Boolean(earlyAccessUntil);
  const trial = isPro && planSource === "trial";
  const status = !user ? null
    : paid ? `Pro оплачен до ${until(earlyAccessUntil!)}.`
    : trial && planExpiresAt ? (ios ? `Пробный Pro до ${until(planExpiresAt)}.` : `Пробный Pro до ${until(planExpiresAt)}. Дальше — ${PRO_PRICE_LABEL} в месяц.`)
    : isPro && planExpiresAt ? `Pro до ${until(planExpiresAt)}.`
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={<>Free и <span className="serif-accent text-primary">Pro</span></>}
        lead={
          user ? (
            <>Сейчас у тебя: <b>{plan === "pro" ? (trial ? "Pro, пробный" : "Pro") : "Free"}</b>{isPro && planExpiresAt ? ` до ${until(planExpiresAt)}` : ""}.</>
          ) : (
            ios
              ? `Главное — бесплатно: сила профиля, подбор программ, план и моки. Pro снимает лимиты, открывает хард-режим и больше проверок ИИ. Первые ${TRIAL_DAYS} дня после регистрации Pro бесплатно.`
              : `Главное — бесплатно: сила профиля, подбор программ, план и моки. Pro — ${PRO_PRICE_LABEL} в месяц: снимает лимиты, открывает хард-режим и больше проверок ИИ. Первые ${TRIAL_DAYS} дня после регистрации Pro бесплатно.`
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
          <div className="pay-only text-[32px] font-extrabold">{PRO_PRICE_LABEL} <span className="text-base font-semibold text-navy-text">/ мес</span></div>
          <p className="text-sm text-navy-text">{`Новым пользователям — первые ${TRIAL_DAYS} дня Pro бесплатно, сразу после регистрации.`}</p>
          <div className="mt-2 rounded-2xl bg-navy-2 p-4">
            {!user ? (
              <>
                <p className="text-sm text-navy-text"><b className="text-white">{`${TRIAL_DAYS} дня Pro бесплатно`}</b> — зарегистрируйся, и пробный Pro включится сам.</p>
                <Link href="/quiz?next=/pricing" className="btn-primary mt-3 inline-flex">Зарегистрироваться</Link>
              </>
            ) : (
              <>
                {status && <p className="text-sm font-bold text-white">{status}</p>}
                {ios ? (
                  <Link className="btn-primary mt-3 inline-flex" href="/coins">Открыть Pro за UniCoins</Link>
                ) : payable ? (
                  <Link className="btn-primary mt-3 inline-flex" href="/pricing/buy">{paid ? "Продлить на месяц" : `Купить Pro за ${PRO_PRICE_LABEL}`}</Link>
                ) : (
                  <p className="mt-2 text-sm text-navy-text">Оплата скоро откроется.</p>
                )}
                {paid && !ios && <p className="mt-2 text-xs text-navy-text">Оплатить можно заранее — месяц добавится к сроку.</p>}
              </>
            )}
          </div>
          <p className="text-xs text-navy-text">Pro на день или неделю можно открыть и за UniCoins — <Link href="/coins" className="font-bold text-white underline">в магазине монет</Link>.</p>
        </div>
      </div>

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
      <p className="pay-only text-sm text-muted">Для школ — от 30 000 сум за ученика в месяц: кабинет консультанта и классные пробники. <Link href="/demo#partners" className="font-bold text-primary">Написать нам</Link></p>
      {/* Гость пришёл с лендинга или блога: внизу — подвал сайта, чтобы было куда идти дальше. */}
      <div className="guest-only -mx-4 sm:-mx-8"><SiteFooter /></div>
    </div>
  );
}
