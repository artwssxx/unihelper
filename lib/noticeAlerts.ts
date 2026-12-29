// Какие уведомления аккаунта показать в шторке телефона: приложение раз в ~30 минут в фоне спрашивает
// GET /api/notifications и показывает только то, что пришло после прошлого просмотра (в фоне или на экране).
// Чистая функция с тестами (lib/noticeAlerts.test.ts); хранение состояния и показ — mobile/src/lib/noticeTask.ts.

export type AlertNotice = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };
/** since — время самого нового уведомления, которое уже видели; known — их id (уведомления с одинаковым временем). */
export type AlertState = { since: string | null; known: string[] };

export const ALERT_MAX = 3;
const KNOWN_MAX = 100;
const time = (s: string | null | undefined) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : 0;
};

/**
 * Новые непрочитанные уведомления (старые — первыми, до ALERT_MAX), сколько осталось сверх и следующее состояние.
 * Первый запуск (since = null) ничего не показывает: уведомления, пришедшие до установки, ученик увидит в приложении.
 */
export function pickAlerts(items: AlertNotice[], state: AlertState): { show: AlertNotice[]; more: number; next: AlertState } {
  const newest = items.reduce((m, n) => Math.max(m, time(n.created_at)), time(state.since));
  const next: AlertState = {
    since: newest ? new Date(newest).toISOString() : state.since,
    known: [...new Set([...items.map((n) => n.id), ...state.known])].slice(0, KNOWN_MAX),
  };
  if (state.since == null) return { show: [], more: 0, next };
  const since = time(state.since);
  const known = new Set(state.known);
  const fresh = items
    .filter((n) => !n.read_at && !known.has(n.id) && time(n.created_at) >= since)
    .sort((a, b) => time(a.created_at) - time(b.created_at));
  const show = fresh.slice(-ALERT_MAX);
  return { show, more: fresh.length - show.length, next };
}

/** Состояние после просмотра списка в приложении: всё, что на экране, уже видели — в шторку не повторяем. */
export const seenAlerts = (items: AlertNotice[], state: AlertState): AlertState =>
  pickAlerts(items, { since: state.since ?? new Date(0).toISOString(), known: state.known }).next;
