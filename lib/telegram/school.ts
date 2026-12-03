// Дневник в боте: расписание, домашка, GPA и вечернее напоминание об уроках на завтра. Чистые функции — без сети и базы.
// Кнопки: sc:d:<сдвиг дней> — расписание (0 — сегодня, 1 — завтра), sc:hw — домашка, sc:gpa — оценки, sc:r:on|off — напоминание.

import { dayLessons, gpaLabel, shiftIso, upcomingHomework, type Diary, type DiaryLesson } from "@/lib/diary";
import { fmtNum } from "@/lib/format";
import { tashToday } from "@/lib/eventWhen";
import { appUrl, escapeHtml, type InlineButton, type Keyboard } from "./bot";

const WEEKDAY = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const MONTH = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** «Завтра, 4 декабря (пятница)». */
export function dayTitle(date: string, today: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const wd = WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const rel = date === today ? "Сегодня" : date === shiftIso(today, 1) ? "Завтра" : date === shiftIso(today, -1) ? "Вчера" : null;
  const label = `${d} ${MONTH[m - 1]} (${wd})`;
  return rel ? `${rel}, ${label}` : label[0].toUpperCase() + label.slice(1);
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Строка урока: «1. 08:30–09:15 Математика · каб. 12» + домашка и оценки строкой ниже. */
export function lessonLines(l: DiaryLesson, withHomework = true): string[] {
  const time = l.start ? `${l.start}${l.end ? `–${l.end}` : ""} ` : "";
  const head = `${l.n != null ? `${l.n}. ` : "• "}${time}<b>${escapeHtml(l.subject)}</b>${l.room ? ` · каб. ${escapeHtml(l.room)}` : ""}${l.kind ? ` · ${escapeHtml(l.kind)}` : ""}`;
  const out = [head];
  if (withHomework && (l.homework || l.homeworkUrl)) out.push(`    ДЗ: ${escapeHtml(clip(l.homework ?? "по ссылке в дневнике", 300))}`);
  if (l.marks.length) out.push(`    Оценки: ${l.marks.join(", ")}`);
  if (l.absent) out.push("    Отмечен пропуск");
  return out;
}

const updated = (d: Diary) => {
  const t = new Date(Date.parse(d.fetchedAt) + 5 * 3600_000).toISOString();
  return `${+t.slice(8, 10)} ${MONTH[+t.slice(5, 7) - 1]} в ${t.slice(11, 16)}`;
};
const source = (d: Diary) => (d.source === "emis" ? "EMIS" : "eMaktab");

/** Расписание на день: уроки, домашка; дня нет в снимке — обычное расписание этого дня недели. */
export function scheduleMessage(diary: Diary, offset: number, site: string, now = new Date()): { text: string; keyboard: Keyboard } {
  const today = tashToday(now);
  const date = shiftIso(today, offset);
  const { lessons, projected } = dayLessons(diary, date);
  const lines = [`<b>${dayTitle(date, today)}</b>`, ""];
  if (!lessons.length) lines.push("Уроков нет.");
  else lessons.forEach((l) => lines.push(...lessonLines(l)));
  if (projected) lines.push("", "Этого дня ещё нет в дневнике — показываю обычное расписание этого дня недели, без домашки.");
  lines.push("", `${source(diary)}, данные на ${updated(diary)}.`);
  const nav: InlineButton[] = [
    ...(offset !== 0 ? [{ text: "Сегодня", callback_data: "sc:d:0" }] : []),
    ...(offset !== 1 ? [{ text: "Завтра", callback_data: "sc:d:1" }] : []),
    { text: offset >= 1 ? "Следующий день" : "Послезавтра", callback_data: `sc:d:${Math.max(offset + 1, 2)}` },
  ];
  return {
    text: lines.join("\n"),
    keyboard: { inline_keyboard: [nav, [{ text: "Домашка", callback_data: "sc:hw" }, { text: "Оценки и GPA", callback_data: "sc:gpa" }], [{ text: "Открыть дневник", web_app: { url: appUrl(site, "/diary") } }]] },
  };
}

/** Домашка с сегодняшнего дня (и вчерашняя — вдруг не сделал), по датам. */
export function homeworkMessage(diary: Diary, site: string, now = new Date()): { text: string; keyboard: Keyboard } {
  const today = tashToday(now);
  const items = upcomingHomework(diary, today, 15);
  const lines = ["<b>Домашние задания</b>", ""];
  if (!items.length) lines.push("В дневнике нет заданий на ближайшие дни.");
  let last = "";
  for (const h of items) {
    if (h.date !== last) {
      lines.push(`${last ? "\n" : ""}<b>${dayTitle(h.date, today)}</b>`);
      last = h.date;
    }
    lines.push(`• ${escapeHtml(h.subject)}: ${escapeHtml(clip(h.text ?? "по ссылке в дневнике", 300))}`);
  }
  lines.push("", `${source(diary)}, данные на ${updated(diary)}.`);
  return { text: lines.join("\n"), keyboard: { inline_keyboard: [[{ text: "Расписание на завтра", callback_data: "sc:d:1" }], [{ text: "Открыть дневник", web_app: { url: appUrl(site, "/diary") } }]] } };
}

/** GPA по оценкам анкеты и оценки по предметам из дневника: сначала слабые. */
export function gpaMessage(diary: Diary | null, gpa100: number | null, site: string): { text: string; keyboard: Keyboard } {
  const lines = ["<b>Оценки и GPA</b>", ""];
  if (gpa100 != null) {
    const g = gpaLabel(gpa100);
    lines.push(`GPA: <b>${fmtNum(Math.round(gpa100))} из 100</b> — ${g.label}: ${g.hint}.`);
  } else lines.push("GPA пока не посчитан — добавь оценки в профиле.");
  const subj = (diary?.subjects ?? []).filter((s) => typeof s.grade === "number").sort((a, b) => (a.grade as number) - (b.grade as number));
  if (subj.length) {
    const avg = subj.reduce((a, s) => a + (s.grade as number), 0) / subj.length;
    lines.push(`Средняя по дневнику: <b>${fmtNum(Math.round(avg * 100) / 100)}</b> (${subj.length} предм.)`, "");
    for (const s of subj.slice(0, 20)) lines.push(`${(s.grade as number) < 4 ? "• <b>подтянуть:</b> " : "• "}${escapeHtml(s.subject)} — ${fmtNum(Math.round((s.grade as number) * 100) / 100)}${s.special ? " (углублённый)" : ""}`);
  }
  if (diary?.absences?.total) lines.push("", `Пропусков в дневнике: ${diary.absences.total}.`);
  if (diary) lines.push("", `${source(diary)}, данные на ${updated(diary)}.`);
  return { text: lines.join("\n"), keyboard: { inline_keyboard: [[{ text: "Как оценки влияют на поступление", web_app: { url: appUrl(site, "/diary") } }]] } };
}

/** Вечернее напоминание: уроки на завтра и домашка к ним. Нет уроков — не напоминаем. */
export function reminderMessage(diary: Diary, site: string, now = new Date()): { text: string; keyboard: Keyboard } | null {
  const today = tashToday(now);
  const tomorrow = shiftIso(today, 1);
  const { lessons, projected } = dayLessons(diary, tomorrow);
  if (!lessons.length) return null;
  const hw = lessons.filter((l) => l.homework || l.homeworkUrl).length;
  const lines = [`<b>${dayTitle(tomorrow, today)}</b> — уроков: ${lessons.length}${hw ? `, с домашкой: ${hw}` : ""}`, ""];
  lessons.forEach((l) => lines.push(...lessonLines(l)));
  if (projected) lines.push("", "По обычному расписанию этого дня недели — в дневнике завтрашнего дня ещё нет.");
  lines.push("", "Выключить напоминание — /remind.");
  return { text: lines.join("\n"), keyboard: { inline_keyboard: [[{ text: "Вся домашка", callback_data: "sc:hw" }], [{ text: "Открыть дневник", web_app: { url: appUrl(site, "/diary") } }]] } };
}

export const REMIND_HOUR = "19:00";
export function remindStatus(on: boolean): { text: string; keyboard: Keyboard } {
  return {
    text: on
      ? `<b>Напоминание включено.</b> Каждый вечер около ${REMIND_HOUR} пришлю уроки на завтра и домашку к ним. В выходные и без уроков — не пишу.`
      : "Напоминание об уроках на завтра выключено.",
    keyboard: { inline_keyboard: [[on ? { text: "Выключить напоминание", callback_data: "sc:r:off" } : { text: "Включить напоминание", callback_data: "sc:r:on" }]] },
  };
}

export const NO_DIARY_TEXT = "Дневник ещё не подключён. Войди через eMaktab или EMIS в разделе «Дневник» — расписание, домашка и оценки появятся здесь. Чтобы они обновлялись сами, включи там автообновление.";
