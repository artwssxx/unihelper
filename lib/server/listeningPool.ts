import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { registerQuestions } from "@/lib/mocks/engine";
import { procListeningTest, procSeed } from "@/lib/mocks/bank/listeningProc";
import { transcriptOf, type ListeningTest, type ListeningTranscript } from "@/lib/mocks/listening";
import type { Question } from "@/lib/mocks/types";
import { supabaseAdmin } from "./supabase";

// Тесты IELTS Listening с записью: таблица mock_listening_tests (миграция 0053) + аудио в хранилище «listening».
// Тесты собирает scripts/listening/build.mts (ИИ пишет сценарий и вопросы, второй проход ИИ решает их по тексту
// записи, остаются совпавшие; TTS — speak() в lib/server/llm.ts). Ученик получает самый свежий тест, которого ещё
// не видел. Нет тестов — процедурный тест без записи (lib/mocks/bank/listeningProc), его озвучивает браузер.
// Разработка: LISTENING_LOCAL_DIR=.listening/tests — тесты из локальных файлов сборщика (без базы и хранилища).

export const LISTENING_BUCKET = "listening";
const ID = /^lt-([a-z0-9]{6,16})-(?:q\d{1,2}|p[1-4])$/;

const TESTS = new Map<string, ListeningTest>();
function remember(t: ListeningTest) {
  if (TESTS.size > 100) TESTS.clear();
  TESTS.set(t.id, t);
  registerQuestions(t.questions);
}

/** Локальные тесты сборщика — только при разработке (в production не читаются). */
function localTests(): ListeningTest[] {
  const dir = process.env.LISTENING_LOCAL_DIR;
  if (!dir || process.env.NODE_ENV === "production") return [];
  try {
    return readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as ListeningTest);
  } catch {
    return [];
  }
}

/** В базе ID теста без префикса «lt-» (как у mock_reading_tests). */
type Row = { id: string; title: string; parts: ListeningTest["parts"]; questions: Question[]; source: ListeningTest["source"] };
const fromRow = (r: Row): ListeningTest => ({ id: `lt-${r.id}`, title: r.title, parts: r.parts, questions: r.questions, source: r.source });

/** Публичный адрес записи: путь в хранилище → URL Supabase Storage; локальный путь («/…») — как есть. */
export function audioUrl(path: string): string {
  if (/^(https?:)?\//.test(path)) return path;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${LISTENING_BUCKET}/${path}`;
}

/** Тест для попытки: самый свежий с записью, которого ученик ещё не видел; null — таких нет. */
export async function pickListeningTest(seen: Set<string>): Promise<ListeningTest | null> {
  const fresh = (t: ListeningTest) => t.parts.every((p) => p.audio) && !t.questions.some((q) => seen.has(q.id));
  const local = localTests().filter(fresh);
  if (local.length) {
    remember(local[0]);
    return local[0];
  }
  const db = supabaseAdmin();
  if (!db) return null;
  const { data } = await db.from("mock_listening_tests").select("id,title,parts,questions,source").in("status", ["auto", "verified"]).order("created_at", { ascending: false }).limit(40);
  const t = ((data ?? []) as Row[]).map(fromRow).find(fresh) ?? null;
  if (t) remember(t);
  return t;
}

/** Тест по ID теста, части или вопроса: процедурный — по сиду, остальные — из памяти, локальных файлов или базы. */
export async function listeningTest(anyId: string): Promise<ListeningTest | null> {
  const seed = procSeed(anyId);
  if (seed != null) return procListeningTest(seed);
  const m = anyId.match(ID) ?? anyId.match(/^lt-([a-z0-9]{6,16})$/);
  if (!m) return null;
  const id = `lt-${m[1]}`;
  const hit = TESTS.get(id) ?? localTests().find((t) => t.id === id);
  if (hit) {
    remember(hit);
    return hit;
  }
  const db = supabaseAdmin();
  if (!db) return null;
  const { data } = await db.from("mock_listening_tests").select("id,title,parts,questions,source").eq("id", m[1]).maybeSingle();
  if (!data) return null;
  const t = fromRow(data as Row);
  remember(t);
  return t;
}

/** Перед проверкой ответов: подгрузить вопросы тестов с записью (на другом сервере кэша может не быть). */
export async function ensureListening(ids: string[]): Promise<void> {
  const tests = [...new Set(ids.filter((x) => x.startsWith("lt-")).map((x) => x.replace(/-(q\d{1,2}|p[1-4])$/, "")))];
  await Promise.all(tests.map((t) => listeningTest(t).catch(() => null)));
}

/** Текст записи частей, из которых были вопросы попытки, — только для разбора после сдачи. */
export async function listeningTranscripts(qids: string[]): Promise<ListeningTranscript[]> {
  if (!qids.length) return [];
  const t = await listeningTest(qids[0]).catch(() => null);
  if (!t) return [];
  const used = new Set(t.questions.filter((q) => qids.includes(q.id)).map((q) => q.passageId));
  return t.parts.filter((p) => used.has(p.id)).map((p) => transcriptOf(p, t.questions));
}

/** Сохранить готовый тест (сборщик, флаг --upload): upsert по ID, статус auto — только когда у всех частей есть запись. */
export async function saveListeningTest(t: ListeningTest, checks: unknown): Promise<{ ok: boolean; error?: string }> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "no_database" };
  const ready = t.parts.length === 4 && t.parts.every((p) => p.audio);
  const id = t.id.replace(/^lt-/, "");
  const { error } = await db.from("mock_listening_tests").upsert({
    id, title: t.title.slice(0, 300), parts: t.parts, questions: t.questions, source: t.source, checks,
    status: ready ? "auto" : "draft", duration_sec: Math.round(t.parts.reduce((s, p) => s + (p.audio?.durationSec ?? 0), 0)),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}
