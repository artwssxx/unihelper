"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import * as I from "@/components/icons";
import MunLogo from "@/components/muns/MunLogo";
import { coverSrc } from "@/lib/coverLayout";
import { useLang } from "@/lib/i18n/lang";
import { EMPTY_FILTER, filterMuns, FORMAT_LABEL, munPath, munPrice, munsByMonth, priceLabel, regState, shortDate, type MunFilter, type MunItem, type MunLang } from "@/lib/muns";

// «Повестка дня»: MUNы строками по месяцам (не карточками), слева — дата крупно, справа — штамп регистрации.
// Поиск и фильтры: открытая регистрация, бесплатные / платные, взнос до…, город, формат.

const LOCALE: Record<MunLang, string> = { ru: "ru-RU", uz: "uz-Latn-UZ", en: "en-GB" };
const day = (iso: string) => Number(iso.slice(8, 10));

function DateCol({ m, lang }: { m: MunItem; lang: MunLang }) {
  if (!m.startDate) return <div className="mun-code pt-1.5" style={{ color: "var(--mun-faint)" }}>—</div>;
  const a = m.startDate, b = m.endDate && m.endDate > a ? m.endDate : null;
  const sameMonth = b && b.slice(0, 7) === a.slice(0, 7);
  const big = b ? (sameMonth ? `${day(a)}–${day(b)}` : `${day(a)}–`) : String(day(a));
  const wd = new Intl.DateTimeFormat(LOCALE[lang], { weekday: "short", timeZone: "UTC" }).format(new Date(`${a}T00:00:00Z`));
  const tail = b && !sameMonth ? shortDate(b, lang) : wd;
  return (
    <div className="leading-none">
      <div className="font-[family-name:var(--font-mag)] text-[26px] font-extrabold tabular-nums sm:text-[38px]" style={{ color: "var(--mun-ink)" }}>{big}</div>
      <div className="mun-code mt-1.5" style={{ color: "var(--mun-faint)" }}>{tail}</div>
    </div>
  );
}

export function RegStamp({ m, lang }: { m: MunItem; lang: MunLang }) {
  const r = regState(m);
  if (r.kind === "open" && r.daysLeft !== null) {
    const soon = r.daysLeft <= 3;
    return (
      <span className="mun-stamp" style={{ color: soon ? "var(--mun-red)" : "var(--mun-gold)" }}>
        {r.daysLeft === 0 ? "Последний день регистрации" : soon ? `Дедлайн через ${r.daysLeft} дн.` : <>Регистрация до <span translate="no">{shortDate(m.regDeadline, lang)}</span></>}
      </span>
    );
  }
  if (r.kind === "open") return <span className="mun-stamp" style={{ color: "var(--mun-gold)" }}>Регистрация открыта</span>;
  if (r.kind === "closed") return <span className="mun-stamp" style={{ color: "var(--mun-faint)" }}>Регистрация закрыта</span>;
  if (r.kind === "past") return <span className="mun-stamp" style={{ color: "var(--mun-faint)" }}>Состоялся</span>;
  return null;
}

function Thumb({ m, className }: { m: MunItem; className: string }) {
  if (!m.cover) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={coverSrc(m.cover, process.env.NEXT_PUBLIC_SUPABASE_URL, 640) ?? m.cover} alt="" loading="lazy" className={`aspect-video border object-cover ${className}`} style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg-2)" }} />
  );
}

function Row({ m, lang }: { m: MunItem; lang: MunLang }) {
  const where = [m.city, m.venue].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={munPath(m.id)} className={`group grid items-start gap-x-3 gap-y-2 py-5 sm:items-center sm:gap-x-5 ${m.cover ? "grid-cols-[52px_48px_1fr] sm:grid-cols-[92px_64px_1fr_176px_auto]" : "grid-cols-[52px_48px_1fr] sm:grid-cols-[92px_64px_1fr_auto]"}`}>
        <DateCol m={m} lang={lang} />
        <span className="sm:hidden"><MunLogo m={m} size={48} /></span>
        <span className="hidden transition-transform duration-300 group-hover:scale-105 sm:block"><MunLogo m={m} size={64} /></span>
        <div className="min-w-0">
          <h3 className="font-[family-name:var(--font-mag)] text-xl font-semibold leading-snug underline-offset-4 group-hover:underline sm:text-2xl" style={{ color: "var(--mun-ink)" }} translate="no">
            {m.name}
          </h3>
          <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>
            <span>{where || FORMAT_LABEL[m.format]}</span>
            {where && m.format !== "offline" ? ` · ${FORMAT_LABEL[m.format]}` : ""}
          </p>
          <p className="mun-code mt-1.5 flex flex-wrap gap-x-3 gap-y-1" style={{ color: "var(--mun-muted)" }}>
            <span style={{ color: munPrice(m).kind === "free" ? "var(--mun-green)" : "var(--mun-ink)" }}>{priceLabel(m, lang)}</span>
            {m.committees.length > 0 && <span>Комитетов: {m.committees.length}</span>}
          </p>
          <div className="mt-2.5 sm:hidden"><RegStamp m={m} lang={lang} /></div>
        </div>
        {m.cover && <Thumb m={m} className="col-span-3 w-full sm:col-span-1 sm:self-center" />}
        <div className="hidden justify-self-end sm:block"><RegStamp m={m} lang={lang} /></div>
      </Link>
    </li>
  );
}

const toggle = "inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border px-3 text-sm font-semibold transition-colors";
const on = { background: "var(--mun-ink)", color: "var(--mun-bg)", borderColor: "var(--mun-ink)" };
const off = { borderColor: "var(--mun-line)", color: "var(--mun-ink)" };
const PRICES: [string, number | null][] = [["Взнос: любой", null], ["до 100 000 сум", 100_000], ["до 200 000 сум", 200_000], ["до 300 000 сум", 300_000]];

export default function MunAgenda({ muns, filters = true }: { muns: MunItem[]; filters?: boolean }) {
  const lang = useLang() as MunLang;
  const [f, setF] = useState<MunFilter>(EMPTY_FILTER);
  const set = (p: Partial<MunFilter>) => setF((x) => ({ ...x, ...p }));
  const cities = useMemo(() => [...new Set(muns.map((m) => m.city.trim()).filter(Boolean))].sort(), [muns]);
  const list = filterMuns(muns, f);
  const groups = munsByMonth(list, lang);
  const dirty = JSON.stringify(f) !== JSON.stringify(EMPTY_FILTER);
  const field = "min-h-10 rounded-[4px] border bg-transparent px-3 text-sm font-semibold";
  return (
    <div>
      {filters && (
        <div className="space-y-3 border-y py-4" style={{ borderColor: "var(--mun-line)" }}>
          <label className="flex items-center gap-2 rounded-[4px] border px-3" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
            <I.Compass size={18} color="var(--mun-faint)" />
            <input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Название, комитет, повестка, город" className="min-h-11 w-full bg-transparent text-[15px] outline-none" style={{ color: "var(--mun-ink)" }} aria-label="Поиск MUN" />
            {f.q && <button type="button" onClick={() => set({ q: "" })} aria-label="Очистить поиск" className="inline-flex h-9 w-9 items-center justify-center" style={{ color: "var(--mun-faint)" }}><I.Close size={16} /></button>}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={toggle} style={f.open ? on : off} aria-pressed={f.open} onClick={() => set({ open: !f.open })}>Открытая регистрация</button>
            <button type="button" className={toggle} style={f.cost === "free" ? on : off} aria-pressed={f.cost === "free"} onClick={() => set({ cost: f.cost === "free" ? "all" : "free", maxPrice: null })}>Бесплатные</button>
            <button type="button" className={toggle} style={f.cost === "paid" ? on : off} aria-pressed={f.cost === "paid"} onClick={() => set({ cost: f.cost === "paid" ? "all" : "paid" })}>Платные</button>
            <select value={f.maxPrice ?? ""} onChange={(e) => set({ maxPrice: e.target.value ? Number(e.target.value) : null, cost: f.cost === "free" ? "all" : f.cost })} className={field} style={{ ...(f.maxPrice !== null ? on : off) }} aria-label="Взнос">
              {PRICES.map(([l, v]) => <option key={l} value={v ?? ""}>{l}</option>)}
            </select>
            {cities.length > 1 && (
              <select value={f.city} onChange={(e) => set({ city: e.target.value })} className={field} style={f.city ? on : off} aria-label="Город">
                <option value="">Все города</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            <select value={f.format} onChange={(e) => set({ format: e.target.value as MunFilter["format"] })} className={field} style={f.format ? on : off} aria-label="Формат">
              <option value="">Любой формат</option>
              <option value="offline">Очно</option>
              <option value="online">Онлайн</option>
            </select>
          </div>
          <p className="mun-code flex items-center gap-3" style={{ color: "var(--mun-faint)" }}>
            <span>Найдено: {list.length}</span>
            {dirty && <button type="button" className="mun-link" style={{ color: "var(--mun-ink)" }} onClick={() => setF(EMPTY_FILTER)}>Сбросить фильтры</button>}
          </p>
        </div>
      )}
      {groups.length ? (
        groups.map((g) => (
          <section key={g.key ?? "tba"} className="mt-8 first:mt-6">
            <h3 className="mun-code flex items-center gap-3 font-bold" style={{ color: "var(--mun-ink)" }}>
              <span>{g.label.replace(/^./, (c) => c.toUpperCase())}</span>
              <span className="h-px flex-1" style={{ background: "var(--mun-line)" }} />
              <span style={{ color: "var(--mun-faint)" }}>{g.items.length}</span>
            </h3>
            <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
              {g.items.map((m) => <Row key={m.id} m={m} lang={lang} />)}
            </ul>
          </section>
        ))
      ) : (
        <p className="mt-8 border p-6 text-center text-sm" style={{ borderColor: "var(--mun-line)", color: "var(--mun-muted)" }}>
          По этим фильтрам MUNов нет. <button type="button" className="mun-link" style={{ color: "var(--mun-ink)" }} onClick={() => setF(EMPTY_FILTER)}>Сбросить фильтры</button>
        </p>
      )}
    </div>
  );
}
