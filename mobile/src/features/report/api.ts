import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import type { IeltsScores, SatScores, ScoreAnalysis, ScoreExam, ScoreRecord } from "@/lib/scores";
import type { Program } from "@/lib/types";
import { api, saveData, type Me } from "~/lib/data";

// Разбор своего результата IELTS/SAT — тот же запрос, что у сайта (app/(app)/mocks/report/page.tsx):
// POST /api/scores/analyze { exam, text, manual?, file?: { mime, base64 }, target? }
//   → { exam, kind: official | self, date, ielts? | sat?, analysis, note? }.
// Файл читается в память, копия из кеша телефона сразу удаляется; сервер его тоже не хранит — ИИ берёт только баллы и дату.
// Сохранённый результат — store.scores (до 40), как у сайта.

export type FileMime = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
export interface PickedFile { name: string; mime: FileMime; base64: string; bytes: number }
export interface Analysis { exam: ScoreExam; kind: "official" | "self"; date: string | null; ielts?: IeltsScores; sat?: SatScores; analysis: ScoreAnalysis; note?: string }

/** Лимит сервера: ~3 МБ файла в base64. */
const MAX_BASE64 = 4_200_000;

/** Тип по первым байтам (как сервер проверяет файлы заявок): PDF, JPEG, PNG, WEBP. */
export function mimeOf(base64: string): FileMime | null {
  if (base64.startsWith("JVBERi0")) return "application/pdf";
  if (base64.startsWith("/9j/")) return "image/jpeg";
  if (base64.startsWith("iVBORw0KGgo")) return "image/png";
  if (base64.startsWith("UklGR")) return "image/webp";
  return null;
}

function drop(uri?: string | null) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

export type PickError = "open" | "read" | "type" | "too_big";

/** Фото или скриншот из галереи: можно обрезать до баллов (имя и номер кандидата не нужны), сжимаем в JPEG. */
export async function pickImage(): Promise<{ file?: PickedFile; error?: PickError } | null> {
  let res: ImagePicker.ImagePickerResult;
  try {
    res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6, allowsEditing: true, base64: true, exif: false });
  } catch {
    return { error: "open" };
  }
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  drop(a.uri);
  const b64 = a.base64 ?? "";
  if (!b64) return { error: "read" };
  const mime = mimeOf(b64);
  if (!mime || mime === "application/pdf") return { error: "type" };
  if (b64.length > MAX_BASE64) return { error: "too_big" };
  return { file: { name: a.fileName || "result.jpg", mime, base64: b64, bytes: Math.round((b64.length * 3) / 4) } };
}

/** PDF или картинка из файлов телефона. */
export async function pickDocument(): Promise<{ file?: PickedFile; error?: PickError } | null> {
  let res: DocumentPicker.DocumentPickerResult;
  try {
    res = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"], copyToCacheDirectory: true, multiple: false });
  } catch {
    return { error: "open" };
  }
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (a.size && a.size > (MAX_BASE64 * 3) / 4) { drop(a.uri); return { error: "too_big" }; }
  let b64 = "";
  try {
    b64 = await new File(a.uri).base64();
  } catch {
    drop(a.uri);
    return { error: "read" };
  }
  drop(a.uri);
  const mime = mimeOf(b64);
  if (!mime) return { error: "type" };
  if (b64.length > MAX_BASE64) return { error: "too_big" };
  return { file: { name: a.name || "result.pdf", mime, base64: b64, bytes: Math.round((b64.length * 3) / 4) } };
}

export const PICK_ERROR: Record<PickError, string> = {
  open: "Не удалось открыть выбор файла.",
  read: "Не удалось прочитать файл. Попробуй другой.",
  type: "Подходит PDF или картинка: JPG, PNG, WEBP.",
  too_big: "Файл больше 3 МБ. Обрежь фото до баллов или сделай скриншот.",
};

export async function analyze(body: { exam: ScoreExam; text: string; manual: { ielts?: IeltsScores; sat?: SatScores }; file?: { mime: FileMime; base64: string }; target: { ielts: number | null; sat: number | null } }): Promise<Analysis> {
  let r: Response;
  try {
    r = await api("/api/scores/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Нет связи с сервером. Проверь интернет и попробуй ещё раз.");
  }
  const j = (await r.json().catch(() => null)) as (Analysis & { message?: string }) | null;
  if (!r.ok || !j?.analysis) throw new Error(j?.message ?? "Не получилось разобрать результат.");
  return j;
}

// ───── Данные ученика ─────

type Raw = Record<string, unknown>;
const raw = (me: Me | null): Raw => (me?.data as unknown as Raw | undefined) ?? {};

export function scoresOf(me: Me | null): ScoreRecord[] {
  const s = raw(me).scores;
  return Array.isArray(s) ? (s as ScoreRecord[]).filter((x) => x && typeof x.id === "string" && (x.exam === "ielts" || x.exam === "sat")) : [];
}

/** Цель — самые высокие требования среди программ «Моего списка» (как у сайта). */
export function targetOf(me: Me | null, programs: Program[]): { ielts: number | null; sat: number | null } {
  const ids = new Set(me?.data.myPrograms ?? []);
  const custom = Array.isArray(raw(me).customUnis) ? (raw(me).customUnis as Program[]) : [];
  const list = [...programs, ...custom].filter((p) => p && ids.has(p.id));
  const ie = list.map((p) => p.typical?.ielts ?? p.requirements?.minIelts).filter((x): x is number => typeof x === "number");
  const sa = list.map((p) => p.typical?.sat).filter((x): x is number => typeof x === "number");
  return { ielts: ie.length ? Math.max(...ie) : null, sat: sa.length ? Math.max(...sa) : null };
}

/** Сохранить в «Мои результаты»; по желанию — обновить IELTS или SAT в анкете. */
export function saveScore(rec: ScoreRecord, updateProfile: boolean): Promise<boolean> {
  return saveData((d) => {
    const scores = Array.isArray(d.scores) ? (d.scores as ScoreRecord[]) : [];
    const out: Raw = { ...d, scores: [...scores.filter((x) => x.id !== rec.id), rec].slice(-40) };
    const profile = d.profile as Raw | undefined;
    if (updateProfile && profile) {
      if (rec.exam === "ielts" && rec.ielts?.overall != null) out.profile = { ...profile, ielts: rec.ielts.overall };
      if (rec.exam === "sat" && rec.sat?.total != null) out.profile = { ...profile, sat: rec.sat.total };
    }
    return out;
  });
}

export function deleteScore(id: string): Promise<boolean> {
  return saveData((d) => ({ ...d, scores: (Array.isArray(d.scores) ? (d.scores as ScoreRecord[]) : []).filter((x) => x.id !== id) }));
}
