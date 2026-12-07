// Розыгрыши в группах и каналах: мастер создания (в личке бота), пост с кнопками, выбор победителей, итоги.
// В одном розыгрыше — один или несколько призов (до 5), у каждого своё условие: random — случайно среди нажавших
// «Участвовать»; activity — по очкам актива за время розыгрыша; referral — по приглашённым по личной ссылке (кто ещё
// в чате). Победители: weighted — шанс пропорционален очкам, top — первые в рейтинге. Всё — одним постом.
// Чистые функции (с тестами в giveaways.test.ts).

import { parseWhen } from "@/lib/eventWhen";
import { escapeHtml, type InlineButton, type Keyboard } from "./bot";
import { mention, nameOf, type Person } from "./groups";

export type GwMode = "random" | "activity" | "referral";
export type GwPick = "weighted" | "top";
export const MODE_LABEL: Record<GwMode, string> = { random: "Случайно среди участников", activity: "По активу в чате", referral: "По приглашённым друзьям" };
export const PICK_LABEL: Record<GwPick, string> = { weighted: "Шанс по очкам (лотерея)", top: "Первые места в рейтинге" };
export const MAX_PARTS = 5;

/** Один приз розыгрыша со своим условием. */
export interface GwPart {
  prize: string;
  mode: GwMode;
  pick: GwPick;
  winners: number;
  minScore: number;
}

export interface Giveaway {
  id: string;
  chat_id: number;
  title: string;
  /** Для одного приза — он сам; для нескольких — перечень через « · ». */
  prize: string;
  description: string | null;
  image: string | null;
  // Поля первого приза (старые розыгрыши — только они).
  mode: GwMode;
  pick: GwPick;
  winners: number;
  min_score: number;
  /** Призы с условиями; null — старый розыгрыш с одним призом. */
  parts?: GwPart[] | null;
  /** true — один человек получает не больше одного приза. */
  one_prize?: boolean | null;
  starts_at: string;
  ends_at: string;
  status: "active" | "finished" | "cancelled";
  message_id: number | null;
  created_by: number | null;
  results: GwResults | null;
  /** Ручные напоминания в чате: когда было последнее, его сообщение (удаляем при следующем), сколько всего. */
  reminded_at?: string | null;
  reminder_msg?: number | null;
  reminders?: number | null;
}
export interface GwWinner { user_id: number; first_name?: string | null; username?: string | null; score: number; /** Номер приза (с 0). */ part?: number }
export interface GwResults {
  participants: number;
  winners: GwWinner[];
  finishedAt: string;
}

/** Призы розыгрыша (у старых — один, из полей). Для случайного приза выбор всегда лотерея без минимума. */
export function partsOf(g: Pick<Giveaway, "prize" | "mode" | "pick" | "winners" | "min_score" | "parts">): GwPart[] {
  const raw = g.parts?.length ? g.parts : [{ prize: g.prize, mode: g.mode, pick: g.pick, winners: g.winners, minScore: g.min_score }];
  return raw.map((p) => (p.mode === "random" ? { ...p, pick: "weighted", minScore: 0 } : p));
}
export const modesOf = (g: Giveaway): Set<GwMode> => new Set(partsOf(g).map((p) => p.mode));
export const unitOf = (m: GwMode) => (m === "activity" ? "очк." : m === "referral" ? "приглаш." : "");

/** Короткий ID для кнопок и ссылок: UUID без дефисов (32 символа). */
export const shortId = (uuid: string) => uuid.replace(/-/g, "");
export const fromShort = (s: string) => (/^[0-9a-f]{32}$/.test(s) ? `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}` : null);

// ── Мастер ──
// Шаги: чат → название → описание → картинка → [приз → условие → как выбрать → победители → минимум] × N →
// «ещё приз?» → окончание → предпросмотр. Шаги приза относятся к призу с номером cur.

export const GW_STEPS = ["chat", "title", "description", "image", "prize", "mode", "pick", "winners", "minScore", "more", "ends", "preview"] as const;
export type GwStep = (typeof GW_STEPS)[number];
const PART_STEPS: GwStep[] = ["prize", "mode", "pick", "winners", "minScore"];
export interface GwDraft {
  step: GwStep;
  /** Номер приза, к которому относится шаг приза. */
  cur?: number;
  chatId?: number;
  chatTitle?: string;
  title?: string;
  /** "" — без описания. */
  description?: string;
  /** file_id картинки; "" — без картинки. */
  image?: string;
  parts?: Partial<GwPart>[];
  /** Ответ на «ещё приз?» — «Готово». */
  partsDone?: boolean;
  /** true — один человек может выиграть несколько призов. */
  multiWin?: boolean;
  endsAt?: string;
  // Старый черновик (один приз) — переносится в parts (migrateGwDraft).
  prize?: string;
  mode?: GwMode;
  pick?: GwPick;
  winners?: number;
  minScore?: number;
}

/** Черновик до версии с несколькими призами: поля приза — в parts[0]. */
export function migrateGwDraft(d: GwDraft): GwDraft {
  if (d.parts) return d;
  const { prize, mode, pick, winners, minScore, ...rest } = d;
  const p: Partial<GwPart> = { prize, mode, pick, winners, minScore };
  const step: GwStep = (GW_STEPS as readonly string[]).includes(d.step) ? d.step : "title";
  return gwNext({ ...rest, step, cur: 0, parts: [p], partsDone: Boolean(d.endsAt) || undefined });
}

type Pos = { step: GwStep; cur: number };
export function gwFlow(d: GwDraft): Pos[] {
  const parts = d.parts?.length ? d.parts : [{}];
  const out: Pos[] = (["chat", "title", "description", "image"] as GwStep[]).map((step) => ({ step, cur: 0 }));
  parts.forEach((p, cur) => {
    for (const step of PART_STEPS) if (!((step === "pick" || step === "minScore") && p.mode === "random")) out.push({ step, cur });
  });
  out.push({ step: "more", cur: parts.length - 1 }, { step: "ends", cur: 0 }, { step: "preview", cur: 0 });
  return out;
}
const partAt = (d: GwDraft, i: number): Partial<GwPart> => d.parts?.[i] ?? {};
const filled = (d: GwDraft, { step, cur }: Pos): boolean => {
  const p = partAt(d, cur);
  return step === "chat" ? d.chatId != null
    : step === "title" ? Boolean(d.title)
    : step === "description" ? d.description !== undefined
    : step === "image" ? d.image !== undefined
    : step === "prize" ? Boolean(p.prize)
    : step === "mode" ? Boolean(p.mode)
    : step === "pick" ? Boolean(p.pick)
    : step === "winners" ? Boolean(p.winners)
    : step === "minScore" ? p.minScore !== undefined
    : step === "more" ? Boolean(d.partsDone)
    : step === "ends" ? Boolean(d.endsAt)
    : true;
};
const posIndex = (f: Pos[], d: GwDraft) => {
  const i = f.findIndex((x) => x.step === d.step && (!PART_STEPS.includes(d.step) || x.cur === (d.cur ?? 0)));
  return i;
};
export const gwNext = (d: GwDraft): GwDraft => {
  const p = gwFlow(d).find((x) => !filled(d, x)) ?? { step: "preview" as const, cur: 0 };
  return { ...d, step: p.step, cur: p.cur };
};
export function gwBack(d: GwDraft): GwDraft {
  // Назад с первого шага нового (ещё пустого) приза — убрать его и вернуться к «ещё приз?».
  const cur = d.cur ?? 0;
  if (d.step === "prize" && cur > 0 && !Object.values(partAt(d, cur)).some((v) => v !== undefined)) {
    const parts = (d.parts ?? []).filter((_, i) => i !== cur);
    return { ...d, parts, step: "more", cur: parts.length - 1, partsDone: undefined };
  }
  const f = gwFlow(d);
  const i = posIndex(f, d);
  if (i <= 0) return d;
  const prev = f[i - 1];
  return { ...d, step: prev.step, cur: prev.cur, ...(prev.step === "more" ? { partsDone: undefined } : {}) };
}
/** Готовые призы черновика (для предпросмотра и публикации). */
export function draftParts(d: GwDraft): GwPart[] {
  return (d.parts ?? [])
    .filter((p): p is GwPart => Boolean(p.prize && p.mode && p.winners))
    .map((p) => (p.mode === "random" ? { ...p, pick: "weighted" as const, minScore: 0 } : { ...p, pick: p.pick ?? "weighted", minScore: p.minScore ?? 0 }));
}
function setPart(d: GwDraft, patch: Partial<GwPart>): GwDraft {
  const cur = d.cur ?? 0;
  const parts = [...(d.parts ?? [])];
  while (parts.length <= cur) parts.push({});
  parts[cur] = { ...parts[cur], ...patch };
  return { ...d, parts };
}

const TZ_MS = 5 * 3600_000;
/** «12 декабря, 18:00» по Ташкенту. */
export function fmtEnds(iso: string): string {
  const t = new Date(Date.parse(iso) + TZ_MS);
  const m = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"][t.getUTCMonth()];
  return `${t.getUTCDate()} ${m}, ${t.toISOString().slice(11, 16)}`;
}

/** Окончание: «12.12 18:00», «завтра 20:00», «через 3 дня»; без времени — 20:00. Не раньше чем через 10 минут, не позже 90 дней. */
export function parseEnds(input: string, now = new Date()): { iso: string } | { error: string } {
  const s = input.trim().toLowerCase();
  const rel = s.match(/^через\s+(\d{1,2})\s*(час|ч|дн|день|дня|дней|д|недел)/);
  let ms: number;
  if (rel) {
    const n = Number(rel[1]);
    ms = now.getTime() + n * (/^(час|ч)/.test(rel[2]) ? 3600_000 : /^недел/.test(rel[2]) ? 7 * 86400_000 : 86400_000);
  } else {
    const w = parseWhen(s, now);
    if ("error" in w) return { error: "Не понял дату. Напиши так: 15.12 20:00, «завтра 20:00» или «через 3 дня»." };
    const time = w.time ?? "20:00";
    ms = Date.parse(`${w.date}T${time}:00+05:00`);
  }
  if (ms < now.getTime() + 10 * 60_000) return { error: "Окончание — хотя бы через 10 минут." };
  if (ms > now.getTime() + 90 * 86400_000) return { error: "Не дольше 90 дней." };
  return { iso: new Date(ms).toISOString() };
}

/** Условие приза одной строкой: «по активу в чате, первые места · победителей: 1 · минимум 10 очк.» */
export function partRule(p: GwPart): string {
  const base = p.mode === "random" ? "случайно среди участников" : `${p.mode === "activity" ? "по активу в чате" : "за приглашённых друзей"}, ${p.pick === "top" ? "первые места" : "шанс по очкам"}`;
  return `${base} · победителей: ${p.winners}${p.mode !== "random" && p.minScore > 0 ? ` · минимум ${p.minScore} ${unitOf(p.mode)}` : ""}`;
}
const partsList = (parts: GwPart[]) => parts.map((p, i) => `${i + 1}. <b>${escapeHtml(p.prize)}</b> — ${partRule(p)}`);

type Btn = InlineButton;
const row = (...b: [string, string][]): Btn[] => b.map(([text, d]) => ({ text, callback_data: `gw:w:${d}` }));
const nav = (d: GwDraft): Btn[] => [...(posIndex(gwFlow(d), d) > 0 ? row(["Назад", "back"]) : []), ...row(["Отмена", "cancel"])];

/** Вопрос шага мастера. chats — чаты, где можно провести розыгрыш. */
export function gwPrompt(d: GwDraft, chats: { chat_id: number; title: string | null }[] = []): { text: string; keyboard: Keyboard } {
  const kb = (rows: Btn[][]) => ({ inline_keyboard: [...rows, nav(d)] });
  const cur = d.cur ?? 0;
  const p = partAt(d, cur);
  const many = (d.parts?.length ?? 0) > 1;
  const tag = many ? `<b>Приз ${cur + 1}.</b> ` : "";
  const unit = p.mode === "referral" ? "приглашённых" : "очков актива";
  switch (d.step) {
    case "chat":
      return chats.length
        ? { text: "<b>Новый розыгрыш.</b> В каком чате или канале?", keyboard: kb(chats.slice(0, 20).map((c) => [{ text: (c.title ?? String(c.chat_id)).slice(0, 60), callback_data: `gw:w:chat:${c.chat_id}` }])) }
        : { text: "Нет чатов, где ты можешь провести розыгрыш. Добавь бота в группу или канал администратором и напиши там /giveaway.", keyboard: kb([]) };
    case "title": return { text: `Чат: <b>${escapeHtml(d.chatTitle ?? "")}</b>\nНазвание розыгрыша (до 100 символов), например «Новогодний розыгрыш».`, keyboard: kb([]) };
    case "description": return { text: "Описание (до 1500 символов): о чём розыгрыш, как вручим призы. Или пропусти.", keyboard: kb([row(["Без описания", "skip"])]) };
    case "image": return { text: "Картинка к посту — пришли фото. Или пропусти.", keyboard: kb([row(["Без картинки", "skip"])]) };
    case "prize": return {
      text: cur === 0
        ? "Приз (до 200 символов), например «Курс подготовки к IELTS» или «3 месяца Pro».\nПризов может быть несколько, у каждого своё условие, — следующий добавишь после этого."
        : `${tag}Что разыгрываем (до 200 символов)?`,
      keyboard: kb([]),
    };
    case "mode": return { text: `${tag}Как выбрать победителей${p.prize ? ` приза «${escapeHtml(p.prize)}»` : ""}?`, keyboard: kb((Object.keys(MODE_LABEL) as GwMode[]).map((m) => row([MODE_LABEL[m], `mode:${m}`]))) };
    case "pick": return { text: `${tag}${p.mode === "referral" ? "Победители по приглашённым:" : "Победители по активу:"}`, keyboard: kb((Object.keys(PICK_LABEL) as GwPick[]).map((x) => row([PICK_LABEL[x], `pick:${x}`]))) };
    case "winners": return { text: `${tag}Сколько победителей? Нажми или напиши число (до 50).`, keyboard: kb([row(["1", "win:1"], ["2", "win:2"], ["3", "win:3"], ["5", "win:5"], ["10", "win:10"])]) };
    case "minScore": return { text: `${tag}Минимум, чтобы участвовать в выборе: ${unit}. Напиши число или нажми «Без минимума».`, keyboard: kb([row(["Без минимума", "min:0"], [p.mode === "referral" ? "1" : "10", p.mode === "referral" ? "min:1" : "min:10"], [p.mode === "referral" ? "3" : "50", p.mode === "referral" ? "min:3" : "min:50"])]) };
    case "more": {
      const parts = draftParts(d);
      const canAdd = (d.parts?.length ?? 0) < MAX_PARTS;
      return {
        text: [
          "<b>Призы розыгрыша</b>",
          ...partsList(parts),
          "",
          canAdd
            ? "Добавить ещё приз с другим условием? Например: главный приз — самому активному, второй — за приглашения, ещё три — случайно. Всё будет в одном посте."
            : `Это максимум — ${MAX_PARTS} призов.`,
        ].join("\n"),
        keyboard: kb([
          ...(canAdd ? [row(["Добавить ещё приз", "more:add"])] : []),
          ...((d.parts?.length ?? 0) > 1 ? [row(["Убрать последний приз", "more:rm"])] : []),
          row(["Готово, дальше", "more:done"]),
        ]),
      };
    }
    case "ends": return { text: "Когда подвести итоги? По Ташкенту: <code>15.12 20:00</code>, «завтра 20:00» или «через 3 дня».", keyboard: kb([row(["Через 1 день", "end:1"], ["Через 3 дня", "end:3"], ["Через неделю", "end:7"])]) };
    case "preview": {
      const multi = draftParts(d).length > 1;
      return {
        text: `<b>Предпросмотр</b>\n\n${announceText(draftAsGiveaway(d), 0)}`,
        keyboard: { inline_keyboard: [
          row(["Опубликовать", "pub"]),
          ...(multi ? [row([d.multiWin ? "Можно выиграть несколько призов" : "Один человек — один приз", "one"])] : []),
          [...row(["Назад", "back"]), ...row(["Отмена", "cancel"])],
        ] },
      };
    }
  }
}

/** Ввод текста на шаге мастера. */
export function applyGwText(d: GwDraft, text: string, now = new Date()): { draft: GwDraft } | { error: string } {
  const t = text.trim();
  switch (d.step) {
    case "title": return t.length < 3 || t.length > 100 ? { error: "Название — от 3 до 100 символов." } : { draft: gwNext({ ...d, title: t }) };
    case "prize": return t.length < 2 || t.length > 200 ? { error: "Приз — от 2 до 200 символов." } : { draft: gwNext(setPart(d, { prize: t })) };
    case "description": return t.length > 1500 ? { error: "Описание — до 1500 символов." } : { draft: gwNext({ ...d, description: t }) };
    case "winners": {
      const n = Number(t);
      return Number.isInteger(n) && n >= 1 && n <= 50 ? { draft: gwNext(setPart(d, { winners: n })) } : { error: "Число победителей — от 1 до 50." };
    }
    case "minScore": {
      const n = Number(t);
      return Number.isInteger(n) && n >= 0 && n <= 100000 ? { draft: gwNext(setPart(d, { minScore: n })) } : { error: "Напиши число от 0." };
    }
    case "ends": {
      const r = parseEnds(t, now);
      return "error" in r ? r : { draft: gwNext({ ...d, endsAt: r.iso }) };
    }
    default: return { error: "Здесь нужно нажать кнопку." };
  }
}

/** Нажатие кнопки мастера (кроме выбора чата, назад, отмены и публикации — их решает сервер). */
export function applyGwButton(d: GwDraft, act: string, arg: string, now = new Date()): GwDraft | null {
  if (act === "skip" && d.step === "description") return gwNext({ ...d, description: "" });
  if (act === "skip" && d.step === "image") return gwNext({ ...d, image: "" });
  if (act === "mode" && d.step === "mode" && (arg === "random" || arg === "activity" || arg === "referral")) {
    return gwNext(setPart(d, { mode: arg, ...(arg === "random" ? { pick: "weighted" as const, minScore: 0 } : { pick: undefined, minScore: undefined }) }));
  }
  if (act === "pick" && d.step === "pick" && (arg === "weighted" || arg === "top")) return gwNext(setPart(d, { pick: arg }));
  if (act === "win" && d.step === "winners" && Number(arg) >= 1) return gwNext(setPart(d, { winners: Math.min(50, Number(arg)) }));
  if (act === "min" && d.step === "minScore" && Number(arg) >= 0) return gwNext(setPart(d, { minScore: Number(arg) }));
  if (act === "more" && d.step === "more") {
    if (arg === "done") return gwNext({ ...d, partsDone: true });
    if (arg === "rm" && (d.parts?.length ?? 0) > 1) {
      const parts = (d.parts ?? []).slice(0, -1);
      return { ...d, parts, cur: parts.length - 1 };
    }
    if (arg === "add" && (d.parts?.length ?? 0) < MAX_PARTS) {
      const parts = [...(d.parts ?? []), {}];
      return { ...d, parts, partsDone: undefined, step: "prize", cur: parts.length - 1 };
    }
    return null;
  }
  if (act === "one" && d.step === "preview") return { ...d, multiWin: !d.multiWin };
  if (act === "end" && d.step === "ends" && Number(arg) >= 1) {
    const r = parseEnds(`через ${Number(arg)} дн`, now);
    return "error" in r ? null : gwNext({ ...d, endsAt: r.iso });
  }
  return null;
}

/** Поля строки tg_giveaways из призов: первый приз — в старые поля, перечень — в prize. */
export function partsRow(parts: GwPart[]) {
  const first = parts[0];
  return {
    prize: (parts.length === 1 ? first.prize : parts.map((p) => p.prize).join(" · ")).slice(0, 1000),
    mode: first.mode, pick: first.pick, winners: Math.min(50, parts.reduce((s, p) => s + p.winners, 0)), min_score: first.minScore,
    parts,
  };
}

export function draftAsGiveaway(d: GwDraft): Giveaway {
  const parts = draftParts(d);
  const safe = parts.length ? parts : [{ prize: "", mode: "random" as const, pick: "weighted" as const, winners: 1, minScore: 0 }];
  return {
    id: "00000000-0000-0000-0000-000000000000", chat_id: d.chatId ?? 0, title: d.title ?? "", description: d.description || null, image: d.image || null,
    ...partsRow(safe), one_prize: !d.multiWin, starts_at: new Date().toISOString(),
    ends_at: d.endsAt ?? new Date().toISOString(), status: "active", message_id: null, created_by: null, results: null,
  };
}

// ── Пост розыгрыша ──

/** Как участвовать — по условиям призов. */
function howTo(g: Giveaway): string {
  const parts = partsOf(g);
  if (parts.length === 1) {
    const p = parts[0];
    const min = p.minScore > 0 ? ` (минимум — ${p.minScore} ${unitOf(p.mode)})` : "";
    if (p.mode === "random") return "Нажми «Участвовать» — победителей выберем случайно.";
    if (p.mode === "activity") return `Нажми «Участвовать» и общайся в чате по делу: очки — за содержательные сообщения, флуд и повторы не считаются${min}. ${p.pick === "top" ? "Побеждают первые в рейтинге." : "Чем больше очков, тем выше шанс."}`;
    return `Нажми «Моя ссылка» — бот даст личную ссылку-приглашение. Засчитываются друзья, вступившие по ней и оставшиеся в чате${min}. ${p.pick === "top" ? "Побеждают пригласившие больше всех." : "Чем больше друзей, тем выше шанс."}`;
  }
  const modes = modesOf(g);
  return [
    "Нажми «Участвовать» — и ты в розыгрыше всех призов.",
    ...(modes.has("activity") ? ["Очки актива — за содержательные сообщения в чате, флуд и повторы не считаются."] : []),
    ...(modes.has("referral") ? ["Для призов за приглашения нажми «Моя ссылка-приглашение»: засчитываются друзья, вступившие по ней и оставшиеся в чате."] : []),
    g.one_prize === false ? "Один человек может выиграть несколько призов." : "Один человек получает не больше одного приза; победителей выбираем по порядку призов.",
  ].join(" ");
}

export function announceText(g: Giveaway, participants: number): string {
  const parts = partsOf(g);
  const prizes = parts.length === 1
    ? [`Приз: <b>${escapeHtml(parts[0].prize)}</b>${parts[0].winners > 1 ? ` · победителей: ${parts[0].winners}` : ""}`]
    : ["", "<b>Призы</b>", ...partsList(parts)];
  return [
    `<b>Розыгрыш: ${escapeHtml(g.title)}</b>`,
    ...(parts.length === 1 ? prizes : []),
    ...(g.description ? ["", escapeHtml(g.description)] : []),
    ...(parts.length > 1 ? prizes : []),
    "",
    howTo(g),
    "",
    ...(g.status === "active" ? [STAY_RULE] : []),
    "",
    g.status === "active" ? `Итоги — ${fmtEnds(g.ends_at)} (по Ташкенту). Участников: ${participants}.` : g.status === "cancelled" ? "Розыгрыш отменён." : `Итоги подведены. Участников: ${participants}.`,
  ].join("\n");
}

/** Правило: выиграть может только тот, кто на момент итогов в чате (подписан на канал). */
export const STAY_RULE = "Участвовать могут участники чата; кто выйдет до итогов, выиграть не сможет.";

/** Кнопки поста: участвовать, личная ссылка (есть приз за приглашения), рейтинги актива и приглашений. */
export function announceKeyboard(g: Giveaway, bot: string, participants: number): Keyboard {
  const sid = shortId(g.id);
  if (g.status !== "active") return { inline_keyboard: [[{ text: "Итоги", callback_data: `gw:res:${sid}` }]] };
  const modes = modesOf(g);
  const rows: InlineButton[][] = [[{ text: `Участвовать · ${participants}`, callback_data: `gw:j:${sid}` }]];
  if (modes.has("referral") && bot) rows.push([{ text: "Моя ссылка-приглашение", url: `https://t.me/${bot}?start=gw_${sid}` }]);
  if (modes.has("activity") && modes.has("referral")) {
    rows.push([{ text: "Рейтинг актива", callback_data: `gw:top:${sid}:a` }, { text: "Рейтинг приглашений", callback_data: `gw:top:${sid}:r` }]);
  } else if (modes.has("activity") || modes.has("referral")) rows.push([{ text: "Рейтинг розыгрыша", callback_data: `gw:top:${sid}` }]);
  return { inline_keyboard: rows };
}

// ── Напоминание в чате (запускает организатор) ──

/** Не чаще раза в 10 минут на розыгрыш. */
export const REMIND_GAP_MIN = 10;

/** Сколько осталось: «2 дн. 5 ч», «3 ч 20 мин», «15 мин». */
export function timeLeft(endsIso: string, now = new Date()): string {
  const min = Math.max(0, Math.floor((Date.parse(endsIso) - now.getTime()) / 60_000));
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (d) return `${d} дн.${h ? ` ${h} ч` : ""}`;
  if (h) return `${h} ч${m ? ` ${m} мин` : ""}`;
  return min ? `${m} мин` : "меньше минуты";
}

/** Через сколько минут можно снова напомнить (0 — можно сейчас). */
export function remindWait(remindedAt: string | null | undefined, now = new Date()): number {
  if (!remindedAt) return 0;
  return Math.max(0, Math.ceil((Date.parse(remindedAt) + REMIND_GAP_MIN * 60_000 - now.getTime()) / 60_000));
}

export type Leaders = { mode: GwMode; rows: { person: Person; score: number }[] };

/**
 * Напоминание: что разыгрываем, сколько осталось, участники, лидеры по рейтингам (именами, без упоминаний —
 * чтобы никого не дёргать), свой текст организатора.
 */
export function reminderText(g: Giveaway, participants: number, leaders: Leaders[], note = "", now = new Date()): string {
  const parts = partsOf(g);
  const lead = leaders.filter((l) => l.rows.length).map((l) => {
    const title = leaders.length > 1 ? (l.mode === "activity" ? "По активу" : "По приглашениям") : "Сейчас лидируют";
    return `${title}: ${l.rows.slice(0, 3).map((r, i) => `${i + 1}. ${nameOf(r.person)} — ${r.score}`).join(" · ")}`;
  });
  return [
    `<b>Напоминание: идёт розыгрыш «${escapeHtml(g.title)}»</b>`,
    ...(note.trim() ? ["", escapeHtml(note.trim())] : []),
    "",
    parts.length === 1 ? `Приз: <b>${escapeHtml(parts[0].prize)}</b>` : `Призы: ${parts.map((p) => `<b>${escapeHtml(p.prize)}</b>`).join(" · ")}`,
    `До итогов: <b>${timeLeft(g.ends_at, now)}</b> (${fmtEnds(g.ends_at)} по Ташкенту) · участников: ${participants}`,
    ...(lead.length ? ["", ...lead] : []),
    "",
    modesOf(g).has("referral") ? "Ещё не участвуешь? Жми «Участвовать», а за приглашения — «Моя ссылка-приглашение»." : "Ещё не участвуешь? Жми «Участвовать».",
  ].join("\n");
}

/** Кнопки напоминания: участвовать и личная ссылка (если есть приз за приглашения). */
export function reminderKeyboard(g: Giveaway, bot: string, participants: number): Keyboard {
  const sid = shortId(g.id);
  const rows: InlineButton[][] = [[{ text: `Участвовать · ${participants}`, callback_data: `gw:j:${sid}` }]];
  if (modesOf(g).has("referral") && bot) rows.push([{ text: "Моя ссылка-приглашение", url: `https://t.me/${bot}?start=gw_${sid}` }]);
  return { inline_keyboard: rows };
}

// ── Участие ──

/** Не участник чата: предложить вступить, потом проверить ещё раз. joinUrl null — ссылки нет (нет прав у бота). */
export function joinPrompt(g: Giveaway, chatTitle: string, joinUrl: string | null): { text: string; keyboard: Keyboard } {
  const t = escapeHtml(chatTitle);
  return {
    text: joinUrl
      ? `Чтобы участвовать в розыгрыше «${escapeHtml(g.title)}», вступи в «${t}» — потом нажми «Я вступил(а)». Если в чат нужна заявка, дождись, пока её примут.`
      : `Чтобы участвовать в розыгрыше «${escapeHtml(g.title)}», нужно быть в «${t}». Попроси админа чата пригласить тебя, потом нажми «Я вступил(а)».`,
    keyboard: { inline_keyboard: [...(joinUrl ? [[{ text: `Вступить в «${chatTitle.slice(0, 40)}»`, url: joinUrl }]] : []), [{ text: "Я вступил(а) — участвовать", callback_data: `gw:jd:${shortId(g.id)}` }]] },
  };
}

/** Ответ в личке тому, кто участвует: призы, итоги, личная ссылка (приз за приглашения), подсказка про актив. */
export function entryText(g: Giveaway, ref: { link: string; invited: number } | null): string {
  const parts = partsOf(g);
  const modes = modesOf(g);
  return [
    `<b>Ты участвуешь в розыгрыше «${escapeHtml(g.title)}»</b>`,
    parts.length === 1 ? `Приз: ${escapeHtml(parts[0].prize)} · итоги ${fmtEnds(g.ends_at)}` : `Призы: ${parts.map((p) => escapeHtml(p.prize)).join(" · ")} · итоги ${fmtEnds(g.ends_at)}`,
    ...(ref
      ? ["", "Твоя ссылка-приглашение:", ref.link, "", `Приглашено за время розыгрыша и осталось в чате: <b>${ref.invited}</b>. Засчитываются только вступившие по этой ссылке; кто вышел — не считается.`]
      : []),
    ...(modes.has("activity") ? ["", "Очки актива — за содержательные сообщения в чате; флуд и повторы не считаются."] : []),
    "",
    STAY_RULE,
  ].join("\n");
}

// ── Победители ──

export type Candidate = { user_id: number; score: number; joined_at?: string };

/**
 * Победители: top — по очкам (при равенстве — кто раньше вступил); weighted — лотерея без повторов, шанс пропорционален
 * очкам (в режиме random у всех по 1). Ниже минимума и с нулём — не участвуют. rng — для тестов.
 */
export function pickWinners<C extends Candidate>(cands: C[], n: number, pick: GwPick, minScore: number, rng: () => number = Math.random): C[] {
  const pool = cands.filter((c) => c.score > 0 && c.score >= minScore);
  if (pick === "top") {
    return [...pool].sort((a, b) => b.score - a.score || (a.joined_at ?? "").localeCompare(b.joined_at ?? "")).slice(0, n);
  }
  const left = [...pool];
  const out: C[] = [];
  while (out.length < n && left.length) {
    const total = left.reduce((s, c) => s + c.score, 0);
    let x = rng() * total;
    let i = 0;
    for (; i < left.length - 1; i++) {
      x -= left[i].score;
      if (x < 0) break;
    }
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

/**
 * Победители всех призов по порядку. candsFor — участники с очками по условию приза. onePrize — уже выигравший
 * в следующих призах не участвует.
 */
export function pickAllWinners<C extends Candidate>(parts: GwPart[], candsFor: (m: GwMode) => C[], onePrize: boolean, rng: () => number = Math.random): (C & { part: number })[] {
  const taken = new Set<number>();
  const out: (C & { part: number })[] = [];
  parts.forEach((p, part) => {
    const pool = candsFor(p.mode).filter((c) => !onePrize || !taken.has(c.user_id));
    for (const w of pickWinners(pool, p.winners, p.mode === "random" ? "weighted" : p.pick, p.mode === "random" ? 0 : p.minScore, rng)) {
      taken.add(w.user_id);
      out.push({ ...w, part });
    }
  });
  return out;
}

/** Приз победителя (для поздравления). */
export const prizeOf = (g: Giveaway, w: GwWinner) => partsOf(g)[w.part ?? 0]?.prize ?? g.prize;

/** Строки победителей по призам: для одного приза — просто список. */
export function winnerLines(g: Giveaway, winners: GwWinner[], showScore = true): string[] {
  const parts = partsOf(g);
  const line = (w: GwWinner, i: number, p: GwPart) => `${i + 1}. ${mention(w)}${showScore && unitOf(p.mode) ? ` — ${w.score} ${unitOf(p.mode)}` : ""}`;
  if (parts.length === 1) return winners.map((w, i) => line(w, i, parts[0]));
  return parts.flatMap((p, k) => {
    const ws = winners.filter((w) => (w.part ?? 0) === k);
    return [`<b>${escapeHtml(p.prize)}</b> · ${partRule(p).split(" · ")[0]}`, ...(ws.length ? ws.map((w, i) => line(w, i, p)) : ["никто не выполнил условия"]), ""];
  }).slice(0, -1);
}

/** Итоги для чата: победители с упоминанием. */
export function resultsText(g: Giveaway, r: GwResults): string {
  if (!r.winners.length) return `<b>Итоги розыгрыша «${escapeHtml(g.title)}»</b>\nУчастников: ${r.participants}. Победителей нет — никто не выполнил условия.`;
  const one = partsOf(g).length === 1;
  return [
    `<b>Итоги розыгрыша «${escapeHtml(g.title)}»</b>`,
    one ? `Приз: ${escapeHtml(g.prize)} · участников: ${r.participants}` : `Участников: ${r.participants}`,
    "",
    ...winnerLines(g, r.winners),
    "",
    "Поздравляем! Организатор свяжется с победителями.",
  ].join("\n");
}

/** Короткий рейтинг розыгрыша для всплывающего окна (до 200 символов). */
export function topAlert(rows: { person: Person; score: number }[], mine: { place: number; score: number } | null, unit: string): string {
  const lines = rows.slice(0, 5).map((r, i) => `${i + 1}. ${nameOf(r.person).replace(/&lt;|&gt;|&amp;/g, "")} — ${r.score}`);
  const me = mine ? `\nТы: ${mine.place}-е место, ${mine.score} ${unit}` : "";
  const text = (lines.length ? lines.join("\n") : "Пока пусто") + me;
  return text.length > 195 ? `${text.slice(0, 192)}…` : text;
}

/** Ссылка на пост в чате: публичный — t.me/<имя>/<id>, супергруппа — t.me/c/<id>/<сообщение>. */
export function postLink(chatId: number, username: string | null | undefined, messageId: number | null): string | null {
  if (!messageId) return null;
  if (username) return `https://t.me/${username}/${messageId}`;
  const s = String(chatId);
  return s.startsWith("-100") ? `https://t.me/c/${s.slice(4)}/${messageId}` : null;
}

