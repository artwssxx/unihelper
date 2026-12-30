// Хард-режим в приложении UniHelper (телефон). Вместо полного экрана браузера — «приложение на переднем плане»:
// ушёл из приложения (домой, в другое приложение, звонок принят) — попытка прервана; шторку уведомлений
// можно задеть случайно, поэтому короткий уход (до BLUR_GRACE_MS) прощается. Таймер — по сроку сервера (deadlineAt),
// паузы нет. Чистые функции без React Native — с тестами; приложение исполняет (mobile/src/app/mocks/run.tsx).

import type { MockScope } from "./scope";

/** Причины прерывания — те же коды, что у сайта (attempt_events.type): так их понимает /api/mocks/event. */
export type AppViolation = "tab_hidden" | "blur" | "unload";

/** Шторка уведомлений или системное окно поверх — столько можно, не прерывая попытку. */
export const BLUR_GRACE_MS = 2000;

/**
 * Хард — только полный мок SAT Math, SAT Reading & Writing, IELTS Reading или IELTS Listening (части — лёгкий режим,
 * как на сайте). Listening в хард-режиме — только тест с записью: она звучит один раз, без паузы и перемотки.
 */
export function appHardAllowed(section: string, scope: Pick<MockScope, "kind">): boolean {
  return scope.kind === "full" && (section === "math" || section === "rw" || section === "reading" || section === "listening");
}

/** Секунды до конца по сроку сервера с поправкой на часы телефона: serverNow пришёл вместе с попыткой в момент receivedAt. */
export function hardRemaining(deadlineAt: number | null | undefined, serverNow: number, receivedAt: number, now: number): number {
  if (!deadlineAt) return 0;
  const skew = serverNow - receivedAt; // на сколько часы сервера впереди телефона
  return Math.max(0, (deadlineAt - (now + skew)) / 1000);
}

export type AppEvent = "active" | "background" | "inactive" | "blur" | "focus";
export interface GuardState { awayAt: number | null }

/** Что делать с событием состояния приложения во время хард-попытки. */
export function appGuard(st: GuardState, ev: AppEvent, now: number): { state: GuardState; violation: AppViolation | null } {
  if (ev === "background") return { state: { awayAt: null }, violation: "tab_hidden" };
  // iOS: «inactive» — пункт управления, входящий звонок; Android: «blur» — шторка, системное окно.
  if (ev === "inactive" || ev === "blur") return { state: { awayAt: st.awayAt ?? now }, violation: null };
  // Вернулся: короткий уход прощаем, долгий — прерывание.
  if (st.awayAt != null && now - st.awayAt > BLUR_GRACE_MS) return { state: { awayAt: null }, violation: "blur" };
  return { state: { awayAt: null }, violation: null };
}

/** Тексты причин для экрана «Попытка прервана». */
export const APP_VIOLATION_TEXT: Record<AppViolation, string> = {
  tab_hidden: "Ты вышел из приложения или открыл другое.",
  blur: "Поверх теста надолго открылась шторка уведомлений или другое окно.",
  unload: "Попытку закрыли до конца — или приложение перезапустилось.",
};
