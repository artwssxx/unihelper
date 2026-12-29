"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "@/components/icons";
import {
  PERIODS, bucketLabel, delta, deltaText, deltaTone, derived, fmtDuration, fmtInt, fmtPct,
  type AnalyticsView, type Delta, type FunnelStep, type Period, type RetentionRow, type SeriesMetric,
} from "@/lib/analyticsReport";
import { BarList, Columns, Hint, LineKey, SegmentBar, TrendChart, type Slot } from "./Charts";

// Метрика: посетители, сеансы, время, функции, источники, устройства, воронка, удержание и ошибки приложения.
// Один переключатель периода сверху управляет всеми блоками; при обновлении прежние данные видны полупрозрачными.

const COMPARE: Record<Period, string> = { today: "ко вчера за те же часы", "7d": "к прошлым 7 дням", "30d": "к прошлым 30 дням", "90d": "к прошлым 90 дням" };
const METRICS: { id: SeriesMetric; label: string }[] = [
  { id: "visitors", label: "Посетители" },
  { id: "sessions", label: "Сеансы" },
  { id: "pageviews", label: "Просмотры" },
  { id: "new_users", label: "Новые аккаунты" },
];
// Цвет закреплён за значением: телефон всегда синий, приложение — оранжевое и т. д.
const DEVICE_SLOTS: Record<string, Slot> = { mobile: 1, desktop: 2, tablet: 3 };
const PLATFORM_SLOTS: Record<string, Slot> = { web: 1, app: 2, tg: 3 };
const LANG_SLOTS: Record<string, Slot> = { ru: 1, uz: 2, en: 3 };
const THEME_SLOTS: Record<string, Slot> = { light: 2, dark: 1, "": 0 };
const PRO_LABELS: Record<string, string> = { paid: "оплачено", trial: "пробный", coins: "за UniCoins", admin: "от команды", test: "тестовый" };

const dateRu = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" });
const timeRu = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" });

export default function AnalyticsDashboard() {
  const [period, setPeriod] = useState<Period>("7d");
  const [data, setData] = useState<AnalyticsView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (p: Period, fresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/admin/analytics?period=${p}${fresh ? "&fresh=1" : ""}`, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status === 503 ? "База данных не подключена — Метрике неоткуда брать данные." : "Не удалось загрузить Метрику. Попробуйте обновить.");
      setData(await r.json());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(period);
  }, [period, load]);

  return (
    <div className="space-y-6">
      <div>
        <div className="eyebrow">АДМИНКА</div>
        <h1 className="mt-2 text-[34px] font-extrabold tracking-tight">Метрика</h1>
        <p className="mt-1 text-sm text-body">
          {data?.since ? <>Данные собираются с {dateRu(data.since)}</> : data ? <>Сбор данных только начался</> : <>Загрузка…</>}
          {data && <> · обновлено в {timeRu(data.generatedAt)} · время ташкентское</>}
        </p>
      </div>

      {/* Один ряд управления над всеми блоками. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-[14px] border border-line bg-surface-solid p-1" role="radiogroup" aria-label="Период">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`min-h-9 rounded-[10px] px-3 text-sm font-bold sm:px-4 ${period === p.id ? "bg-primary text-white" : "text-ink-2 hover:bg-primary-soft"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn-secondary min-h-9 px-3 py-2 text-sm" onClick={() => load(period, true)} disabled={loading}>
          {loading ? "Обновляем…" : "Обновить"}
        </button>
        <span className="text-xs text-muted">Изменения — {COMPARE[period]}</span>
      </div>

      {error && <p role="alert" className="rounded-2xl bg-red-soft px-5 py-3 text-sm font-semibold text-red">{error}</p>}
      {!data && !error && <SkeletonGrid />}
      {data && (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {!data.since && (
            <div className="card border-dashed text-sm text-body">
              Посещений ещё нет: сайт начнёт присылать их сразу после выкладки. Показатели аккаунтов ниже — из базы и видны уже сейчас.
            </div>
          )}
          <Kpis data={data} />
          <TrendCard data={data} />
          <div className="grid gap-6 lg:grid-cols-2">
            <FeaturesCard data={data} />
            <PagesCard data={data} />
            <SourcesCard data={data} />
            <DevicesCard data={data} />
          </div>
          <FunnelCard steps={data.funnel} />
          <div className="grid gap-6 lg:grid-cols-2">
            <RetentionCard rows={data.retention} />
            <ErrorsCard data={data} />
          </div>
          <EventsCard data={data} />
          <p className="text-xs text-muted">
            Аналитика обезличена: без имён, контактов, текстов, IP и ID аккаунтов. Без согласия посетителя — только посещения и время на страницах;
            события продукта и ID посетителя — после согласия. Записи хранятся 400 дней.
          </p>
        </div>
      )}
    </div>
  );
}

// ——— Показатели ———

function Kpis({ data }: { data: AnalyticsView }) {
  const k = data.kpis, p = data.prevKpis;
  const d = derived(k), dp = derived(p);
  const hasWeb = Boolean(data.since);
  const proTotal = Object.values(data.proNow).reduce((s, n) => s + n, 0);
  const proSub = Object.entries(data.proNow).filter(([, n]) => n > 0).map(([src, n]) => `${PRO_LABELS[src] ?? src} ${n}`).join(" · ");
  return (
    <>
      <section aria-labelledby="kpi-web" className="space-y-3">
        <h2 id="kpi-web" className="lbl">САЙТ И ПРИЛОЖЕНИЕ</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi
            label="Посетители"
            hint={`Уникальные — по случайному ID у тех, кто разрешил аналитику (${fmtInt(k.known_visitors)} за период). Без согласия каждый сеанс считается отдельным посетителем, поэтому число может быть завышено.`}
            value={hasWeb ? fmtInt(k.visitors) : "—"}
            d={delta(k.visitors, p.visitors)}
          />
          <Kpi label="Сеансы" hint="Сеанс — посещение в одной вкладке или в приложении; заканчивается после 30 минут без действий." value={hasWeb ? fmtInt(k.sessions) : "—"} d={delta(k.sessions, p.sessions)} />
          <Kpi label="Просмотры страниц" value={hasWeb ? fmtInt(k.pageviews) : "—"} d={delta(k.pageviews, p.pageviews)} />
          <Kpi label="Время на сайте" hint="Среднее на сеанс: сколько страница была на экране (вкладка видна)." value={hasWeb && k.sessions ? fmtDuration(d.avgSessionMs) : "—"} d={delta(d.avgSessionMs, dp.avgSessionMs)} />
          <Kpi label="Страниц за сеанс" value={hasWeb && k.sessions ? d.pagesPerSession.toLocaleString("ru-RU", { maximumFractionDigits: 1 }) : "—"} d={delta(d.pagesPerSession, dp.pagesPerSession)} />
          <Kpi label="Отказы" hint="Доля сеансов с одной страницей, без действий и короче 10 секунд. Чем меньше, тем лучше." value={hasWeb && k.sessions ? fmtPct(d.bounceRate, 0) : "—"} d={delta(d.bounceRate, dp.bounceRate, true)} lowerIsBetter />
        </div>
      </section>
      <section aria-labelledby="kpi-acc" className="space-y-3">
        <h2 id="kpi-acc" className="lbl">АККАУНТЫ И ДЕЙСТВИЯ</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Новые аккаунты" value={fmtInt(k.new_users)} d={delta(k.new_users, p.new_users)} />
          <Kpi label="Активные аккаунты" hint="Аккаунты с любым действием за период: ежедневный вход с UniCoins, задания, моки, уроки, сохранение данных." value={fmtInt(k.active_accounts)} d={delta(k.active_accounts, p.active_accounts)} />
          <Kpi
            label="Заполнили анкету"
            hint="Сколько из аккаунтов, созданных за период, уже заполнили анкету."
            value={fmtInt(k.questionnaires)}
            d={delta(k.questionnaires, p.questionnaires)}
            sub={k.new_users ? `${fmtPct(d.questionnaireRate, 0)} новых` : undefined}
          />
          <Kpi
            label="Pro сейчас"
            hint="Действующий Pro на сегодня — не зависит от периода. Ниже — пробные и подтверждённые оплаты за период."
            value={fmtInt(proTotal)}
            sub={<>{proSub || "нет"}{(k.trials > 0 || k.payments_approved > 0) && <><br />за период: пробных {k.trials}, оплат {k.payments_approved}</>}</>}
          />
          <Kpi label="Записи на ивенты" hint="Записи с билетом и заявки на ивенты по анкете." value={fmtInt(k.tickets + k.applications)} d={delta(k.tickets + k.applications, p.tickets + p.applications)} sub={`билетов ${k.tickets} · заявок ${k.applications}`} />
          <Kpi label="Попытки моков" hint="Начатые моки SAT и IELTS (по записям попыток на сервере)." value={fmtInt(k.mock_attempts)} d={delta(k.mock_attempts, p.mock_attempts)} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi
            label="Доля приложения"
            hint="Доля сеансов из приложения для телефона и мини-приложения Telegram среди всех сеансов."
            value={hasWeb && k.sessions ? fmtPct(d.nonWebShare, 0) : "—"}
            d={delta(d.nonWebShare, dp.nonWebShare, true)}
            sub={hasWeb && k.sessions ? `приложение ${fmtPct(d.appShare, 0)} · Telegram ${fmtPct(d.tgShare, 0)}` : undefined}
          />
          <Kpi label="Действия в продукте" hint="События продукта (моки, вопросы Юни, эссе…) — только от посетителей, разрешивших аналитику." value={hasWeb ? fmtInt(k.events) : "—"} d={delta(k.events, p.events)} />
          <Kpi label="Ошибки приложения" hint="Сбои приложения для телефона за период." value={fmtInt(k.app_errors)} d={delta(k.app_errors, p.app_errors)} lowerIsBetter />
        </div>
      </section>
    </>
  );
}

function Kpi({ label, hint, value, d, sub, lowerIsBetter }: { label: string; hint?: string; value: string; d?: Delta; sub?: React.ReactNode; lowerIsBetter?: boolean }) {
  const tone = d ? deltaTone(d, lowerIsBetter) : "flat";
  const cls = tone === "up" ? "bg-green-soft text-green" : tone === "down" ? "bg-red-soft text-red" : "bg-primary-soft text-muted";
  return (
    <div className="card flex min-h-[132px] flex-col p-4 sm:p-5">
      <div className="flex items-center text-[13px] font-bold text-muted">
        <span>{label}</span>
        {hint && <Hint text={hint} label={`Что значит «${label}»`} />}
      </div>
      <div className="mt-2 text-[26px] font-extrabold leading-none tracking-tight text-ink sm:text-[30px]">{value}</div>
      <div className="mt-auto pt-3">
        {d && (
          <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${cls}`}>
            {d.kind === "pct" || d.kind === "pp" ? (d.value > 0 ? <ChevronUp size={14} /> : d.value < 0 ? <ChevronDown size={14} /> : null) : null}
            {deltaText(d)}
          </span>
        )}
        {sub && <div className="mt-1.5 text-xs leading-snug text-muted">{sub}</div>}
      </div>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => <div key={i} className="card min-h-[132px] animate-pulse" />)}
    </div>
  );
}

// ——— Динамика ———

function TrendCard({ data }: { data: AnalyticsView }) {
  const [metric, setMetric] = useState<SeriesMetric>("visitors");
  const name = METRICS.find((m) => m.id === metric)?.label ?? "";
  const points = useMemo(
    () => data.series.map((s) => ({ label: bucketLabel(s.key, data.bucket), prevLabel: bucketLabel(s.prevKey, data.bucket), value: s[metric], prev: s.prev[metric] })),
    [data, metric],
  );
  const total = points.reduce((s, p) => s + p.value, 0);
  const prevTotal = points.reduce((s, p) => s + p.prev, 0);
  return (
    <section className="card" aria-labelledby="trend-h">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="trend-h" className="text-xl font-extrabold">Динамика {data.bucket === "hour" ? "по часам" : "по дням"}</h2>
          <p className="mt-0.5 text-sm text-muted">
            {name}: <b className="text-ink">{fmtInt(total)}</b> за период, в прошлом — {fmtInt(prevTotal)}
            {metric === "visitors" && data.bucket === "day" && " (по дням: посетитель, пришедший в два дня, считается в каждом)"}
          </p>
        </div>
        <div className="tabs-row" role="tablist" aria-label="Показатель на графике">
          {METRICS.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={metric === m.id} className="chip min-h-9 px-3 py-1.5 text-sm" data-on={metric === m.id} onClick={() => setMetric(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-4">
        <LineKey color="var(--viz-1)" label="Этот период" />
        <LineKey color="var(--viz-prev)" label="Прошлый период" thin />
      </div>
      <div className="mt-2">
        <TrendChart points={points} name={name} format={fmtInt} />
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-bold text-primary">Показать таблицей</summary>
        <div className="mt-2 max-h-[320px] overflow-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface-solid text-xs text-muted">
              <tr><th className="px-3 py-2">{data.bucket === "hour" ? "Час" : "День"}</th><th className="px-3 py-2 text-right">{name}</th><th className="px-3 py-2 text-right">Прошлый период</th></tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-3 py-1.5">{p.label}</td>
                  <td className="px-3 py-1.5 text-right font-bold">{fmtInt(p.value)}</td>
                  <td className="px-3 py-1.5 text-right text-muted">{fmtInt(p.prev)} <span className="text-xs">({p.prevLabel})</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

// ——— Функции, страницы, источники, устройства ———

function Card({ title, hint, children, aside }: { title: string; hint?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="card min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center text-xl font-extrabold">{title}{hint && <Hint text={hint} label={`О блоке «${title}»`} />}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function FeaturesCard({ data }: { data: AnalyticsView }) {
  const rows = data.features.slice(0, 12).map((f) => ({
    key: f.key,
    label: f.label,
    value: f.sessions,
    valueText: `${fmtInt(f.sessions)} сеанс.`,
    sub: [`просмотров ${fmtInt(f.views)}`, f.avgMs ? `в среднем ${fmtDuration(f.avgMs)}` : "", f.actions ? `действий ${fmtInt(f.actions)}` : ""].filter(Boolean).join(" · "),
  }));
  return (
    <Card title="Популярные функции" hint="Сколько сеансов открывали раздел, сколько было просмотров, среднее время на просмотр и действия внутри (события — только с согласия).">
      <BarList rows={rows} empty="Пока никто не открывал разделы кабинета за этот период" />
    </Card>
  );
}

function PagesCard({ data }: { data: AnalyticsView }) {
  const rows = data.pages.slice(0, 12).map((p) => ({
    key: p.path,
    label: p.label,
    title: p.path,
    value: p.views,
    valueText: fmtInt(p.views),
    sub: <><span translate="no">{p.path}</span> · сеансов {fmtInt(p.sessions)}{p.avgMs ? ` · ${fmtDuration(p.avgMs)} на странице` : ""}</>,
  }));
  return (
    <Card title="Популярные страницы" hint="Просмотры страниц. Адреса — шаблоны: личные части (имя в портфолио, коды, ID) заменены на [slug], [code], [id].">
      <BarList rows={rows} />
    </Card>
  );
}

function SourcesCard({ data }: { data: AnalyticsView }) {
  const [tab, setTab] = useState<"sites" | "utm">("sites");
  const rows = (tab === "sites" ? data.sources : data.utm).slice(0, 10).map((s) => ({ key: s.key, label: s.label, value: s.n, valueText: `${fmtInt(s.n)} сеанс.` }));
  return (
    <Card
      title="Источники"
      hint="Откуда пришли сеансы: сайт, с которого перешли (только домен), и utm-метки из ссылки. Без источника — прямые заходы, закладки и приложения."
      aside={
        <div className="flex gap-1" role="tablist" aria-label="Вид источников">
          <button type="button" role="tab" aria-selected={tab === "sites"} data-on={tab === "sites"} className="chip min-h-9 px-3 py-1.5 text-sm" onClick={() => setTab("sites")}>Сайты</button>
          <button type="button" role="tab" aria-selected={tab === "utm"} data-on={tab === "utm"} className="chip min-h-9 px-3 py-1.5 text-sm" onClick={() => setTab("utm")}>UTM-метки</button>
        </div>
      }
    >
      <BarList rows={rows} labelNoTranslate={tab === "utm"} empty={tab === "utm" ? "Переходов по ссылкам с utm-метками пока нет" : "Пока нет данных"} />
      {tab === "utm" && rows.length > 0 && <p className="mt-3 text-xs text-muted">Формат: источник / канал / кампания.</p>}
    </Card>
  );
}

function DevicesCard({ data }: { data: AnalyticsView }) {
  return (
    <Card title="Устройства и платформы" hint="Доли сеансов. Платформа «Приложение» — приложение для телефона (и разделы сайта внутри него), Telegram Mini App — сайт внутри бота.">
      <div className="space-y-5">
        <Block title="Устройство"><SegmentBar title="Устройства" parts={data.devices} slots={DEVICE_SLOTS} /></Block>
        <Block title="Платформа"><SegmentBar title="Платформы" parts={data.platforms} slots={PLATFORM_SLOTS} /></Block>
        <Block title="Язык сайта"><SegmentBar title="Языки" parts={data.langs} slots={LANG_SLOTS} /></Block>
        <Block title="Тема"><SegmentBar title="Темы" parts={data.themes} slots={THEME_SLOTS} /></Block>
      </div>
    </Card>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-sm font-bold text-muted">{title}</div>
      {children}
    </div>
  );
}

// ——— Воронка ———

function FunnelCard({ steps }: { steps: FunnelStep[] }) {
  const groups = [
    { title: "Сеансы на сайте", items: steps.slice(0, 2) },
    { title: "Аккаунты, созданные за период", items: steps.slice(2) },
  ];
  return (
    <Card
      title="Воронка"
      hint="Первые два шага — сеансы (лендинг, затем анкета в том же сеансе), следующие — аккаунты, созданные за период. Единицы разные, поэтому переход от анкеты к регистрации — ориентир."
    >
      <div className="grid gap-6 md:grid-cols-2">
        {groups.map((g) => {
          const max = Math.max(1, ...g.items.map((s) => s.n));
          return (
            <div key={g.title}>
              <div className="lbl mb-3">{g.title.toUpperCase()}</div>
              <ol className="space-y-4">
                {g.items.map((s) => (
                  <li key={s.key}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-bold text-ink">{s.label}</span>
                      <span className="text-lg font-extrabold tabular-nums">{fmtInt(s.n)}</span>
                    </div>
                    <div className="mt-1.5 h-3 w-full rounded-[4px] bg-primary-soft">
                      <div className="h-3 rounded-[4px]" style={{ width: `${s.n ? Math.max(1.5, (s.n / max) * 100) : 0}%`, background: "var(--viz-1)" }} />
                    </div>
                    <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-xs text-muted">
                      <span>{s.hint}</span>
                      {s.ofPrev != null && <span className="font-bold text-ink-2">{s.key === "signup" ? "≈ " : ""}{fmtPct(s.ofPrev, 0)} от прошлого шага</span>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ——— Удержание ———

function RetentionCard({ rows }: { rows: RetentionRow[] }) {
  const weeks = rows[0]?.cells.length ?? 8;
  return (
    <Card title="Удержание по неделе регистрации" hint="Доля аккаунтов, вернувшихся на N-й неделе после регистрации (0 — та же неделя). Возврат — любое действие: ежедневный вход с UniCoins, задания, моки, запись на ивент, сохранение данных. Последние 8 недель, не зависит от периода.">
      {!rows.length ? (
        <p className="py-6 text-center text-sm text-muted">За последние 8 недель регистраций нет</p>
      ) : (
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="w-full min-w-[460px] border-separate border-spacing-[2px] text-center text-xs tabular-nums">
            <thead className="text-muted">
              <tr>
                <th className="px-1 py-1 text-left font-bold">Неделя</th>
                <th className="px-1 py-1 font-bold">Акк.</th>
                {Array.from({ length: weeks }, (_, i) => <th key={i} className="px-1 py-1 font-bold">{i === 0 ? "нед. 0" : i}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.week}>
                  <td className="whitespace-nowrap px-1 py-1 text-left font-semibold text-ink">{bucketLabel(`${r.week}T00`, "day")}</td>
                  <td className="px-1 py-1 font-semibold text-body">{r.size}</td>
                  {r.cells.map((c, i) => (
                    <td
                      key={i}
                      className="h-8 min-w-[36px] rounded-[4px] px-1 font-bold text-ink"
                      style={c == null ? undefined : { background: `color-mix(in srgb, var(--viz-1) ${Math.round(6 + c * 54)}%, transparent)` }}
                      title={c == null ? "ещё не наступила" : `${fmtPct(c, 0)} (неделя ${i})`}
                    >
                      {c == null ? "" : fmtPct(c, 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

// ——— Ошибки приложения и события ———

function ErrorsCard({ data }: { data: AnalyticsView }) {
  const points = data.series.map((s) => ({ label: bucketLabel(s.key, data.bucket), value: s.errors }));
  const total = points.reduce((s, p) => s + p.value, 0);
  return (
    <Card title="Ошибки приложения" hint="Сбои приложения для телефона (без пользователя и устройства). Частые сообщения — ниже.">
      {!total ? (
        <p className="py-6 text-center text-sm text-muted">За этот период ошибок нет</p>
      ) : (
        <>
          <Columns points={points} name="Ошибки" />
          <ul className="mt-4 space-y-2">
            {data.errorsTop.map((e, i) => (
              <li key={i} className="rounded-xl border border-line p-3">
                <div className="flex items-start justify-between gap-3">
                  <code translate="no" className="min-w-0 break-words text-xs text-ink">{e.message}</code>
                  <b className="flex-none tabular-nums">{e.n}</b>
                </div>
                <div className="mt-1 text-xs text-muted">
                  {e.fatal ? `критических ${e.fatal} · ` : ""}версия <span translate="no">{e.version || "—"}</span> · последняя {dateRu(e.last)}, {timeRu(e.last)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function EventsCard({ data }: { data: AnalyticsView }) {
  const rows = data.events.slice(0, 16).map((e) => ({
    key: e.name,
    label: e.label,
    value: e.n,
    valueText: fmtInt(e.n),
    sub: <><span translate="no">{e.name}</span> · сеансов {fmtInt(e.sessions)}</>,
  }));
  return (
    <Card title="События продукта" hint="Действия внутри сайта и приложения. Отправляются только у посетителей, разрешивших аналитику, поэтому числа — нижняя граница.">
      <BarList rows={rows} empty="Пока нет событий: их присылают только посетители, разрешившие аналитику" />
    </Card>
  );
}
