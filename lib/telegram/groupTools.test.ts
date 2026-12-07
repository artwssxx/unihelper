import { describe, expect, it } from "vitest";
import { PROJECT_CHANNEL, startKeyboard, welcomeText } from "./bot";
import {
  activityRule, applyWelcome, checkPost, checkWelcome, cleanEntities, everyLabel, intervalMenu, isDue, minMsgsMenu, postCard, postExcerpt, postsList, welcomeEditor, welcomeMode,
  welcomePreview, type ScheduledPost,
} from "./groupTools";
import { DEFAULT_SETTINGS, toggleSetting, welcomeText as groupWelcome } from "./groups";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const bytesOk = (rows: { callback_data?: string }[][]) => rows.flat().every((b) => Buffer.byteLength(b.callback_data ?? "") <= 64);

describe("приветствие", () => {
  it("своё, стандартное, выключить и включить обратно — своё не теряется", () => {
    let s = applyWelcome(DEFAULT_SETTINGS, "set", "Салам, {name}! Это {chat}.");
    expect(welcomeMode(s)).toBe("custom");
    s = applyWelcome(s, "off");
    expect(welcomeMode(s)).toBe("off");
    expect(groupWelcome(s, { user_id: 1, first_name: "Ника" }, "Чат")).toBeNull();
    s = applyWelcome(s, "on");
    expect(s.welcome).toBe("Салам, {name}! Это {chat}.");
    expect(groupWelcome(s, { user_id: 1, first_name: "Ника" }, "Чат <1>")).toBe('Салам, <a href="tg://user?id=1">Ника</a>! Это Чат &lt;1&gt;.');
    // Тумблер в настройках делает то же самое.
    const off = toggleSetting(s, "welcome");
    expect(off.welcome).toBe("");
    expect(toggleSetting(off, "welcome").welcome).toBe("Салам, {name}! Это {chat}.");
    expect(applyWelcome(s, "default").welcome).toBeNull();
  });
  it("проверка текста и предпросмотр", () => {
    expect(checkWelcome("  Hi ")).toHaveProperty("error");
    expect(checkWelcome("x".repeat(1001))).toHaveProperty("error");
    expect(checkWelcome(" Привет, {name}! ")).toEqual({ text: "Привет, {name}!" });
    expect(welcomePreview("Привет, {name} <3 в {chat}", "Юни")).toBe("Привет, <b>Имя</b> &lt;3 в Юни");
  });
  it("экран в личке: кнопки до 64 байт, у стандартного нет «Стандартное»", () => {
    const v = welcomeEditor(-1004358404738, "Юни", DEFAULT_SETTINGS);
    expect(v.text).toContain("Сейчас: стандартное");
    expect(v.keyboard.inline_keyboard.flat().map((b) => b.text)).toEqual(["Написать своё", "Выключить", "К настройкам чата"]);
    expect(bytesOk(v.keyboard.inline_keyboard)).toBe(true);
    const off = welcomeEditor(-1004358404738, "Юни", { ...DEFAULT_SETTINGS, welcome: "" });
    expect(off.keyboard.inline_keyboard.flat().map((b) => b.text)).toContain("Включить");
  });
});

describe("сообщения по расписанию", () => {
  const post: ScheduledPost = {
    id: 42, chat_id: -1004358404738, text: "Правила чата: без рекламы, вопросы — в /ask.", entities: null, photo: null, every_min: 20, enabled: true,
    delete_prev: true, anchor_at: "2026-12-07T11:00:00Z", last_sent_at: "2026-12-07T11:30:00Z", last_msg_id: 7, sends: 3, min_msgs: 3, msgs_at_send: 100,
  };
  const active = (msgCount: number, minAgo: number | null) => ({ msgCount, lastMsgAt: minAgo == null ? null : NOW - minAgo * 60_000 });
  it("подписи расписания", () => {
    expect([0, 5, 60, 180, 1440, 4320].map(everyLabel)).toEqual(["только по кнопке", "каждые 5 мин", "каждый час", "каждые 3 ч", "раз в сутки", "каждые 3 дн."]);
  });
  it("пора ли: по интервалу и при минимальном активе (N сообщений с прошлого раза, последнее не старше 30 мин); канал — только по времени", () => {
    expect(isDue(post, NOW, active(103, 1), false)).toBe(true);
    // Мало сообщений с прошлой отправки.
    expect(isDue(post, NOW, active(102, 1), false)).toBe(false);
    // Сообщений хватает, но чат затих больше 30 минут назад.
    expect(isDue(post, NOW, active(150, 31), false)).toBe(false);
    expect(isDue(post, NOW, active(150, null), false)).toBe(false);
    expect(isDue(post, NOW, null, false)).toBe(false);
    // Порог 1 — достаточно одного свежего сообщения.
    expect(isDue({ ...post, min_msgs: 1 }, NOW, active(101, 5), false)).toBe(true);
    // Канал — только по времени.
    expect(isDue(post, NOW, null, true)).toBe(true);
    // Интервал ещё не прошёл, на паузе, только по кнопке — нет.
    expect(isDue({ ...post, last_sent_at: "2026-12-07T11:50:00Z" }, NOW, active(200, 1), false)).toBe(false);
    expect(isDue({ ...post, enabled: false }, NOW, active(200, 1), false)).toBe(false);
    expect(isDue({ ...post, every_min: 0 }, NOW, active(200, 1), false)).toBe(false);
    // Первый раз — через интервал после выбора расписания и тоже при активе.
    expect(isDue({ ...post, last_sent_at: null, anchor_at: "2026-12-07T11:50:00Z" }, NOW, active(200, 1), false)).toBe(false);
    expect(isDue({ ...post, last_sent_at: null, anchor_at: "2026-12-07T11:30:00Z" }, NOW, active(103, 2), false)).toBe(true);
    expect(isDue({ ...post, last_sent_at: null, anchor_at: "2026-12-07T11:30:00Z" }, NOW, active(100, 2), false)).toBe(false);
  });
  it("проверка содержимого и разметка", () => {
    expect(checkPost("", false)).toBeTruthy();
    expect(checkPost("", true)).toBeNull();
    expect(checkPost("x".repeat(1100), true)).toContain("1024");
    expect(cleanEntities([{ type: "bold", offset: 0, length: 3 }, { type: "custom_emoji", offset: 4, length: 2 }])).toEqual([{ type: "bold", offset: 0, length: 3 }]);
    expect(cleanEntities([{ type: "custom_emoji" }])).toBeNull();
    expect(postExcerpt({ text: "a".repeat(80), photo: "f" }, 20)).toBe(`[фото] ${"a".repeat(19)}…`);
  });
  it("список, карточка и выбор расписания: кнопки до 64 байт", () => {
    const l = postsList(post.chat_id, "Юни", [post]);
    expect(l.text).toContain("1. Правила чата");
    expect(l.text).toContain("каждые 20 мин");
    expect(bytesOk(l.keyboard.inline_keyboard)).toBe(true);
    const c = postCard(post, "Юни", NOW);
    expect(c.text).toContain("Отправлено: 3");
    expect(c.text).toContain("Прошлую копию удаляю");
    expect(c.text).toContain("Условие в группе: хотя бы 3 сообщения с прошлого раза, последнее — не старше 30 минут.");
    expect(c.keyboard.inline_keyboard.flat().map((b) => b.text)).toEqual(["Отправить сейчас", "Расписание", "Пауза", "Мин. актив: 3 сообщения", "Не удалять прошлую копию", "Изменить текст", "Удалить", "Все сообщения"]);
    const mm = minMsgsMenu(post);
    expect(mm.keyboard.inline_keyboard[0].map((b) => b.text)).toEqual(["1", "· 3", "5", "10", "20"]);
    expect(bytesOk(mm.keyboard.inline_keyboard)).toBe(true);
    expect(activityRule(1)).toContain("хотя бы 1 сообщение");
    expect(activityRule(5)).toContain("хотя бы 5 сообщений");
    expect(bytesOk(c.keyboard.inline_keyboard)).toBe(true);
    const m = intervalMenu(post);
    expect(m.keyboard.inline_keyboard.flat().map((b) => b.text)).toContain("· 20 мин");
    expect(bytesOk(m.keyboard.inline_keyboard)).toBe(true);
    // Только по кнопке — без «Пауза».
    expect(postCard({ ...post, every_min: 0 }, "Юни", NOW).keyboard.inline_keyboard.flat().map((b) => b.text)).not.toContain("Пауза");
  });
});

describe("знакомство в /start", () => {
  it("что за проект, канал и сайт; меню остаётся", () => {
    const t = welcomeText("Ника");
    expect(t).toContain("Привет, Ника!");
    expect(t).toContain("помощник для школьников и студентов из Узбекистана");
    expect(t).toContain(`@${PROJECT_CHANNEL}`);
    expect(t).toContain("unihelper.net");
    const kb = startKeyboard("https://unihelper-eight.vercel.app").inline_keyboard;
    expect(kb[0].map((b) => b.url)).toEqual([`https://t.me/${PROJECT_CHANNEL}`, "https://unihelper.net"]);
    expect(kb[1][0].text).toBe("Открыть UniHelper");
  });
});
