// Профиль вуза из справочника 10 000+: полная карточка (обзор, рейтинги, стоимость, требования,
// стипендии, сроки, как подавать) и перевод в программу для оценки. Данные — черновик ИИ из общего кеша,
// пока их не проверил эксперт: в интерфейсе всегда помечены «собрано ИИ, сверьте на официальном сайте».

import type { UniProfile } from "./uniProfileSchema";
import type { CostMeta, Major, Program } from "./types";
import { programLangsFromText } from "./languages";
import { countryTuition } from "./costs";
import { CHECK_DEADLINES, freshDeadlines } from "./deadlines";

export type { UniProfile };
export type UniRef = { name: string; country: string; web: string | null };
export type UniProfileResponse = { profile: UniProfile; cached: boolean; updatedAt: string };

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "uni";
export const uniKey = (lang: string, country: string, name: string) => `${lang}:${country.toUpperCase()}:${slug(name)}`;

/** Ссылка безопасна для показа: только https/http. */
export const safeLink = (u: string | null | undefined) => (u && /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u) ? u : null);

/**
 * Профиль → программа для оценки (свой вуз, черновик ИИ, не проверено).
 * Стоимость: официальная плата страны для государственного университета важнее цифры ИИ; чего не знает ни ИИ,
 * ни источник — «нет данных» (раньше подставлялись 15 000 + 10 000, отсюда одинаковые $25 000 у разных вузов).
 * Сроки — только действующие и с датой, без прошедших наборов.
 */
export function programFromProfile(ref: UniRef, p: UniProfile, fallbackMajor: Major, now = new Date()): Program {
  const deadline = freshDeadlines(p.deadlines, now).slice(0, 2).map((d) => `${d.round}: ${d.date}`).join("; ");
  const official = countryTuition(ref.country, p.type, ref.name);
  const tuition = official ? official.usd : p.tuitionUsd;
  const costMeta: CostMeta = {
    tuition: official ? "official" : p.tuitionUsd != null ? "ai" : "unknown",
    living: p.livingUsd != null ? "ai" : "unknown",
    tuitionSource: official?.source ?? null,
  };
  return {
    id: `custom-${slug(ref.name).slice(0, 24)}-${Math.random().toString(36).slice(2, 6)}`,
    name: "Бакалавриат",
    university: ref.name,
    country: ref.country,
    city: p.city ?? "",
    isLocal: ref.country === "UZ",
    isPartner: false,
    isCustom: true,
    aiDraft: true,
    majors: p.majorsOffered.length ? p.majorsOffered : [fallbackMajor],
    url: safeLink(p.website) ?? ref.web,
    qsRank: p.qsRank,
    acceptanceRate: p.acceptanceRate != null && p.acceptanceRate > 0 && p.acceptanceRate <= 1 ? p.acceptanceRate : null,
    typical: { gpa100: p.typical.gpa100, ielts: p.typical.ielts, sat: p.typical.sat },
    requirements: { minIelts: p.requirements.minIelts, minGpa100: p.requirements.minGpa100, satRequired: p.requirements.satPolicy === "required" },
    // Языки обучения из карточки: только местный язык — программа откроется лишь при достаточном уровне этого языка.
    languages: programLangsFromText(p.languages),
    // Неизвестное — 0 с пометкой «unknown» в costMeta: в расчётах и на экране это «нет данных», а не сумма.
    tuitionUsd: tuition ?? 0,
    livingUsd: p.livingUsd ?? 0,
    costMeta,
    funding: { type: p.funding.type, basis: p.funding.basis, needBlindIntl: p.funding.needBlindIntl, availableToUz: p.scholarships.every((s) => s.forUzbekistan !== false), note: p.funding.note.slice(0, 300) },
    weights: { essay: p.requirements.documents.some((d) => /эссе|essay|esse/i.test(d)) ? 0.3 : 0.15, recommendations: 0.2, interview: p.requirements.documents.some((d) => /интервью|interview|intervyu/i.test(d)) ? 0.2 : 0 },
    isFullGrant: p.funding.type === "full",
    deadlineNote: (deadline || CHECK_DEADLINES).slice(0, 290),
    verifiedAt: null,
  };
}

/** Вуз из общей базы → программа для подбора. id постоянный, чтобы держать вуз в «Моём списке» и видеть изменения оценки. */
export function poolProgram(ref: UniRef, p: UniProfile, fallbackMajor: Major): Program {
  return { ...programFromProfile(ref, p, fallbackMajor), id: `pool-${ref.country.toLowerCase()}-${slug(ref.name).slice(0, 48)}`, isCustom: false, pooled: true };
}
