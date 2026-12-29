import { router } from "expo-router";
import type { GradesDraft } from "@/lib/gradesEdit";

// Вход в eMaktab/EMIS и загрузка оценок — нативный экран /profile/connect (ConnectScreen) вместо сайта внутри приложения.
// Открыть откуда угодно: openSchoolConnect("emaktab", { after: "save" }) — дневник, openSchoolConnect() — профиль.

export type ConnectMode = "emaktab" | "emis" | "file" | "text";
/**
 * save — как дневник сайта: оценки и дневник сразу в аккаунт, затем назад (только eMaktab/EMIS);
 * review — как профиль сайта: результат открывается в редакторе оценок (/profile/grades), ученик проверяет и сохраняет.
 */
export type ConnectAfter = "save" | "review";

export function openSchoolConnect(source?: ConnectMode, opts: { after?: ConnectAfter } = {}) {
  router.push({ pathname: "/profile/connect", params: { ...(source ? { source } : {}), after: opts.after ?? "review" } });
}

// Черновик оценок из импорта → редактор (/profile/grades). Только в памяти, пока редактор его не забрал: на диске не лежит.
let pending: GradesDraft | null = null;
export const putDraft = (d: GradesDraft) => { pending = d; };
export const peekDraft = (): GradesDraft | null => pending;
export const clearDraft = () => { pending = null; };

export { SchoolButtons } from "./marks";
