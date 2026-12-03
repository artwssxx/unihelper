// Черновик факта каталога (catalog_facts, миграция 0027) из разбора выгрузки и его проверка перед записью.
// Поля — только из словаря lib/catalogFacts.ts; доли — 0..1; деньги — число и валюта в unit; цитата — не длиннее 250 символов.

import { FACT_FIELDS, isFactField, type FactField } from "@/lib/catalogFacts";

export interface FactDraft {
  field: FactField;
  value: unknown;
  unit?: string | null;
  as_of?: string | null;
  source_url?: string | null;
  excerpt?: string | null;
  note?: string | null;
  /** «unverified» — значение без первоисточника (по умолчанию в базе verified). */
  verification_status?: "unverified";
}

export const EXCERPT_MAX = 250;

/** Цитата для поля excerpt: пробелы схлопнуты, не длиннее 250 символов. */
export function excerptOf(s: string | null | undefined): string | null {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.length <= EXCERPT_MAX ? t : t.slice(0, EXCERPT_MAX - 1).trimEnd() + "…";
}

/** Что не так с фактом (пусто — можно писать). */
export function factProblems(f: FactDraft): string[] {
  const out: string[] = [];
  if (!isFactField(f.field)) return [`поле ${String(f.field)} не из словаря`];
  const kind = FACT_FIELDS[f.field].kind;
  const v = f.value;
  if (v == null || v === "") out.push("пустое значение");
  else if (kind === "share" && !(typeof v === "number" && v >= 0 && v <= 1)) out.push("доля вне 0..1");
  else if ((kind === "int" || kind === "year") && !(typeof v === "number" && Number.isInteger(v) && v >= 0)) out.push("нужно целое число");
  else if (kind === "money" && !(typeof v === "number" && v >= 0)) out.push("нужна сумма");
  else if (kind === "text" && typeof v !== "string") out.push("нужен текст");
  else if (kind === "range_money" && !(typeof v === "number" || (typeof v === "object" && v && ("min" in v || "max" in v)))) out.push("нужна сумма или { min, max }");
  if ((kind === "money" || kind === "range_money") && !(f.unit && /^[A-Z]{3}$/.test(f.unit))) out.push("нет валюты ISO в unit");
  if (f.excerpt && f.excerpt.length > EXCERPT_MAX) out.push("цитата длиннее 250 символов");
  if (f.source_url && !/^https?:\/\//.test(f.source_url)) out.push("ссылка источника не http(s)");
  return out;
}

/** Строка для upsertFacts. */
export function factRow(entityType: "institution" | "program" | "country", entityId: string, sourceId: string, f: FactDraft): Record<string, unknown> {
  const row: Record<string, unknown> = {
    entity_type: entityType, entity_id: entityId, source_id: sourceId, field: f.field, value: f.value,
    unit: f.unit ?? null, as_of: f.as_of ?? null, source_url: f.source_url ?? null, excerpt: f.excerpt ?? null, note: f.note ?? null,
  };
  if (f.verification_status) row.verification_status = f.verification_status;
  return row;
}

/**
 * Пачки с одинаковым набором колонок. supabase-js при upsert массива берёт объединение ключей, а недостающие
 * отправляет как NULL — строка без verification_status рядом со строкой с ним нарушила бы NOT NULL.
 */
export function sameKeyBatches(rows: Record<string, unknown>[]): Record<string, unknown>[][] {
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const r of rows) {
    const k = Object.keys(r).sort().join(",");
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  return [...groups.values()];
}
