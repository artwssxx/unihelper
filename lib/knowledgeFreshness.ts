// Свежесть базы знаний Юни: какие факты относятся к прошедшему циклу приёма, у каких стипендий прошли все сроки,
// какие давно не сверялись с источником и какие цитаты не нашлись при последней сверке (scripts/knowledge/verify.mjs).
// Чистая логика без сети и часов: «сегодня» передаётся параметром.
import type { KnowledgeFact } from "./knowledge";

/** Пометка для промпта: факт прошлого цикла приёма. */
export const PAST_CYCLE_NOTE = "(прошлый цикл — новые даты не опубликованы или уточнить)";
/** Пометка для промпта: у стипендии прошли все сроки подачи. */
export const DEADLINES_PASSED_NOTE = "(сроки этого набора прошли — новые даты не опубликованы или уточнить)";
/** Сверять раз в сезон: сверка старше — «давно не сверялся». */
export const STALE_DAYS = 200;
/** Источник старше двух лет — проверить, нет ли новой редакции. */
export const OLD_SOURCE_YEARS = 2;
/** Команда повторной сверки (её показывает админка). */
export const VERIFY_COMMAND = "node --max-http-header-size=65536 scripts/knowledge/verify.mjs data/knowledge/*.json --out=data/knowledge/verify-report.json";

export type VerifyStatus = "ok" | "partial" | "missing" | "unreachable" | "no-excerpt";
export interface VerifyEntry { id: string; file?: string; status: VerifyStatus; url: string; note?: string | null }
export interface VerifyReport {
  checked_at: string;
  command?: string;
  files?: string[];
  summary?: Partial<Record<VerifyStatus | "total", number>>;
  results: VerifyEntry[];
}

const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Год набора, на который сейчас идёт подача: с сентября — уже следующий
 * (в декабре 2026 подают на осень 2027, в сентябре 2027 — на осень 2028).
 */
export function currentIntake(now: Date): number {
  return now.getUTCMonth() >= 8 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

// Явные слова «прошлый цикл» в дате факта.
const PAST_WORDS = /предыдущ\p{L}*\s+цикл|прошл\p{L}*\s+цикл|последн\p{L}*\s+доступн|previous\s+cycle|last\s+available/iu;

// Метки года набора в дате факта (as_of). pick — какой год считать годом набора.
const year = (s: string, base?: number) => {
  const n = Number(s);
  if (s.length === 4) return n;
  return base != null ? Math.floor(base / 100) * 100 + n : n;
};
const MARKERS: { re: RegExp; pick: (m: RegExpExecArray) => number }[] = [
  // «2027 entry», «2027 intake», «entry 2027»
  { re: /(20\d{2})\s*(?:entry|intake)(?![\p{L}])/giu, pick: (m) => year(m[1]) },
  { re: /(?<![\p{L}])(?:entry|intake)\s*(20\d{2})/giu, pick: (m) => year(m[1]) },
  // «приём 2027», «набор 2027»
  { re: /(?:при[её]м\p{L}*|набор\p{L}*)\s+(20\d{2})/giu, pick: (m) => year(m[1]) },
  // «осень 2027», «fall 2027», «2027 fall», «spring 2027»
  { re: /(?:fall|autumn|spring|осень|осенн\p{L}*|весна|весенн\p{L}*)\s+(20\d{2})/giu, pick: (m) => year(m[1]) },
  { re: /(20\d{2})\s+(?:fall|autumn|spring)(?![\p{L}])/giu, pick: (m) => year(m[1]) },
  // «2027 GKS-U», «2027 MEXT», «2027 cohort»
  { re: /(20\d{2})\s*\(?\s*(?:gks|mext|cohort)/giu, pick: (m) => year(m[1]) },
  // «цикл 2027», «цикл 2026/27» — учебный год начала
  { re: /цикл\p{L}*\s+(20\d{2})/giu, pick: (m) => year(m[1]) },
  // «AY2027/2028», «a.y. 2027-28», «Call for Applications 2027/28»
  { re: /(?:(?<![\p{L}])a\.?\s?y\.?|call for applications)\s*(20\d{2})/giu, pick: (m) => year(m[1]) },
  // «2025-26 application year», «2026-27 admissions cycle» — цикл подачи США: набор — второй год
  { re: /(20\d{2})\s*[-–/]\s*(\d{2}|20\d{2})\s+(?:application|admissions?|applicant)/giu, pick: (m) => year(m[2], Number(m[1])) },
];

/** Год набора, к которому относится факт по его дате (as_of), или null — метки цикла нет. */
export function intakeYear(asOf: string): number | null {
  let best: number | null = null;
  for (const { re, pick } of MARKERS) {
    re.lastIndex = 0;
    for (let m = re.exec(asOf); m; m = re.exec(asOf)) {
      const y = pick(m);
      if (y >= 2000 && y < 2100) best = best == null ? y : Math.max(best, y);
    }
  }
  return best;
}

export type OutdatedReason = "past_cycle" | "deadlines_passed";

/** Устарел ли факт для подачи сейчас: прошлый цикл приёма или у стипендии прошли все сроки. */
export function outdatedReason(f: Pick<KnowledgeFact, "as_of" | "deadlines">, now: Date): OutdatedReason | null {
  const asOf = f.as_of ?? "";
  if (PAST_WORDS.test(asOf)) return "past_cycle";
  // Сроки стипендии точнее метки цикла: есть будущий срок — факт актуален, все прошли — устарел.
  const dl = f.deadlines ?? [];
  if (dl.length) {
    if (dl.every((d) => d.status === "historical" || d.status === "past")) return "past_cycle";
    const today = isoDay(now);
    const dated = dl.filter((d) => d.closes && /^\d{4}-\d{2}-\d{2}/.test(d.closes));
    if (dated.some((d) => d.closes!.slice(0, 10) >= today)) return null;
    const undatedOpen = dl.some((d) => !d.closes && d.status !== "historical" && d.status !== "past");
    if (dated.length && !undatedOpen) return "deadlines_passed";
  }
  const y = intakeYear(asOf);
  if (y != null && y < currentIntake(now)) return "past_cycle";
  return null;
}

/** Пометка факта для промпта Юни или "" — факт актуален. */
export function outdatedNote(f: Pick<KnowledgeFact, "as_of" | "deadlines">, now: Date): string {
  const r = outdatedReason(f, now);
  return r === "past_cycle" ? PAST_CYCLE_NOTE : r === "deadlines_passed" ? DEADLINES_PASSED_NOTE : "";
}

/** Самый поздний год, упомянутый в дате факта (для «старого источника»). */
function latestYear(asOf: string): number | null {
  const ys = [...asOf.matchAll(/(?<!\d)(20\d{2})(?!\d)/g)].map((m) => Number(m[1]));
  return ys.length ? Math.max(...ys) : null;
}

/** Факт исследования (data/knowledge), а не стипендия/факт страны из каталога. */
export const isResearchFact = (f: Pick<KnowledgeFact, "id">) => !f.id.startsWith("sch-") && !f.id.startsWith("cf-");

export interface FactFlag { id: string; title: string; url: string; asOf: string; reason: string }
export interface FreshnessReport {
  today: string;
  intake: number;
  total: number;
  research: number;
  catalog: number;
  verify: { checkedAt: string | null; ageDays: number | null; summary: Partial<Record<VerifyStatus | "total", number>> | null; command: string };
  /** Прошлый цикл или прошли все сроки — в промпте Юни помечены автоматически. */
  outdated: FactFlag[];
  /** Давно не сверялись (или не сверялись совсем). */
  stale: FactFlag[];
  /** Страница открылась, цитаты на ней нет — сверить вручную. */
  missing: FactFlag[];
  /** Страница не открылась при сверке (блокировка роботов, сеть) — сверять вручную. */
  unreachable: FactFlag[];
  /** Источник старше OLD_SOURCE_YEARS лет — проверить, нет ли новой редакции. */
  oldSource: FactFlag[];
}

const flag = (f: KnowledgeFact, reason: string): FactFlag => ({ id: f.id, title: f.title, url: f.source_url, asOf: f.as_of, reason });

/** Сводка свежести базы: что устарело, что давно не сверялось, какие цитаты не нашлись. */
export function freshnessReport(facts: KnowledgeFact[], verify: VerifyReport | null, now: Date): FreshnessReport {
  const byId = new Map((verify?.results ?? []).map((r) => [r.id, r]));
  const checkedAt = verify?.checked_at && !Number.isNaN(Date.parse(verify.checked_at)) ? verify.checked_at : null;
  const ageDays = checkedAt ? Math.max(0, Math.floor((now.getTime() - Date.parse(checkedAt)) / DAY)) : null;
  const r: FreshnessReport = {
    today: isoDay(now),
    intake: currentIntake(now),
    total: facts.length,
    research: facts.filter(isResearchFact).length,
    catalog: facts.filter((f) => !isResearchFact(f)).length,
    verify: { checkedAt, ageDays, summary: verify?.summary ?? null, command: VERIFY_COMMAND },
    outdated: [],
    stale: [],
    missing: [],
    unreachable: [],
    oldSource: [],
  };
  const daysAgo = (iso: string) => Math.floor((now.getTime() - Date.parse(iso)) / DAY);
  for (const f of facts) {
    const why = outdatedReason(f, now);
    if (why) r.outdated.push(flag(f, why === "past_cycle" ? "прошлый цикл приёма" : "прошли все сроки подачи"));

    if (isResearchFact(f)) {
      const v = byId.get(f.id);
      if (!v) r.stale.push(flag(f, checkedAt ? "нет в последней сверке" : "сверки ещё не было"));
      else if (v.status === "missing" || v.status === "no-excerpt") r.missing.push(flag(f, v.status === "missing" ? "цитата не найдена на странице" : "нет цитаты"));
      else if (v.status === "unreachable") r.unreachable.push(flag(f, `страница не открылась${v.note ? `: ${v.note}` : ""}`));
      else if (ageDays != null && ageDays > STALE_DAYS) r.stale.push(flag(f, `последняя сверка ${ageDays} дн. назад`));
    } else {
      const at = f.checked && !Number.isNaN(Date.parse(f.checked)) ? f.checked : null;
      if (!at) r.stale.push(flag(f, "нет даты проверки"));
      else if (daysAgo(at) > STALE_DAYS) r.stale.push(flag(f, `проверено ${at.slice(0, 10)}`));
    }

    const y = latestYear(f.as_of ?? "");
    if (y != null && y <= now.getUTCFullYear() - OLD_SOURCE_YEARS) r.oldSource.push(flag(f, `источник ${y} г.`));
  }
  return r;
}
