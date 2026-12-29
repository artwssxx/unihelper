// Напоминания приложения для телефона (локальные, без сервера): что и когда запланировать.
// Чистая функция с тестами (lib/appReminders.test.ts); приложение пересчитывает план при каждом открытии.
// Время — по Ташкенту (UTC+5, без перехода на летнее время).

/** notices — ответы организаторов и другие уведомления аккаунта в шторке (фоновая проверка, mobile/src/lib/noticeTask.ts);
 *  cards — карточки и ошибки на повторение в их день (интервалы FSRS работают, только если повторять вовремя). */
export type ReminderSettings = { events: boolean; streak: boolean; plan: boolean; notices: boolean; cards: boolean; hour: number };
export const DEFAULT_REMINDERS: ReminderSettings = { events: true, streak: true, plan: true, notices: true, cards: true, hour: 19 };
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
  /** Сроки повторения (dueAt): флеш-карточки и ошибки моков; reviewedToday — сегодня уже повторял. */
  due?: { flash: string[]; mistakes: string[]; reviewedToday?: boolean };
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

  // Повторение: за час до вечернего напоминания, в те дни (до недели вперёд), когда к концу дня что-то ждёт.
  if (o.settings.cards && o.due) {
    const flash = o.due.flash.map(Date.parse).filter(Number.isFinite);
    const mist = o.due.mistakes.map(Date.parse).filter(Number.isFinite);
    const today = tashMidnight(o.now);
    for (let d = 0; d < 7; d++) {
      if (d === 0 && o.due.reviewedToday) continue;
      const t = at(today + d * DAY, Math.max(o.settings.hour - 1, 0));
      if (!later(t)) continue;
      const end = today + (d + 1) * DAY;
      const f = flash.filter((x) => x < end).length, m = mist.filter((x) => x < end).length;
      if (!f && !m) continue;
      out.push({
        id: `cards-${d}`, at: t, title: `На повторение: ${f + m}`,
        body: f && m ? `Карточки — ${f}, ошибки из моков — ${m}. Пять минут сегодня — и интервалы сработают.` : "Пять минут сегодня — и интервалы сработают: повторять лучше в свой день.",
        url: f >= m ? "/flashcards" : "/review",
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
