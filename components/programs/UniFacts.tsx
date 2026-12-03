import { countryName } from "@/lib/countries";
import type { UniFacts } from "@/lib/uniFacts";
import { formatFact } from "@/lib/catalogFacts";

// Короткие факты о вузе в списке «Все вузы мира» и блок официальных данных в «Подробнее».
// Официальное (ROR, College Scorecard) и собранное ИИ не смешиваются: у каждого — своя подпись источника.

const money = (v: number) => `$${Math.round(v).toLocaleString("ru-RU")}`;
const pct = (v: number) => (v < 0.01 ? "< 1%" : `${Math.round(v * 100)}%`);
// Процент — внутри шаблона строки, чтобы словарь перевода нашёл «≈ #% заявок».
const accepted = (v: number) => (v < 0.01 ? "< 1% заявок" : `≈ ${Math.round(v * 100)}% заявок`);
const CONTROL = { public: "государственный", private_nonprofit: "частный некоммерческий", private_forprofit: "частный коммерческий" } as const;

/** Тип вуза: официальный (США) важнее карточки ИИ. */
function typeOf(f: UniFacts) {
  if (f.us?.control) return f.us.control === "public" ? "государственный" : "частный";
  if (f.ai?.type) return f.ai.type === "public" ? "государственный" : "частный";
  return null;
}

/** Строки под названием: название в реестре (если другое), город, страна, тип, год основания. */
export function UniMeta({ country, facts: f }: { country: string; facts: UniFacts | null | undefined }) {
  const type = f ? typeOf(f) : null;
  return (
    <>
      {f?.altName && <div className="text-sm font-semibold leading-snug text-body" translate="no">{f.altName}</div>}
      <div className="flex flex-wrap gap-x-1.5 text-xs text-muted">
        <span>
          {f?.city && <span translate="no">{f.city}, </span>}
          <span>{countryName(country)}</span>
        </span>
        {type && <><span aria-hidden>·</span><span>{type}</span></>}
        {f?.founded ? <><span aria-hidden>·</span><span>{`основан в ${f.founded}`}</span></> : null}
      </div>
    </>
  );
}

type Chip = { k: string; v: string; title?: string };
/** Короткие подписи фактов источников для карточки списка (полные — в «Подробнее»). */
const SHORT: Record<string, string> = {
  tuition_intl: "Обучение для иностранцев", tuition_avg: "Плата в год", contract_fee: "Контракт", passing_score_min: "Проходной балл",
  students_total: "Студентов", intl_share: "Иностранцев", employment_rate: "Трудоустройство", recognized_by: "Признан", qa_result: "Аккредитация",
};

function chipsOf(f: UniFacts): { chips: Chip[]; source: "us" | "ai" | "src" | null } {
  const us = f.us;
  if (us && (us.acceptance != null || us.sat25 != null || us.tuition != null || us.undergrads != null)) {
    const chips: Chip[] = [];
    if (us.acceptance != null) chips.push({ k: "Принимают", v: accepted(us.acceptance), title: "доля принятых среди всех заявок, не только иностранцев" });
    if (us.sat25 != null && us.sat75 != null) chips.push({ k: "SAT поступивших", v: `${us.sat25}–${us.sat75}`, title: "середина поступивших: от 25-го до 75-го процентиля" });
    if (us.tuition != null) chips.push({ k: "Обучение", v: `${money(us.tuition)} в год`, title: "ставка для студентов из других штатов; иностранцы обычно платят не меньше" });
    if (us.undergrads != null) chips.push({ k: "Студентов", v: us.undergrads.toLocaleString("ru-RU") });
    return { chips: chips.slice(0, 4), source: "us" };
  }
  // Факты официальных и открытых источников (Корея, Узбекистан, Европа и т. д.).
  const kf = (f.keyFacts ?? []).map((x) => ({ x, v: formatFact(x) })).filter((y): y is { x: NonNullable<UniFacts["keyFacts"]>[number]; v: string } => Boolean(y.v));
  if (kf.length) {
    return { chips: kf.map(({ x, v }) => ({ k: SHORT[x.field] ?? x.field, v: v.length > 42 ? `${v.slice(0, 40)}…` : v, title: x.unverified ? "по открытым данным, не проверено — сверь" : undefined })), source: "src" };
  }
  const ai = f.ai;
  if (ai) {
    const chips: Chip[] = [];
    if (ai.qsRank != null) chips.push({ k: "QS", v: `#${ai.qsRank}` });
    if (ai.tuitionUsd != null) chips.push({ k: "Обучение", v: `≈ ${money(ai.tuitionUsd)} в год` });
    if (ai.students != null) chips.push({ k: "Студентов", v: `≈ ${Math.round(ai.students).toLocaleString("ru-RU")}` });
    return { chips, source: chips.length ? "ai" : null };
  }
  return { chips: [], source: null };
}

/** Факты в карточке списка: до четырёх цифр, короткое описание и подпись источника. */
export function UniFactChips({ facts: f }: { facts: UniFacts | null | undefined }) {
  if (!f) return null;
  const { chips, source } = chipsOf(f);
  const summary = f.ai?.summary;
  if (!chips.length && !summary) return null;
  return (
    <div className="space-y-2">
      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <li key={c.k} title={c.title} className="rounded-lg bg-line-3 px-2 py-1 text-xs">
              <span className="text-muted">{c.k} </span>
              <b className="tabular-nums">{c.v}</b>
            </li>
          ))}
        </ul>
      )}
      {summary && <p className="line-clamp-2 text-sm text-body" translate="no">{summary}</p>}
      <p className="text-[11px] text-muted">
        {source === "src"
          ? "Данные официальных и открытых источников — подробнее в «Подробнее»"
          : source === "us"
          ? summary
            ? "Цифры — официальная статистика США (College Scorecard), описание собрано ИИ"
            : "Официальная статистика США (College Scorecard)"
          : "Из карточки, собранной ИИ, — сверь на сайте вуза"}
      </p>
    </div>
  );
}

/** Официальные данные в «Подробнее» — над карточкой ИИ, отдельно от неё. */
export function OfficialFacts({ country, facts: f }: { country: string; facts: UniFacts | null | undefined }) {
  if (!f || (!f.city && !f.founded && !f.altName && !f.us)) return null;
  const us = f.us;
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-t border-line-3 py-2 text-sm first:border-0"><span className="text-muted">{k}</span><span className="text-right font-semibold">{v}</span></div>
  );
  return (
    <section className="rounded-2xl border border-line p-4">
      <h3 className="mb-1 font-extrabold">Официальные данные</h3>
      {row("Страна, город", <>{countryName(country)}{f.city && <span translate="no">{`, ${f.city}`}</span>}</>)}
      {f.altName && row("Название в реестре", <span translate="no">{f.altName}</span>)}
      {f.founded ? row("Основан", String(f.founded)) : null}
      {f.acronym && row("Сокращение", <span translate="no">{f.acronym}</span>)}
      {us?.control && row("Тип", CONTROL[us.control])}
      {us?.acceptance != null && row("Принимают", accepted(us.acceptance))}
      {us?.sat25 != null && us.sat75 != null && row("SAT поступивших (середина)", `${us.sat25}–${us.sat75}`)}
      {us?.undergrads != null && row("Студентов бакалавриата", us.undergrads.toLocaleString("ru-RU"))}
      {us?.intlShare != null && row("Иностранных студентов", pct(us.intlShare))}
      {us?.tuition != null && row("Обучение в год", money(us.tuition))}
      {us?.total != null && row("Полная стоимость года", money(us.total))}
      <p className="mt-2 text-xs text-muted">
        {us ? (
          <>
            <span>Источник: College Scorecard (Минобразования США)</span>
            {us.release && <span>{` · выпуск ${us.release.split("-").reverse().join(".")}`}</span>}
            <span className="mt-1 block">
              Обучение — ставка для студентов из других штатов, иностранцы обычно платят не меньше; полная стоимость у государственных вузов — по ставке для жителей штата. Доля принятых — по всем заявкам.
            </span>
          </>
        ) : (
          "Источник: реестр организаций ROR."
        )}
      </p>
    </section>
  );
}
