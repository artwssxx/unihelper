// Польша — RAD-on / POL-on (Министерство науки и высшего образования, оператор OPI PIB): реестр направлений обучения
// (kierunki studiów) с запусками (uruchomienia: язык, форма, семестры, ECTS) и публичный реестр платы за обучение.
// Чистые функции: пагинация API, уровень, язык, плата за год, строка catalog_programs. Загрузка и запись — scripts/ingest/plRadon.ts.

import { iscedLabel } from "./isced";
import { hostOf } from "./normalize";
import type { DegreeLevel, ProgramRec } from "./programs";

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : null);
const clip = (v: unknown, n: number) => str(v)?.slice(0, n) ?? null;

// ── Пагинация ────────────────────────────────────────────────────────────────
// Токен — base64 от lastRefresh (мс); сервер отдаёт записи строго позже токена. Несколько записей с одинаковым временем
// на границе страницы иначе теряются, поэтому следующий токен — на 1 мс раньше последней записи (повторы отсекаем по id).

export function radonNextToken(results: { lastRefresh?: unknown }[], prev: string | null): string | null {
  if (!results.length) return null;
  const last = String(results[results.length - 1].lastRefresh ?? "");
  const first = String(results[0].lastRefresh ?? "");
  if (!/^\d+$/.test(last)) return null;
  const back = first === last ? last : (BigInt(last) - BigInt(1)).toString();
  const tok = btoa(back);
  if (tok !== prev) return tok;
  const exact = btoa(last);
  return exact !== prev ? exact : null;
}

// ── Справочники POL-on ──────────────────────────────────────────────────────

/** Уровень: 2 — первой ступени (бакалавриат), 3 — второй ступени (магистратура), 1 — единая магистратура после школы. */
export const RADON_LEVEL: Record<string, DegreeLevel> = { "1": "master", "2": "bachelor", "3": "master" };

const LANG: Record<string, string> = {
  pol: "pl", eng: "en", rus: "ru", ukr: "uk", cze: "cs", ces: "cs", ger: "de", deu: "de", slo: "sk", slk: "sk", fre: "fr", fra: "fr",
  hun: "hu", spa: "es", ita: "it", uzb: "uz", por: "pt", swe: "sv", ara: "ar", chi: "zh", zho: "zh", alb: "sq", sqi: "sq", bel: "be",
  bul: "bg", scr: "hr", hrv: "hr", dan: "da", fin: "fi", gre: "el", ell: "el", heb: "he", hin: "hi", dut: "nl", nld: "nl", ind: "id",
  ice: "is", isl: "is", jpn: "ja", cat: "ca", kor: "ko", lit: "lt", lav: "lv", mac: "mk", mkd: "mk", may: "ms", msa: "ms", nno: "nn",
  nor: "no", nob: "nb", per: "fa", fas: "fa", rum: "ro", ron: "ro", scc: "sr", srp: "sr", slv: "sl", tur: "tr", urd: "ur", vie: "vi", lat: "la",
};

/** Код языка POL-on («pol», «cze-ces», «ger-deu») → ISO 639-1; язык жестов и «другой язык» → null. */
export function radonLang(code: unknown): string | null {
  const c = typeof code === "string" ? code.toLowerCase() : "";
  return LANG[c.split("-")[0]] ?? LANG[c.split("-")[1] ?? ""] ?? null;
}

// ── Плата за обучение ───────────────────────────────────────────────────────

export const FEE_KIND = {
  partTime: 1,
  foreignLanguage: 3, // обучение на иностранном языке
  foreignersPolish: 5, // обучение иностранцев на очных программах на польском
  fullTime: 6, // очное обучение (платное — в негосударственных вузах)
  recruitment: 7, // вступительный сбор
} as const;

/** Сумма выше — почти наверняка ошибка ввода (в реестре встречаются сотни тысяч злотых в год): в диапазон не берём, в extra оставляем. */
export const MAX_ANNUAL_PLN = 200_000;

export type Fee = { kind: number; amount: number; frequency: string; year: string | null; annual: number | null };

/** Плата за год: годовая — как есть, семестровая — ×2; помесячную, разовую и «другую» в год не пересчитываем. */
export function annualFee(amount: number, frequency: string): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (/^roczna$/i.test(frequency)) return Math.round(amount);
  if (/^semestralna$/i.test(frequency)) return Math.round(amount * 2);
  return null;
}

/** Платы направления по видам — только за последний учебный год каждого вида. */
export function radonFees(rec: Rec | undefined): Map<number, Fee> {
  const out = new Map<number, Fee>();
  for (const f of Array.isArray(rec?.fees) ? (rec!.fees as Rec[]) : []) {
    const kind = Number(f.kindCode);
    const amount = Number(f.amount);
    const frequency = String(f.frequency ?? "");
    const year = str(f.academicYear);
    if (!Number.isFinite(kind) || !Number.isFinite(amount)) continue;
    const prev = out.get(kind);
    if (prev && (prev.year ?? "") >= (year ?? "")) continue;
    out.set(kind, { kind, amount, frequency, year, annual: annualFee(amount, frequency) });
  }
  return out;
}

const pln = (v: number) => `${v.toLocaleString("ru-RU")} PLN`;

/**
 * Стоимость для иностранца: на иностранном языке (только если у направления есть запуск не на польском) и на польском (очно);
 * если их нет — очное обучение (для всех).
 */
export function radonTuition(fees: Map<number, Fee>, foreignTrack = true): { min: number | null; max: number | null; note: string | null; year: string | null } {
  const ok = (f: Fee | undefined) => (f?.annual != null && f.annual <= MAX_ANNUAL_PLN ? f : undefined);
  const parts: { label: string; fee: Fee }[] = [];
  const foreign = foreignTrack ? ok(fees.get(FEE_KIND.foreignLanguage)) : undefined;
  const polish = ok(fees.get(FEE_KIND.foreignersPolish));
  if (foreign) parts.push({ label: "на иностранном языке", fee: foreign });
  if (polish) parts.push({ label: "для иностранцев на польском (очно)", fee: polish });
  if (!parts.length) {
    const full = ok(fees.get(FEE_KIND.fullTime));
    if (full) parts.push({ label: "очное обучение (для всех студентов)", fee: full });
  }
  if (!parts.length) return { min: null, max: null, note: null, year: null };
  const vals = parts.map((p) => p.fee.annual!);
  const year = parts.map((p) => p.fee.year).filter(Boolean).sort().pop() ?? null;
  const note = `в год${year ? `, ${year}` : ""}: ${parts.map((p) => `${p.label} — ${pln(p.fee.annual!)}`).join("; ")} (реестр платы POL-on)`;
  return { min: Math.min(...vals), max: Math.max(...vals), note, year };
}

// ── Направление → строка catalog_programs ──────────────────────────────────

export type RadonInstitution = { uuid: string; name: string; oldNames: string[]; city: string | null; host: string | null; kind: string | null; operating: boolean };

export function radonInstitution(r: Rec): RadonInstitution | null {
  const uuid = str(r.institutionUuid);
  const name = clip(r.name, 300);
  if (!uuid || !name) return null;
  // Прежние названия (вуз переименован) — для сопоставления с каталогом, где может стоять старое имя.
  const oldNames = [...new Set((Array.isArray(r.names) ? (r.names as Rec[]) : []).map((n) => clip(n.name, 300)).filter((n): n is string => Boolean(n) && n !== name))];
  return { uuid, name, oldNames, city: clip(r.city, 120), host: hostOf(str(r.www)), kind: str(r.iKindName), operating: r.statusCode === "1" || r.status === "Działająca" };
}

/**
 * Варианты польского названия для сопоставления: «… z siedzibą w Rzeszowie» → «… w Rzeszowie»; без имени патрона
 * («Wojskowa Akademia Techniczna im. Jarosława Dąbrowskiego» → «Wojskowa Akademia Techniczna»). Короче трёх слов — не берём.
 */
export function plNameVariants(name: string): string[] {
  const out = new Set<string>();
  const seat = name.replace(/\s+z siedzibą\s+(w|we)\s+/i, " $1 ");
  out.add(seat);
  for (const n of [name, seat]) out.add(n.replace(/\s+im\.\s+.*?(?=\s+(?:w|we)\s+\p{Lu}|$)/u, "").trim());
  out.delete(name);
  return [...out].filter((n) => n.split(/\s+/).length >= 3);
}

const FORM: Record<string, string> = { "1": "очно", "2": "заочно" };
const PROFILE: Record<string, string> = { "1": "practical", "2": "academic" };

/** Действующее направление (есть хотя бы один действующий запуск) действующего вуза; иначе null. */
export function radonProgram(c: Rec, inst: RadonInstitution | undefined, feeRec?: Rec): ProgramRec | null {
  if (c.currentStatusCode !== "3" || !inst?.operating) return null;
  const level = RADON_LEVEL[String(c.levelCode ?? "")];
  const uuid = str(c.courseUuid);
  const name = clip(c.courseName, 300);
  if (!level || !uuid || !name) return null;
  const inst2 = (Array.isArray(c.courseInstances) ? (c.courseInstances as Rec[]) : []).filter((i) => i.statusCode === "3");
  if (!inst2.length) return null;

  const langs = [...new Set(inst2.map((i) => radonLang(i.languageCode)).filter((x): x is string => Boolean(x)))];
  const forms = [...new Set(inst2.map((i) => FORM[String(i.formCode)]).filter(Boolean))];
  const fullTime = inst2.filter((i) => i.formCode === "1");
  const sem = (fullTime.length ? fullTime : inst2).map((i) => Number(i.numberOfSemesters)).filter((n) => Number.isFinite(n) && n > 0);
  const semesters = sem.length ? Math.min(...sem) : null;
  const ects = (fullTime.length ? fullTime : inst2).map((i) => Number(i.ects)).filter((n) => Number.isFinite(n) && n > 0);
  const disciplines = Array.isArray(c.disciplines) ? (c.disciplines as Rec[]) : [];
  const leading = disciplines.find((d) => d.disciplineLeading === "Tak") ?? disciplines[0];
  const fees = radonFees(feeRec);
  const t = radonTuition(fees, langs.some((l) => l !== "pl"));
  const recruitment = fees.get(FEE_KIND.recruitment);
  const city = clip(c.leadingInstitutionCity, 120);
  const branch = str(c.leadingInstitutionUuid) !== inst.uuid ? clip(c.leadingInstitutionName, 300) : null;
  const feeExtra = Object.fromEntries(
    [...fees.values()].filter((f) => f.kind !== FEE_KIND.recruitment).map((f) => [String(f.kind), { amount: f.amount, frequency: f.frequency, year: f.year }]),
  );
  return {
    instKey: inst.uuid,
    instName: inst.name,
    city: inst.city,
    host: inst.host,
    row: {
      external_key: `pl_radon:${uuid}`,
      source_id: "pl_radon",
      institution_name: inst.name,
      country_code: "PL",
      city,
      name,
      degree_level: level,
      field: iscedLabel(str(c.iscedCode)),
      languages: langs,
      duration_months: semesters ? semesters * 6 : null,
      study_mode: forms.join(", ") || null,
      official_url: null,
      tuition_min: t.min,
      tuition_max: t.max,
      currency: t.min != null ? "PLN" : null,
      tuition_note: t.note,
      academic_year: null,
      extra: {
        course_code: str(c.courseCode),
        level: str(c.levelName),
        long_cycle: c.levelCode === "1" || undefined,
        profile: PROFILE[String(c.profileCode)] ?? null,
        isced: str(c.iscedCode),
        isced_name: str(c.iscedName),
        discipline: str(leading?.disciplineName),
        titles: [...new Set(inst2.map((i) => str(i.titleName)).filter(Boolean))],
        semesters,
        ects: ects.length ? Math.min(...ects) : null,
        instances: inst2.map((i) => ({ language: radonLang(i.languageCode), form: FORM[String(i.formCode)] ?? null, semesters: Number(i.numberOfSemesters) || null, name: str(i.courseName) })),
        institution_kind: str(c.mainInstitutionKind),
        branch,
        dual: inst2.some((i) => i.dual === "Tak") || undefined,
        fees: Object.keys(feeExtra).length ? feeExtra : undefined,
        application_fee: recruitment && recruitment.amount > 0 ? recruitment.amount : undefined,
      },
    },
  };
}
