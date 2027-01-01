import type { Metadata } from "next";
import Link from "next/link";
import MunAccount from "@/components/muns/MunAccount";
import MunAgenda from "@/components/muns/MunAgenda";
import MunLogoWall from "@/components/muns/MunLogoWall";
import MunMark from "@/components/muns/MunMark";
import { munDates, munPath, pastMuns, regState, upcomingMuns, type MunItem } from "@/lib/muns";
import { getContent } from "@/lib/server/contentStore";

export const revalidate = 60;
export const metadata: Metadata = { title: { absolute: "uniMUNs — все Model UN Узбекистана" } };

const serif = "font-[family-name:var(--font-mag)]";

const SERVICES: [string, string, string, string][] = [
  ["I", "Пульт чеира", "Перекличка и кворум, список выступающих с таймером, моушены и голосование, экран для проектора и статистика для наград. Без регистрации.", "/muns/chair"],
  ["II", "Гайд делегата", "Как идёт заседание, какие бывают моушены и пойнты, как за вечер написать position paper. Оформлен как настоящий проект резолюции.", "/muns/guide"],
  ["III", "Добавить свой MUN", "Организуешь MUN — добавь его: страница с комитетами и чеирами, напоминания делегатам, заявки через UniHelper.", "/muns/add"],
];

export default async function MunsHome() {
  const all = (await getContent("muns")) as MunItem[];
  const upcoming = upcomingMuns(all);
  const past = pastMuns(all).slice(0, 20);
  // Ближайший дедлайн — полезный факт вместо «статистики» на первом экране.
  const next = upcoming
    .map((m) => ({ m, r: regState(m) }))
    .filter((x) => x.r.kind === "open" && x.r.daysLeft !== null)
    .sort((a, b) => (a.r.kind === "open" && b.r.kind === "open" ? (a.r.daysLeft ?? 0) - (b.r.daysLeft ?? 0) : 0))[0];
  const nextStart = upcoming.find((m) => m.startDate);
  return (
    <div>
      <section className="border-b" style={{ borderColor: "var(--mun-line)" }}>
        <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-10 pt-8 md:grid-cols-[1fr_300px] md:items-center md:pb-14 md:pt-14">
          <div>
            <MunMark size={76} className="mb-5 md:hidden" />
            <p className="mun-code" style={{ color: "var(--mun-gold)" }}>Повестка дня · сезон 2026–27</p>
            <h1 className={`${serif} mt-3 text-[40px] font-semibold leading-[1.04] tracking-tight sm:text-6xl md:text-[72px]`} style={{ color: "var(--mun-ink)" }}>
              Все Model UN Узбекистана — на одной повестке
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed" style={{ color: "var(--mun-muted)" }}>
              Даты, взносы и площадки, комитеты с повестками и чеирами. Заявка через аккаунт UniHelper и напоминания о дедлайнах в Telegram.
            </p>
            {(next || nextStart) && (
              <dl className="mt-7 grid max-w-xl gap-px border sm:grid-cols-2" style={{ borderColor: "var(--mun-line)", background: "var(--mun-line)" }}>
                {nextStart && (
                  <Link href={munPath(nextStart.id)} className="block p-4" style={{ background: "var(--mun-surface)" }}>
                    <dt className="mun-code" style={{ color: "var(--mun-faint)" }}>Ближайший MUN</dt>
                    <dd className={`${serif} mt-1 text-lg font-semibold`} translate="no">{nextStart.name}</dd>
                    <dd className="text-sm" style={{ color: "var(--mun-muted)" }}>{munDates(nextStart)}</dd>
                  </Link>
                )}
                {next && next.r.kind === "open" && (
                  <Link href={munPath(next.m.id)} className="block p-4" style={{ background: "var(--mun-surface)" }}>
                    <dt className="mun-code" style={{ color: "var(--mun-red)" }}>Ближайший дедлайн</dt>
                    <dd className={`${serif} mt-1 text-lg font-semibold`} translate="no">{next.m.name}</dd>
                    <dd className="text-sm" style={{ color: "var(--mun-muted)" }}>{next.r.daysLeft === 0 ? "сегодня последний день" : `через ${next.r.daysLeft} дн.`}</dd>
                  </Link>
                )}
              </dl>
            )}
          </div>
          <MunMark size={300} className="hidden md:block" label="Эмблема uniMUNs" />
        </div>
      </section>

      <MunLogoWall muns={upcoming} />

      <div className="mx-auto max-w-6xl px-4">
        <div className="py-6"><MunAccount /></div>

        <section id="muns" className="scroll-mt-28">
          <div className="flex items-end justify-between gap-3 pb-4">
            <h2 className={`${serif} text-3xl font-semibold sm:text-4xl`}>Ближайшие MUNы</h2>
            <span className="mun-code pb-1.5" style={{ color: "var(--mun-faint)" }}>{upcoming.length}</span>
          </div>
          {upcoming.length ? (
            <MunAgenda muns={upcoming} />
          ) : (
            <div className="border p-8" style={{ borderColor: "var(--mun-line)" }}>
              <p className={`${serif} text-2xl font-semibold`}>Повестка пока пуста</p>
              <p className="mt-2 max-w-md text-sm" style={{ color: "var(--mun-muted)" }}>Мы собираем Model UN со всего Узбекистана. Организуешь MUN — добавь его первым.</p>
              <Link href="/muns/add" className="mun-btn mun-btn-pri mt-5">Добавить свой MUN</Link>
            </div>
          )}
        </section>

        <section className="mt-16 border-t-4 border-double pt-8" style={{ borderColor: "var(--mun-line)" }}>
          <p className="mun-code" style={{ color: "var(--mun-faint)" }}>Секретариат uniMUNs</p>
          <ol className="mt-4 divide-y border-y" style={{ borderColor: "var(--mun-line)" }}>
            {SERVICES.map(([n, t, d, href]) => (
              <li key={href} style={{ borderColor: "var(--mun-line-2)" }}>
                <Link href={href} className="group grid grid-cols-[44px_1fr] gap-x-4 py-5 sm:grid-cols-[64px_280px_1fr] sm:items-baseline">
                  <span className={`${serif} text-2xl font-semibold`} style={{ color: "var(--mun-gold)" }}>{n}</span>
                  <span className={`${serif} text-2xl font-semibold underline-offset-4 group-hover:underline`}>{t}</span>
                  <span className="col-start-2 mt-1 text-[15px] sm:col-start-3 sm:mt-0" style={{ color: "var(--mun-muted)" }}>{d}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        {past.length > 0 && (
          <details className="mt-12 border-b pb-2" style={{ borderColor: "var(--mun-line)" }}>
            <summary className={`${serif} cursor-pointer py-2 text-xl font-semibold`}>Прошедшие MUNы · {past.length}</summary>
            <MunAgenda muns={past} filters={false} />
          </details>
        )}
      </div>
    </div>
  );
}
