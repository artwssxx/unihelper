// Файлы на проверку (сертификат IELTS/SAT, фото табеля) вне браузера: тип по первым байтам, лимиты сервера,
// base64 без пакетов, итог автопроверки сертификата и запись балла в данные аккаунта — как у сайта
// (components/quiz/CertificateUpload.tsx + lib/readFile.ts). Сам файл нигде не сохраняется: в аккаунт идут только баллы и дата.
// Чистые функции без сети, с тестами.

import { sniffType } from "./eventForms";
import { certificateCheck, type CertCheck, type IeltsScores, type SatScores, type ScoreAnalysis, type ScoreExam, type ScoreRecord } from "./scores";
import type { Profile } from "./types";

export type UploadMime = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
export type UploadFile = { mime: UploadMime; base64: string };

/** Файл до 8 МБ; в base64 сервер принимает до 4,2 млн символов (~3 МБ файла). */
export const UPLOAD_LIMITS = { maxBytes: 8_000_000, maxBase64: 4_200_000 } as const;

export const UPLOAD_ERROR: Record<"type" | "too_big" | "empty" | "read", string> = {
  type: "Подойдёт фото, скриншот (JPG, PNG, WEBP) или PDF.",
  too_big: "Файл больше 3 МБ — сделай скриншот или фото поменьше.",
  empty: "Файл пустой — выбери другой.",
  read: "Не получилось прочитать файл. Попробуй ещё раз или выбери другой.",
};

const ABC = Uint8Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", (ch) => ch.charCodeAt(0));
const PAD = 61; // «=»

/** base64 из байтов (стандартный алфавит, с «=»). Без btoa — работает одинаково в браузере, Node и Hermes;
 *  коды символов пишутся в буфер, строка собирается кусками (3 МБ — доли секунды). */
export function bytesToBase64(bytes: Uint8Array): string {
  const n = bytes.length;
  const out = new Uint8Array(Math.ceil(n / 3) * 4);
  let o = 0;
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0;
    const x = (a << 16) | (b << 8) | c;
    out[o++] = ABC[(x >> 18) & 63];
    out[o++] = ABC[(x >> 12) & 63];
    out[o++] = i + 1 < n ? ABC[(x >> 6) & 63] : PAD;
    out[o++] = i + 2 < n ? ABC[x & 63] : PAD;
  }
  const parts: string[] = [];
  for (let i = 0; i < out.length; i += 0x2000) parts.push(String.fromCharCode.apply(null, out.subarray(i, i + 0x2000) as unknown as number[]));
  return parts.join("");
}

/** Длина base64 для n байт. */
export const base64Length = (n: number) => Math.ceil(n / 3) * 4;

/** Проверить файл как сервер: тип по первым байтам, размер; ок — тело для запроса { mime, base64 }. */
export function prepareUpload(bytes: Uint8Array): { ok: true; file: UploadFile } | { ok: false; error: keyof typeof UPLOAD_ERROR } {
  if (!bytes.byteLength) return { ok: false, error: "empty" };
  if (bytes.byteLength > UPLOAD_LIMITS.maxBytes || base64Length(bytes.byteLength) > UPLOAD_LIMITS.maxBase64) return { ok: false, error: "too_big" };
  const mime = sniffType(bytes);
  if (!mime) return { ok: false, error: "type" };
  return { ok: true, file: { mime, base64: bytesToBase64(bytes) } };
}

// ── Сертификат IELTS / SAT ──

/** Ответ POST /api/scores/analyze. */
export type AnalyzeReply = {
  exam?: ScoreExam;
  kind?: "official" | "self";
  date?: string | null;
  ielts?: IeltsScores;
  sat?: SatScores;
  analysis?: ScoreAnalysis;
  message?: string;
  note?: string;
};

export type CertOutcome = {
  check: CertCheck & { date: string | null };
  /** Подтверждено сертификатом: официальный отчёт без замечаний. */
  official: boolean;
  /** Запись в историю результатов (store.scores), если балл найден. */
  record: ScoreRecord | null;
  /** Замечание сервера (например, «распознано не полностью»). */
  note: string | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Итог проверки — как CertificateUpload сайта: балл, статус, замечания; ИИ не ответил — балла нет не из-за файла. */
export function certificateOutcome(exam: ScoreExam, j: AnalyzeReply, opts: { now?: Date; id?: string } = {}): CertOutcome {
  const now = opts.now ?? new Date();
  const kind = j.kind === "official" ? "official" : "self";
  const date = typeof j.date === "string" && DATE.test(j.date) ? j.date : null;
  const c = certificateCheck({ exam, kind, date, ielts: j.ielts, sat: j.sat }, now);
  if (c.score == null && !j.analysis?.ai) c.notes = ["Распознавание сейчас перегружено и не прочитало файл. Попробуй через минуту или введи балл вручную."];
  const record: ScoreRecord | null = c.score == null ? null : {
    id: opts.id ?? Math.random().toString(36).slice(2, 10),
    exam,
    date: date ?? isoDay(now),
    kind,
    source: "file",
    ...(exam === "ielts" ? { ielts: j.ielts } : { sat: j.sat }),
    ...(j.analysis ? { analysis: j.analysis } : {}),
  };
  return { check: { ...c, date }, official: kind === "official" && c.status === "verified", record, note: typeof j.note === "string" && j.note.trim() ? j.note.trim() : null };
}

/** Записать результат в данные аккаунта: балл в анкету, отметку «подтверждено сертификатом», запись в историю (до 40). */
export function applyCertificate(data: Record<string, unknown>, exam: ScoreExam, o: CertOutcome): Record<string, unknown> {
  const p = data.profile && typeof data.profile === "object" ? (data.profile as Profile) : null;
  if (!p || o.check.score == null) return data;
  const scores = Array.isArray(data.scores) ? (data.scores as ScoreRecord[]) : [];
  return {
    ...data,
    profile: { ...p, [exam]: o.check.score, testProof: { ...(p.testProof ?? {}), [exam]: { official: o.official, date: o.check.date } } },
    ...(o.record ? { scores: [...scores, o.record].slice(-40) } : {}),
  };
}
