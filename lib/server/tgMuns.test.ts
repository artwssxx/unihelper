import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyMun, type MunItem } from "@/lib/muns";
import type { TgUpdate } from "@/lib/telegram/bot";

// uniMUNs в боте целиком без сети: база — в памяти (те же вызовы supabase-js, что у кода, и mun_reminder_claim как в
// миграции 0059), контент — список MUNов, Telegram — запись вызовов. Сценарий: /muns → номер → карточка → «Напомнить
// о дедлайне» → тик шлёт напоминание один раз (второй тик — нет) → «Отключить напоминание»; /stop — не пишем; группа.

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};

class Q {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "delete" | "upsert" = "select";
  private payload: Row | null = null;
  private opts: { count?: string; head?: boolean } = {};
  constructor(private t: string) {}
  select(_c?: string, o?: { count?: string; head?: boolean }) { this.opts = o ?? {}; return this; }
  upsert(p: Row) { this.op = "upsert"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  order() { return this; }
  limit() { return this; }
  then<T>(ok: (v: { data: unknown; error: unknown; count?: number }) => T) { return Promise.resolve(this.run()).then(ok); }
  private run() {
    const all = (tables[this.t] ??= []);
    const hit = all.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "upsert") {
      const p = this.payload!;
      if (!all.some((r) => r.telegram_id === p.telegram_id && r.mun_id === p.mun_id && r.kind === p.kind)) all.push({ ...p });
      return { data: null, error: null };
    }
    if (this.op === "delete") {
      tables[this.t] = all.filter((r) => !hit.includes(r));
      return { data: null, error: null };
    }
    return { data: this.opts.head ? null : hit, error: null, count: hit.length };
  }
}
const db = {
  from: (t: string) => new Q(t),
  // Как mun_reminder_claim: дописать ключ, если его нет; ключи других дат убрать.
  rpc: async (fn: string, a: { p_telegram: number; p_mun: string; p_kind: string; p_key: string; p_date: string }) => {
    if (fn !== "mun_reminder_claim") return { data: null, error: { message: "no fn" } };
    const r = (tables.mun_reminders ?? []).find((x) => x.telegram_id === a.p_telegram && x.mun_id === a.p_mun && x.kind === a.p_kind);
    const sent = (r?.sent as string[] | undefined) ?? [];
    if (!r || sent.includes(a.p_key)) return { data: false, error: null };
    r.sent = [...sent.filter((k) => k.endsWith(`:${a.p_date}`)), a.p_key];
    return { data: true, error: null };
  },
};

const calls: { method: string; p: Row }[] = [];
const sends: { chat: number; text: string; kb?: unknown }[] = [];
const MUNS: MunItem[] = [
  { ...emptyMun("tmun-2027"), name: "Tashkent MUN", startDate: "2027-01-30", endDate: "2027-01-31", regDeadline: "2027-01-20", city: "Ташкент", price: "150 000 сум", regUrl: "https://forms.gle/x" },
  { ...emptyMun("smun"), name: "Samarkand MUN", startDate: "2027-03-01", free: true },
];

vi.mock("./supabase", () => ({ supabaseAdmin: () => db }));
vi.mock("./contentStore", () => ({ getContent: async () => MUNS }));
vi.mock("./tgBot", () => ({
  send: async (chat: number, text: string, kb?: unknown) => { sends.push({ chat, text, kb }); return { ok: true }; },
  tg: async (method: string, p: Row) => { calls.push({ method, p }); return { ok: true }; },
}));

const { handleMunsUpdate, munsGroupMessage, runMunReminders } = await import("./tgMuns");

const ME = 777;
const msg = (text: string): TgUpdate => ({ update_id: 1, message: { message_id: 10, date: 0, chat: { id: ME, type: "private" }, from: { id: ME, first_name: "Ali" }, text } });
const press = (data: string, text = "…"): TgUpdate => ({ update_id: 2, callback_query: { id: "cb", from: { id: ME }, data, message: { message_id: 50, date: 0, chat: { id: ME, type: "private" }, text } } });
const flat = (kb: unknown) => ((kb as { inline_keyboard: { text: string; callback_data?: string }[][] }).inline_keyboard ?? []).flat();
const lastEdit = () => calls.filter((c) => c.method === "editMessageText").at(-1)!.p;
const at = (iso: string) => new Date(`${iso}T07:00:00Z`); // 12:00 по Ташкенту

beforeAll(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  calls.length = 0;
  sends.length = 0;
  vi.setSystemTime(at("2027-01-10"));
});

describe("uniMUNs в боте (сервер)", () => {
  it("/muns → номер → карточка → напоминание о дедлайне → тик шлёт один раз → «Отключить»", async () => {
    expect(await handleMunsUpdate(msg("/muns"))).toBe(true);
    expect(sends[0].text).toContain("Tashkent MUN</a> — 30–31 января 2027 г. — 150 000 сум");
    expect(flat(sends[0].kb).slice(0, 2).map((b) => b.callback_data)).toEqual(["mn:ctmun-2027", "mn:csmun"]);

    await handleMunsUpdate(press("mn:ctmun-2027"));
    expect(lastEdit().text).toContain("Регистрация: до 20 января 2027 г. — осталось 10 дней");
    expect(flat(lastEdit().reply_markup).map((b) => b.text)).toContain("Напомнить о дедлайне регистрации");

    await handleMunsUpdate(press("mn:dtmun-2027"));
    expect(tables.mun_reminders).toEqual([{ telegram_id: ME, mun_id: "tmun-2027", kind: "deadline", sent: [] }]);
    expect(calls.find((c) => c.method === "answerCallbackQuery" && c.p.text)?.p.text).toBe("Включено. Напомню за 3 дня и за день до дедлайна регистрации.");
    expect(lastEdit().text).toContain("Напоминания: о дедлайне — включено");

    // Рано — ничего; за 3 дня — напоминание; второй тик в тот же день — нет.
    expect(await runMunReminders(null, true, at("2027-01-12"))).toBe(0);
    vi.setSystemTime(at("2027-01-17"));
    sends.length = 0;
    expect(await runMunReminders(null, true, at("2027-01-17"))).toBe(1);
    expect(sends[0].text).toContain("<b>Через 3 дня — дедлайн регистрации</b>");
    expect(flat(sends[0].kb).map((b) => b.text)).toEqual(["Подать заявку", "Страница MUN", "Отключить напоминание"]);
    expect(await runMunReminders(null, true, at("2027-01-17"))).toBe(0);
    // Ночью не шлём.
    expect(await runMunReminders(null, true, new Date("2027-01-19T20:00:00Z"))).toBe(0);

    await handleMunsUpdate(press("mn:xtmun-2027", sends[0].text));
    expect(tables.mun_reminders).toEqual([]);
    const markup = calls.filter((c) => c.method === "editMessageReplyMarkup").at(-1)!.p.reply_markup;
    expect(flat(markup).at(-1)).toEqual({ text: "Карточка MUN", callback_data: "mn:ctmun-2027" });
  });

  it("/start mun_<id> — карточка новым сообщением; неизвестный MUN — подсказка", async () => {
    await handleMunsUpdate(msg("/start mun_smun"));
    expect(sends[0].text).toContain("<b>Samarkand MUN</b>");
    expect(flat(sends[0].kb).at(-1)?.text).toBe("Все MUNы");
    await handleMunsUpdate(msg("/start mun_nope"));
    expect(sends[1].text).toBe("Этого MUN уже нет. Ближайшие — /muns.");
    expect(await handleMunsUpdate(msg("/events"))).toBe(false);
  });

  it("нажал /stop — не пишем; MUN прошёл — подписка удаляется", async () => {
    tables.mun_reminders = [
      { telegram_id: ME, mun_id: "tmun-2027", kind: "start", sent: [] },
      { telegram_id: 888, mun_id: "tmun-2027", kind: "start", sent: [] },
    ];
    tables.tg_contacts = [{ telegram_id: 888, muted: true }];
    expect(await runMunReminders(null, true, at("2027-01-29"))).toBe(1);
    expect(sends.map((s) => s.chat)).toEqual([ME]);
    expect(sends[0].text).toContain("Завтра начинается MUN");
    await runMunReminders(null, true, at("2027-02-02"));
    expect(tables.mun_reminders).toEqual([]);
  });

  it("группа: список только с url-кнопками", async () => {
    const g = await munsGroupMessage();
    expect(g.text).toContain("Samarkand MUN</a> — 1 марта 2027 г. — Бесплатно");
    expect(flat(g.keyboard).every((b) => !b.callback_data)).toBe(true);
  });
});
