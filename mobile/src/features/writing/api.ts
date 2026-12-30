import AsyncStorage from "@react-native-async-storage/async-storage";
import { isPartial, scopeLabel, type MockScope } from "@/lib/mocks/scope";
import { writingHistoryFields } from "@/lib/writingRules";
import { api } from "~/lib/data";
import { refreshCoins } from "~/lib/coins";
import { buyItem } from "~/features/coins/api";
import { pushHistory } from "~/features/mocks/api";
import type { StoredWriting, TaskKey, WritingActive, WritingAttempt, WritingResult } from "./types";

// IELTS Writing — те же запросы, что у сайта (components/mock/MockRunner.tsx):
// POST /api/mocks/start { exam: "ielts", section: "writing", mode: "light", seen, device, profileId, scope }
//   → { token, attemptId, durationSec, writing: { task1, task2 }, taskIds };
// POST /api/mocks/writing { token, task1, task2 } → { attemptId, counts, minWords, ai, pro?, limit?, error?, task1?, task2? }.
// Без Pro оценка ИИ закрыта (pro: true) — тренировка с разбором по правилам; открыть одну оценку — за UniCoins (writing_ai).

export const MAX_CHARS: Record<TaskKey, number> = { task1: 8000, task2: 12000 };

export { goWriting } from "./nav";

/** Параметры адреса: часть мока (одно задание) — как ?part=task&n=1 у сайта. */
export const writingParams = (s: MockScope): Record<string, string> => (s.kind === "task" ? { part: "task", n: String(s.n) } : {});

export class WritingError extends Error {
  constructor(public code: "network" | "rate" | "start" | "closed" | "submit", message: string) {
    super(message);
  }
}

export async function startWriting(scope: MockScope, seen: string[], profileId: string | null, full: string | null = null): Promise<WritingAttempt> {
  let res: Response;
  try {
    res = await api("/api/mocks/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        exam: "ielts", section: "writing", mode: "light", seen, device: { telegram: false, coarse: true }, profileId,
        scope: scope.kind === "task" ? { part: "task", topic: null, n: scope.n } : null,
        // Секция полного IELTS: сервер пишет ID полного мока в попытку.
        ...(full ? { full } : {}),
      }),
    });
  } catch {
    throw new WritingError("network", "Нет связи с сервером. Проверь интернет и попробуй ещё раз.");
  }
  if (res.status === 429) throw new WritingError("rate", "Слишком много попыток подряд. Подожди минуту и начни снова.");
  const j = (await res.json().catch(() => null)) as Partial<WritingAttempt> | null;
  if (!res.ok || !j?.token || !j.attemptId || !j.writing?.task1 || !j.writing?.task2) throw new WritingError("start", "Не удалось получить задания. Попробуй ещё раз.");
  return { token: j.token, attemptId: j.attemptId, durationSec: j.durationSec ?? 3600, writing: j.writing, taskIds: Array.isArray(j.taskIds) ? j.taskIds : [] };
}

/** Сдать работу на оценку. Тексты обрезаются до лимита сервера, иначе он отклонит запрос целиком. */
export async function evaluateWriting(token: string, essays: Record<TaskKey, string>): Promise<WritingResult> {
  let res: Response;
  try {
    res = await api("/api/mocks/writing", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, task1: essays.task1.slice(0, MAX_CHARS.task1), task2: essays.task2.slice(0, MAX_CHARS.task2) }),
    });
  } catch {
    throw new WritingError("network", "Не удалось отправить работу. Проверь интернет — тексты сохранены.");
  }
  const j = (await res.json().catch(() => null)) as (WritingResult & { error?: string }) | null;
  if (res.status === 409) throw new WritingError("closed", "Эта попытка уже закрыта. Тексты сохранены на телефоне — начни новую попытку.");
  if (!res.ok || !j?.attemptId || !j.counts) throw new WritingError("submit", "Не удалось отправить работу. Попробуй ещё раз — тексты сохранены.");
  return j;
}

/** Одна оценка ИИ за UniCoins: покупка тратится сервером на следующей проверке Writing. */
export async function buyWritingCheck(): Promise<{ ok: boolean; message?: string }> {
  const r = await buyItem("writing_ai");
  void refreshCoins();
  return r;
}

/** Поля истории: полный Writing — band (Task 2 весит вдвое больше), одно задание — часть и уровень. */
export const historyFields = (s: StoredWriting) => writingHistoryFields([s.result.task1, s.result.task2], isPartial(s.scope) ? scopeLabel(s.scope) : null);

/** История в аккаунте — как pushHistory у сайта; full — секция полного IELTS. */
export function recordHistory(s: StoredWriting, full?: string | null): Promise<boolean> {
  return pushHistory(
    { attemptId: s.result.attemptId, exam: "ielts", section: "writing", mode: "light", status: "completed", finishedAt: s.finishedAt, ...historyFields(s), ...(full ? { fullId: full } : {}) },
    s.taskIds,
  );
}

// ───── На телефоне ─────
// Ключи с «uh-mock-» удаляются при выходе из аккаунта (clearData в ~/lib/data).

const ACTIVE = "uh-mock-writing-active-v1";
const RESULT = "uh-mock-writing:";
const INDEX = "uh-mock-writing-index";
const KEEP = 30;

export async function loadWritingActive(): Promise<WritingActive | null> {
  try {
    const a = JSON.parse((await AsyncStorage.getItem(ACTIVE)) || "null") as WritingActive | null;
    return a && a.v === 1 && a.att?.token && a.att.writing ? a : null;
  } catch {
    return null;
  }
}
export async function saveWritingActive(a: WritingActive | null) {
  try {
    if (a) await AsyncStorage.setItem(ACTIVE, JSON.stringify(a));
    else await AsyncStorage.removeItem(ACTIVE);
  } catch {}
}

export async function saveWriting(s: StoredWriting) {
  try {
    const id = s.result.attemptId;
    await AsyncStorage.setItem(RESULT + id, JSON.stringify(s));
    const idx = JSON.parse((await AsyncStorage.getItem(INDEX)) || "[]") as string[];
    const next = [...idx.filter((x) => x !== id), id];
    const drop = next.slice(0, Math.max(0, next.length - KEEP));
    if (drop.length) await AsyncStorage.multiRemove(drop.map((x) => RESULT + x));
    await AsyncStorage.setItem(INDEX, JSON.stringify(next.slice(-KEEP)));
  } catch {}
}
export async function loadWriting(id: string): Promise<StoredWriting | null> {
  try {
    const s = JSON.parse((await AsyncStorage.getItem(RESULT + id)) || "null") as StoredWriting | null;
    return s && s.v === 1 && s.result?.attemptId ? s : null;
  } catch {
    return null;
  }
}
