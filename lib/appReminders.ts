// Напоминания приложения для телефона (локальные, без сервера): что и когда запланировать.
// Чистая функция с тестами (lib/appReminders.test.ts); приложение пересчитывает план при каждом открытии.
// Время — по Ташкенту (UTC+5, без перехода на летнее время).

/** notices — ответы организаторов и другие уведомления аккаунта в шторке (фоновая проверка, mobile/src/lib/noticeTask.ts). */
export type ReminderSettings = { events: boolean; streak: boolean; plan: boolean; notices: boolean; hour: number };
export const DEFAULT_REMINDERS: ReminderSettings = { events: true, streak: true, plan: true, notices: true, hour: 19 };
export type Reminder = { id: string; at: number; title: string; body: string; url: string };

type Ev = { id: string; title: string; startsAt: string; noTime?: boolean; location?: string };
type Step = { id: string; title: string; due: string };

const TZ = 5 * 3600_000;
const DAY = 86400_000;
/** Полночь (UTC-метка) того дня по Ташкенту, в который попадает t. */
const tashMidnight = (t: number) => Math.floor((t + TZ) / DAY) * DAY - TZ;
const at = (dayStart: number, hour: number, min = 0) => dayStart + hour * 3600_000 + min * 60_000;
const hm = (t: number) => new Date(t + TZ).toISOString().slice(11, 16);

export function planReminders(o: {
  now: number; settings: ReminderSettings; events: Ev[]; registered: string[];
  checkedInToday: boolean; streak: number; steps: Step[]; max?: number;
}): Reminder[] {
  const out: Reminder[] = [];
  const later = (t: number) => t > o.now + 60_000;
  const reg = new Set(o.registered);

  if (o.settings.events) {
    for (const e of o.events) {
      if (!reg.has(e.id) || !e.startsAt) continue;
      const start = Date.parse(e.startsAt);
      if (!Number.isFinite(start) || start < o.now) continue;
      const eve = at(tashMidnight(start) - DAY, 18);
      const where = e.location ? ` · ${e.location}` : "";
      if (later(eve)) out.push({ id: `ev-${e.id}-eve`, at: eve, title: `Завтра: ${e.title}`, body: e.noTime ? `Ивент завтра${where}` : `Начало в ${hm(start)}${where}`, url: `/event/${e.id}` });
      const hour = start - 3600_000;
      if (!e.noTime && later(hour)) out.push({ id: `ev-${e.id}-1h`, at: hour, title: `Через час: ${e.title}`, body: `Начало в ${hm(start)}${where}`, url: `/event/${e.id}` });
    }
  }

  if (o.settings.streak) {
    const today = tashMidnight(o.now);
    for (let d = 0; d < 7; d++) {
      if (d === 0 && o.checkedInToday) continue;
      const t = at(today + d * DAY, o.settings.hour);
      if (!later(t)) continue;
      const s = d === 0 ? o.streak : o.streak + d;
      out.push({
        id: `streak-${d}`, at: t,
        title: s >= 2 ? `Серия ${s} дн. — не прерывай` : "Загляни в UniHelper",
        body: "Отметься сегодня: монеты за вход и серия UniCoins.", url: "/coins",
      });
    }
  }

  if (o.settings.plan) {
    const soon = o.steps.filter((s) => { const d = Date.parse(s.due); return Number.isFinite(d) && d <= o.now + 45 * DAY; });
    if (soon.length) {
      let monday = tashMidnight(o.now);
      while (new Date(monday + TZ).getUTCDay() !== 1 || !later(at(monday, 10))) monday += DAY;
      for (let w = 0; w < 3; w++) {
        const s = soon[w % soon.length];
        out.push({ id: `plan-${w}`, at: at(monday + w * 7 * DAY, 10), title: "План на неделю", body: soon.length > 1 ? `${s.title} — и ещё ${soon.length - 1}` : s.title, url: "/plan" });
      }
    }
  }

  return out.sort((a, b) => a.at - b.at).slice(0, o.max ?? 40);
}
