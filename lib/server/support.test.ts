import { beforeEach, describe, expect, it, vi } from "vitest";

// Поддержка целиком без сети: база — в памяти (тот же набор вызовов supabase-js, что у кода), Telegram — запись вызовов.
// Сценарий: ученик пишет → карточка всей команде → «Ответить» → ответ текстом → ученику уведомление и сообщение в бот,
// карточки у команды обновлены → ученик дописывает → свежая карточка → «Закрыть». Плюс лимит и «нет таблицы».

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const files: Record<string, Uint8Array> = {};
let missingTables = false;
let seq = 0;

class Q {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: Row | Row[] | null = null;
  private wantCount = false;
  private head = false;
  private ord: { col: string; asc: boolean } | null = null;
  private lim: [number, number] | null = null;
  private returning = false;
  constructor(private t: string) {}
  select(_c?: string, o?: { count?: string; head?: boolean }) {
    if (this.op !== "select") this.returning = true;
    if (o?.count) this.wantCount = true;
    if (o?.head) this.head = true;
    return this;
  }
  insert(p: Row | Row[]) { this.op = "insert"; this.payload = p; return this; }
  update(p: Row) { this.op = "update"; this.payload = p; return this; }
  upsert(p: Row) { this.op = "upsert"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  gte(c: string, v: string) { this.filters.push((r) => String(r[c]) >= v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  is(c: string, v: null) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not(c: string, _op: string, v: null) { this.filters.push((r) => (r[c] ?? null) !== v); return this; }
  order(col: string, o?: { ascending?: boolean }) { this.ord = { col, asc: o?.ascending !== false }; return this; }
  limit(n: number) { this.lim = [0, n - 1]; return this; }
  range(a: number, b: number) { this.lim = [a, b]; return this; }
  maybeSingle() { return this.run().then((r) => ({ ...r, data: Array.isArray(r.data) ? r.data[0] ?? null : r.data })); }
  single() { return this.run().then((r) => ({ ...r, data: Array.isArray(r.data) ? r.data[0] ?? null : r.data })); }
  then<T>(ok: (v: { data: unknown; error: unknown; count?: number }) => T, bad?: (e: unknown) => T) { return this.run().then(ok, bad); }
  private async run(): Promise<{ data: unknown; error: unknown; count?: number }> {
    if (missingTables && this.t.startsWith("support_")) return { data: null, error: { code: "PGRST205", message: "Could not find the table in the schema cache" } };
    const all = (tables[this.t] ??= []);
    const hit = all.filter((r) => this.filters.every((f) => f(r)));
    const now = new Date(Date.now() + seq++).toISOString();
    if (this.op === "insert") {
      const rows = (Array.isArray(this.payload) ? this.payload : [this.payload!]).map((p) => ({ id: crypto.randomUUID(), created_at: now, updated_at: now, status: "open", staff_messages: [], screenshot: null, ...p }));
      all.push(...rows);
      return { data: this.returning ? rows : null, error: null };
    }
    if (this.op === "upsert") {
      const p = this.payload as Row;
      const cur = all.find((r) => r.telegram_id === p.telegram_id && r.kind === p.kind);
      if (cur) Object.assign(cur, p);
      else all.push({ ...p });
      return { data: null, error: null };
    }
    if (this.op === "update") {
      hit.forEach((r) => Object.assign(r, this.payload));
      return { data: this.returning ? hit : null, error: null };
    }
    if (this.op === "delete") {
      tables[this.t] = all.filter((r) => !hit.includes(r));
      return { data: null, error: null };
    }
    let out = [...hit];
    if (this.ord) { const { col, asc } = this.ord; out.sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1)); }
    const count = out.length;
    if (this.lim) out = out.slice(this.lim[0], this.lim[1] + 1);
    return { data: this.head ? null : out, error: null, count: this.wantCount ? count : undefined };
  }
}

const db = {
  from: (t: string) => new Q(t),
  storage: {
    from: () => ({
      upload: async (path: string, bytes: Uint8Array) => { files[path] = bytes; return { error: null }; },
      createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://signed.example/${path}` } }),
    }),
  },
};

const calls: { method: string; p: Record<string, unknown> }[] = [];
const notes: { user: string; title: string; body?: string | null; link?: string | null }[] = [];
let msgId = 100;

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void fn() }));
vi.mock("./supabase", () => ({ supabaseAdmin: () => db }));
vi.mock("./notifications", () => ({ addNotification: async (user: string, n: { title: string; body?: string | null; link?: string | null }) => void notes.push({ user, ...n }) }));
vi.mock("./tgBot", () => {
  const tg = async (method: string, p: Record<string, unknown>) => {
    calls.push({ method, p });
    return { ok: true, result: { message_id: ++msgId } };
  };
  return {
    tg,
    send: (chat: number, text: string, keyboard?: unknown) => tg("sendMessage", { chat_id: chat, text, reply_markup: keyboard }),
    tgUpload: async (method: string, fields: Record<string, unknown>) => tg(method, fields),
  };
});

const { createTicket, myTickets, userFollowUp, adminTickets, screenshotUrl } = await import("./support");
const { handleSupportUpdate } = await import("./tgSupport");

const USER = "11111111-2222-4333-8444-555555555555";
const STAFF = [7001, 7002];
const ctx = { path: "/mocks", platform: "tg" as const, appVersion: null, lang: "ru" as const };
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const flush = () => new Promise((r) => setTimeout(r, 0));
const sent = (method: string) => calls.filter((c) => c.method === method);
const cb = (from: number, data: string) => ({ update_id: 1, callback_query: { id: "cb", from: { id: from, username: `staff${from}` }, data, message: { message_id: 1, chat: { id: from, type: "private" }, date: 0 } } });
const msg = (from: number, text: string) => ({ update_id: 2, message: { message_id: 2, date: 0, text, from: { id: from, username: `staff${from}`, first_name: "Staff" }, chat: { id: from, type: "private" } } });

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  calls.length = 0;
  notes.length = 0;
  missingTables = false;
  tables.bot_staff = STAFF.map((id) => ({ telegram_id: id, role: "admin" }));
  tables.user_state = [{ user_id: USER, display_name: "Ученик", telegram_username: "pupil", telegram_id: 9001, tg_notify: true, data: { contact: { fullName: "Аня Ученица" } } }];
});

describe("поддержка: обращение → команда → ответ", () => {
  it("весь путь от обращения до закрытия", async () => {
    const r = await createTicket(USER, { kind: "bug", text: "Тема не меняется, язык меняется", context: ctx, shot: { bytes: png, type: "image/png" } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    await flush();
    const id = r.ticket.id;
    // Карточка — каждому из команды, скриншот — ответом на неё; ученик в обращении — по имени из анкеты.
    const cards = sent("sendMessage").filter((c) => STAFF.includes(c.p.chat_id as number));
    expect(cards).toHaveLength(2);
    expect(String(cards[0].p.text)).toContain("Аня Ученица");
    expect(String(cards[0].p.text)).toContain("@pupil");
    expect(sent("sendPhoto")).toHaveLength(2);
    expect(Object.keys(files)[0]).toMatch(new RegExp(`^${USER}/${id}-[0-9a-f]{6}\\.png$`));
    expect(tables.support_tickets[0].staff_messages).toHaveLength(2);
    expect(r.ticket.has_screenshot).toBe(true);

    // Не из команды — кнопки не работают.
    calls.length = 0;
    expect(await handleSupportUpdate(cb(5555, `hd:r:${id}`) as never)).toBe(true);
    expect(sent("answerCallbackQuery")[0].p.text).toContain("Только для команды");

    // «Ответить» → следующее сообщение — ответ ученику.
    calls.length = 0;
    expect(await handleSupportUpdate(cb(7001, `hd:r:${id}`) as never)).toBe(true);
    expect(tables.bot_drafts?.[0]).toMatchObject({ telegram_id: 7001, kind: "support" });
    expect(await handleSupportUpdate(msg(7001, "Спасибо! Уже чиним, тема заработает в обновлении.") as never)).toBe(true);
    expect(tables.support_replies).toHaveLength(1);
    expect(tables.support_replies[0]).toMatchObject({ author: "staff", by_name: "@staff7001", via: "bot" });
    expect(tables.support_tickets[0].status).toBe("answered");
    expect(tables.bot_drafts).toHaveLength(0);
    expect(notes[0]).toMatchObject({ user: USER, title: "Ответ поддержки UniHelper", link: `/support#${id}` });
    expect(sent("sendMessage").some((c) => c.p.chat_id === 9001 && String(c.p.text).includes("Уже чиним"))).toBe(true);
    expect(sent("editMessageText")).toHaveLength(2);

    // Обычное сообщение после ответа — не перехватываем.
    expect(await handleSupportUpdate(msg(7001, "Привет, бот") as never)).toBe(false);

    // Ученик видит ответ без имени из команды.
    const mine = await myTickets(USER);
    expect(mine?.[0].replies[0]).toEqual(expect.objectContaining({ author: "staff", text: "Спасибо! Уже чиним, тема заработает в обновлении." }));
    expect(mine?.[0].replies[0]).not.toHaveProperty("by");

    // Ученик дописал → снова ждёт ответа, старые карточки без кнопок, новая — каждому.
    calls.length = 0;
    expect(await userFollowUp(USER, id, "А когда обновление?", "site")).toEqual({ ok: true });
    await flush();
    expect(tables.support_tickets[0].status).toBe("open");
    expect(sent("editMessageText")).toHaveLength(2);
    expect(sent("editMessageText").every((c) => c.p.reply_markup === undefined && String(c.p.text).includes("актуальная карточка ниже"))).toBe(true);
    expect(sent("sendMessage").filter((c) => STAFF.includes(c.p.chat_id as number))).toHaveLength(2);
    expect(await userFollowUp("someone-else", id, "Чужое обращение", "site")).toEqual({ ok: false, error: "not_found" });

    // «Закрыть» → закрыто, дописать уже нельзя.
    expect(await handleSupportUpdate(cb(7002, `hd:x:${id}`) as never)).toBe(true);
    expect(tables.support_tickets[0]).toMatchObject({ status: "closed", closed_by: "@staff7002" });
    expect(await userFollowUp(USER, id, "Ещё вопрос по теме", "site")).toEqual({ ok: false, error: "closed" });

    // Админка: список и временная ссылка на скриншот.
    const list = await adminTickets("closed");
    expect(list?.items[0]).toMatchObject({ id, screenshot: true, user_name: "Аня Ученица" });
    expect(await screenshotUrl(id)).toMatch(/^https:\/\/signed\.example\//);
  });

  it("/cancel отменяет ответ, /support показывает команде открытые обращения", async () => {
    const r = await createTicket(USER, { kind: "question", text: "Как привязать Telegram?", context: ctx });
    if (!r.ok) throw new Error("no ticket");
    await handleSupportUpdate(cb(7001, `hd:r:${r.ticket.id}`) as never);
    calls.length = 0;
    expect(await handleSupportUpdate(msg(7001, "/cancel") as never)).toBe(true);
    expect(tables.bot_drafts).toHaveLength(0);
    expect(tables.support_replies ?? []).toHaveLength(0);
    calls.length = 0;
    expect(await handleSupportUpdate(msg(7001, "/support") as never)).toBe(true);
    expect(sent("sendMessage").some((c) => String(c.p.text).includes("Как привязать Telegram?"))).toBe(true);
    // Ученику /support — кнопка открыть поддержку в мини-приложении.
    calls.length = 0;
    expect(await handleSupportUpdate(msg(9001, "/support") as never)).toBe(true);
    expect(JSON.stringify(sent("sendMessage")[0].p.reply_markup)).toContain("support");
  });

  it("не больше 5 обращений в сутки", async () => {
    for (let i = 0; i < 5; i++) expect((await createTicket(USER, { kind: "idea", text: `Идея номер ${i}`, context: ctx })).ok).toBe(true);
    expect(await createTicket(USER, { kind: "idea", text: "Шестая идея", context: ctx })).toEqual({ ok: false, error: "limit" });
  });

  it("миграция не применена — «недоступно», без падений", async () => {
    missingTables = true;
    expect(await createTicket(USER, { kind: "bug", text: "Что-то сломалось", context: ctx })).toEqual({ ok: false, error: "unavailable" });
    expect(await myTickets(USER)).toBeNull();
    expect(await adminTickets("open")).toBeNull();
    expect(await handleSupportUpdate(msg(7001, "обычный текст") as never)).toBe(false);
  });
});
