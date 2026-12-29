import { routeCap } from "../entryRoutes";
import { englishLevel } from "../englishTests";
import { ageVerdict, elYurtNote, usPolicy } from "../officialPolicies";
import { visaFeesUsd } from "../visaCosts";
import { cycleStartYear } from "../roadmap";
import type { Confidence, FitLabel, FitResult, FundingLabel, Profile, Program } from "../types";
import { profileMajors } from "../profileConst";
import { FIT_RULES, MAJOR_KEYWORDS } from "./config";
import { gradesSummary, SUBJECT_RU, type SubjectKey } from "../grades";
import { profileGpa100 } from "./strength";
import { COUNTRY_LANGS, LANG_NAME, cefrRank, findSkill, localTrack, programLangs, skillLevel, levelName, type TrackStatus } from "../languages";
import { missingCost, programCost, type ProgramCost } from "../costs";

export const FIT_LABEL_NAMES: Record<FitLabel, string> = {
  not_eligible: "Не соответствует требованиям",
  ambitious: "Амбициозно",
  realistic: "Реалистично",
  high: "Высокое соответствие",
};

export const FUNDING_LABEL_NAMES: Record<FundingLabel, string> = {
  none: "Финансирования нет",
  low: "Низкое",
  medium: "Среднее",
  high: "Высокое",
  self_funded: "Семья может оплатить",
};

type Position = "below" | "at" | "above" | "unknown";

function compare(value: number | null, typical: number | null, tol: number, above: number): Position {
  if (value == null || typical == null) return "unknown";
  if (value < typical - tol) return "below";
  if (value >= typical + above) return "above";
  return "at";
}

/** Полная стоимость года без гранта (обучение + проживание); null — одна из частей неизвестна. См. lib/costs.ts. */
export function totalCost(p: Program): number | null {
  return programCost(p).total;
}

const usd = (x: number) => `$${Math.round(x).toLocaleString("ru-RU")}`;
/** «обучение ≈ $1 690 + проживание ≈ $13 800» — из чего складывается стоимость. */
function costParts(c: ProgramCost): string {
  const part = (name: string, x: ProgramCost["tuition"]) => `${name} ${x.usd == null ? "— нет данных" : `≈ ${usd(x.usd)}`}`;
  return `${part("обучение", c.tuition)} + ${part("проживание", c.living)}`;
}

export function portfolioRelevant(profile: Profile, program: Program): boolean | null {
  if (program.majors === "any" && !profile.major) return null;
  // Активности считаются профильными, если связаны с любым из выбранных направлений.
  const words = profileMajors(profile).flatMap((m) => MAJOR_KEYWORDS[m] ?? []);
  const text = profile.achievementsText.toLowerCase();
  if (!text.trim()) return false;
  return words.some((w) => text.includes(w));
}

/** Admission Fit — насколько профиль подходит конкретной программе. Никаких процентов. */
export function admissionFit(profile: Profile, program: Program): FitResult["admission"] {
  const reasons: string[] = [];
  const unknown: string[] = [];
  const g100 = profileGpa100(profile);
  const req = program.requirements;

  // 1. Формальные требования — не проходит → дальше не считаем.
  // Язык: программа может учить на нескольких языках — хватает любого трека (английский — по IELTS, другие — по уровню CEFR).
  const failed: string[] = [];
  const eng = englishLevel(profile);
  const tracks: TrackStatus[] = programLangs(program).map((t) => {
    // Узбекские вузы: узбекский и русский — языки школы, отдельный уровень не спрашиваем.
    if (program.isLocal && (t.lang === "uz" || t.lang === "ru")) return { lang: t.lang, ok: true, via: "level", note: null };
    if (t.lang !== "en") return localTrack(profile.languages, t);
    // Английский: IELTS, иначе TOEFL/Duolingo по официальной таблице владельца теста (lib/englishTests).
    if (req.minIelts != null && (eng == null || eng.ielts < req.minIelts))
      return { lang: "en", ok: false, reason: eng == null ? `нужен IELTS ≥ ${req.minIelts} (ещё не сдан)` : eng.via === "ielts" ? `IELTS ${eng.ielts} < минимума ${req.minIelts}` : `${eng.label} < минимума IELTS ${req.minIelts}` };
    return { lang: "en", ok: true, via: "english", note: null };
  });
  const passing = tracks.filter((t): t is Extract<TrackStatus, { ok: true }> => t.ok);
  if (!passing.length) failed.push(tracks.map((t) => (t.ok ? "" : t.reason)).filter(Boolean).join(" или "));
  const englishOk = passing.some((t) => t.lang === "en");
  if (req.minGpa100 != null && g100 != null && g100 < req.minGpa100)
    failed.push(`GPA ниже минимального (≈${req.minGpa100} из 100)`);
  // Официальная политика тестов вуза на 2027 важнее карточки (MIT, Harvard, Yale, Brown, Stanford — обязательны; Princeton — по желанию).
  const us = usPolicy(program.university, String(program.country));
  const satRequired = us?.tests ? us.tests.required : req.satRequired;
  if (satRequired && profile.sat == null) failed.push(us?.tests ? `SAT или ACT обязательны (${us.tests.source})` : "обязателен SAT (ещё не сдан)");
  // Возраст для грантов (SH, Türkiye Bursları, GKS, MEXT, CGS): грант-программа без нужного возраста — не подходит.
  const intake = cycleStartYear(profile.grade, new Date()) + 1;
  const age = program.isFullGrant ? ageVerdict(`${program.name} ${program.university} ${program.funding.note}`, profile.birthYear, intake) : null;
  if (age?.result === "no") failed.push(age.text);
  if (!program.funding.availableToUz && program.isFullGrant) failed.push("грант недоступен гражданам Узбекистана");
  if (failed.length) {
    return { label: "not_eligible", reasons: failed, unknown: [], confidence: "high" };
  }
  reasons.push("формальные требования выполнены");
  if (us?.tests && !us.tests.required && req.satRequired) reasons.push(`SAT: ${us.tests.note}`);
  if (age && age.result !== "ok") unknown.push(age.text);
  if (englishOk && req.minIelts != null && eng && eng.via !== "ielts") {
    reasons.push(`английский: ${eng.label} (таблицы соответствия — ориентир)`);
    unknown.push(`принимает ли вуз ${eng.via === "toefl" ? "TOEFL" : "Duolingo English Test"}`);
  }
  // Языки кроме английского: что даёт уровень ученика, что уточнить.
  for (const t of passing) {
    if (t.via === "english" || !t.note) continue;
    reasons.push(t.note);
    if (t.via === "unknown_min") unknown.push(`точный порог по языку (${LANG_NAME[t.lang]})`);
  }
  // Учиться можно только на языке, который знаешь на B1: «может не хватить» — не выше «Амбициозно».
  const langRisky = !englishOk && passing.every((t) => t.via === "unknown_min" && /может не хватить/.test(t.note ?? ""));
  if (programLangs(program).every((t) => t.lang === "en")) {
    const local = program.isLocal ? [] : COUNTRY_LANGS[String(program.country).toUpperCase()] ?? [];
    const known = local.map((l) => findSkill(profile.languages, l)).find((x) => x && cefrRank(skillLevel(x)) >= cefrRank("B1"));
    if (known) reasons.push(`знаешь язык страны (${LANG_NAME[known.lang]} ${levelName(skillLevel(known))}) — плюс для жизни и практики`);
  }

  // 2. Академическое соответствие — против типичного профиля поступивших.
  const t = program.typical;
  const positions: Position[] = [
    compare(g100, t.gpa100, FIT_RULES.tolerance.gpa100, FIT_RULES.clearlyAbove.gpa100),
    // IELTS сравниваем, только если ученик может учиться на английском.
    englishOk ? compare(profile.ielts, t.ielts, FIT_RULES.tolerance.ielts, FIT_RULES.clearlyAbove.ielts) : "unknown",
  ];
  if (t.sat != null) positions.push(compare(profile.sat, t.sat, FIT_RULES.tolerance.sat, FIT_RULES.clearlyAbove.sat));
  const known = positions.filter((x) => x !== "unknown");
  let academic: Position = "unknown";
  if (known.length) {
    if (known.includes("below")) academic = "below";
    else if (known.every((x) => x === "above")) academic = "above";
    else academic = "at";
  }
  if (t.gpa100 == null && t.ielts == null && t.sat == null) unknown.push("типичный профиль поступивших (мало данных)");
  else if (academic === "below") reasons.push("профиль ниже типичного для поступивших");
  else if (academic === "above") reasons.push("профиль заметно выше типичного");
  else if (academic === "at") reasons.push("профиль на уровне типичного");
  if (t.sat != null && profile.sat == null) unknown.push("SAT (не сдан — типичные поступившие его подают)");

  // 3. Соответствие портфолио специальности.
  const relevant = portfolioRelevant(profile, program);
  if (relevant === false) reasons.push("активности слабо связаны со специальностью");
  else if (relevant) reasons.push("активности связаны со специальностью");

  // 3б. Оценки по профильным предметам (если ученик их загрузил): направления программы ∩ направления ученика.
  const mine = profileMajors(profile);
  const progMajors = program.majors === "any" ? mine : mine.filter((m) => (program.majors as string[]).includes(m));
  const subj = gradesSummary(profile.grades, progMajors.length ? progMajors : mine);
  const subjName = (k: SubjectKey, raw: string) => (k === "other" ? raw : SUBJECT_RU[k].toLowerCase());
  const weakCore = subj?.weakCore ?? [];
  if (weakCore.length) reasons.push(`слабая оценка по профильному предмету: ${[...new Set(weakCore.map((i) => subjName(i.key, i.subject)))].join(", ")}`);
  else if (subj && subj.core.items.length >= 2 && subj.strongCore.length === subj.core.items.length)
    reasons.push(`сильные оценки по профильным предметам (${[...new Set(subj.core.items.map((i) => subjName(i.key, i.subject)))].join(", ")})`);

  // 4. Качественные компоненты.
  const w = program.weights;
  const qualWeight = w.essay + w.recommendations + w.interview;
  const qualAssessed = profile.essays !== "not_assessed" && profile.recommendations !== "not_assessed";
  const qualStrong = profile.essays === "strong" && profile.recommendations !== "weak";
  if (!qualAssessed) {
    if (w.essay > 0) unknown.push("эссе");
    if (w.recommendations > 0) unknown.push("рекомендации");
  }
  if (w.interview > 0) unknown.push("интервью");
  const qualHeavy = qualWeight >= FIT_RULES.qualitativeHeavy;
  if (qualHeavy) reasons.push("решение сильно зависит от эссе, рекомендаций и интервью");

  // 5. Конкурентность.
  const ar = program.acceptanceRate;
  if (ar == null) unknown.push("доля принятых");
  else if (ar < FIT_RULES.veryCompetitiveBelow) reasons.push(`очень высокая конкурентность (принимают ~${Math.round(ar * 100)}%)`);
  else if (ar < FIT_RULES.competitiveBelow) reasons.push(`высокая конкурентность (~${Math.round(ar * 100)}%)`);

  // Метка.
  let label: FitLabel;
  const veryCompetitive = ar != null && ar < FIT_RULES.veryCompetitiveBelow;
  const competitive = ar != null && ar < FIT_RULES.competitiveBelow;
  if (academic === "below" || veryCompetitive || (competitive && qualHeavy) || relevant === false && competitive) {
    label = "ambitious";
  } else if (academic === "unknown") {
    // Без данных о типичном профиле не обещаем больше, чем «Амбициозно» для конкурсных программ.
    label = competitive || program.isFullGrant ? "ambitious" : "realistic";
  } else {
    label = "realistic";
  }
  if (
    label === "realistic" &&
    academic === "above" &&
    !competitive &&
    qualAssessed &&
    qualStrong &&
    relevant !== false
  ) {
    label = "high";
  }

  // Жёсткие правила.
  if (label === "high" && program.isFullGrant) {
    label = "realistic";
    reasons.push("полный грант — максимум «Реалистично»");
  }
  if (label === "high" && (!qualAssessed || ar == null || ar < FIT_RULES.noHighBelow)) label = "realistic";
  // Слабый профильный предмет: «Высокое соответствие» невозможно.
  if (label === "high" && weakCore.length) label = "realistic";
  if (label === "realistic" && program.isFullGrant && academic !== "above" && academic !== "at") label = "ambitious";
  if (langRisky && (label === "realistic" || label === "high")) {
    label = "ambitious";
    reasons.push("уровня языка может не хватить — максимум «Амбициозно»");
  }
  // Путь из Узбекистана (lib/entryRoutes): после 11 классов в часть стран нужен foundation, Studienkolleg или год вуза.
  const route = program.isLocal ? null : routeCap(String(program.country), profile);
  if (route?.cap === "not_eligible") {
    return { label: "not_eligible", reasons: [route.reason], unknown: [], confidence: "high" };
  }
  if (route && (label === "realistic" || label === "high")) {
    label = "ambitious";
    reasons.push(`${route.reason} — максимум «Амбициозно»`);
  }
  // Вузы Узбекистана: официальные зачёты сертификатов на вступительных (lex.uz).
  if (program.isLocal && String(program.country).toUpperCase() === "UZ") {
    if (profile.ielts != null && profile.ielts >= 5.5) reasons.push("IELTS Academic 5.5+ (B2) засчитывается как максимальный балл по иностранному языку без экзамена");
    else if (profile.ielts != null && profile.ielts >= 4) reasons.push("IELTS Academic 4.0–5.0 (B1) даёт 75% балла по иностранному языку");
  }

  return { label, reasons, unknown: [...new Set(unknown)], confidence: confidence(profile, program, academic) };
}

function confidence(profile: Profile, program: Program, academic: Position): Confidence {
  let score = 0;
  if (academic !== "unknown") score++;
  if (program.acceptanceRate != null) score++;
  // Экзамены, которые важны именно этой программе: IELTS — только при английском треке, иначе — сертификат языка обучения.
  const tracks = programLangs(program);
  const englishTrack = tracks.some((t) => t.lang === "en");
  const langProof = tracks.some((t) => {
    const s = findSkill(profile.languages, t.lang);
    return Boolean(s && (s.cert || s.level === "native"));
  });
  if (profile.sat != null || (englishTrack && profile.ielts != null) || langProof) score++;
  if (profile.essays !== "not_assessed") score++;
  if (program.verifiedAt) score++;
  return score >= 4 ? "high" : score >= 2 ? "medium" : "low";
}

/**
 * Funding Fit — отдельная оценка финансирования. Поступить и получить деньги — разные задачи.
 * Стоимость — по частям (lib/costs.ts). Если часть неизвестна, «Семья может оплатить» не ставим:
 * без цифры нельзя обещать, что бюджета хватит; частичная скидка без цифры — «Низкое».
 */
export function fundingFit(profile: Profile, program: Program, admission: FitLabel): FitResult["funding"] {
  const reasons: string[] = [];
  const f = program.funding;
  const c = programCost(program);
  const budget = profile.budgetUsd;
  const missing = missingCost(c);
  // Точно выше бюджета: даже известные части (по нижней границе) уже дороже.
  // Обязательные визовые сборы первого года (UK: виза и медицинский сбор, US: SEVIS) — часть бюджета.
  const fees = program.isLocal ? 0 : visaFeesUsd(String(program.country));
  const over = c.total != null ? c.total + fees > budget : c.lowTotal + fees > budget;
  const costText =
    c.total != null
      ? `стоимость ≈ ${usd(c.total)}/год (${costParts(c)}) выше бюджета семьи`
      : over
        ? `стоимость — не меньше ${usd(c.lowTotal)}/год (${costParts(c)}) — уже выше бюджета семьи`
        : `нет данных: ${missing.join(" и ")} — сверь на сайте вуза, прежде чем считать бюджет`;

  if (c.total != null && budget >= c.total + fees) {
    reasons.push(`полная стоимость ≈ ${usd(c.total)}/год (${costParts(c)})${fees ? ` и визовые сборы ≈ ${usd(fees)} в первый год` : ""} укладываются в бюджет семьи`);
    if (f.type !== "none") reasons.push(`плюс есть ${f.type === "full" ? "полное" : "частичное"} финансирование: ${f.note}`);
    return { label: "self_funded", reasons };
  }
  if (f.type === "none" || !f.availableToUz) {
    reasons.push("программа почти не даёт финансирования иностранцам");
    reasons.push(costText);
    if (!program.isLocal) {
      const eyuf = elYurtNote({ ielts: profile.ielts, birthYear: profile.birthYear, intakeYear: cycleStartYear(profile.grade, new Date()) + 1, fullExternalGrant: false });
      if (eyuf) reasons.push(eyuf);
    }
    return { label: "none", reasons };
  }

  reasons.push(f.note);
  let label: FundingLabel;
  if (admission === "not_eligible") {
    label = "low";
    reasons.push("сначала нужно выполнить формальные требования");
  } else if (f.type === "full") {
    // Полные гранты всегда конкурсные: не выше «Среднее». Политика финпомощи — официальная, если она известна.
    const aid = usPolicy(program.university, String(program.country))?.aid;
    const needAware = aid ? aid.policy === "need-aware" : f.basis === "need" && f.needBlindIntl === false;
    if (aid?.policy === "need-blind") reasons.push(`need-blind для иностранцев: запрос помощи не влияет на решение о приёме${aid.fullNeed ? ", покрывают 100% рассчитанной потребности" : ""} (${aid.source})`);
    if (needAware) {
      label = "low";
      reasons.push(`need-aware для иностранцев: запрос помощи учитывается при приёме${aid ? ` (${aid.source})` : ""}`);
    } else {
      label = admission === "ambitious" ? "low" : "medium";
    }
    if (c.total == null) reasons.push(`нет данных: ${missing.join(" и ")} — уточни, что покрывает грант`);
  } else if (c.total == null) {
    // Частичное без полной цифры: не знаем, закроет ли скидка разрыв.
    label = "low";
    reasons.push(costText);
  } else {
    // Частичное: проверяем, закроет ли оно разрыв.
    const gap = c.total - budget;
    if (gap > (c.tuition.usd ?? 0) * 0.6) {
      label = "low";
      reasons.push("даже со скидкой стоимость, скорее всего, выше бюджета");
    } else {
      label = admission === "high" ? "high" : "medium";
    }
  }
  // Узбекистанская государственная стипендия — как возможный источник, если программа не даёт полного гранта.
  if (!program.isLocal && f.type !== "full") {
    const eyuf = elYurtNote({ ielts: profile.ielts, birthYear: profile.birthYear, intakeYear: cycleStartYear(profile.grade, new Date()) + 1, fullExternalGrant: false });
    if (eyuf) reasons.push(eyuf);
  }
  return { label, reasons };
}

export function evaluateProgram(profile: Profile, program: Program): FitResult {
  const admission = admissionFit(profile, program);
  const funding = fundingFit(profile, program, admission.label);
  // Настоящий запасной вариант: профиль проходит и семья может оплатить без гранта.
  const isBackup =
    (admission.label === "realistic" || admission.label === "high") && funding.label === "self_funded";
  return { programId: program.id, admission, funding, isBackup };
}
