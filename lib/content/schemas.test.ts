import { describe, expect, it } from "vitest";
import { PROGRAMS } from "@/data/programs";
import { EVENTS } from "./events";
import { LESSONS } from "./lessons";
import { eventSchema, lessonSchema, programSchema } from "./schemas";

describe("схемы контента админки", () => {
  it("все программы из кода проходят схему", () => {
    for (const p of PROGRAMS) expect(programSchema.safeParse(p).success, p.id).toBe(true);
  });
  it("все ивенты из кода проходят схему", () => {
    for (const e of EVENTS) expect(eventSchema.safeParse(e).success, e.id).toBe(true);
  });
  it("все уроки из кода проходят схему", () => {
    for (const l of LESSONS) expect(lessonSchema.safeParse(l).success, l.id).toBe(true);
  });
  it("схема отклоняет неверные данные", () => {
    expect(programSchema.safeParse({ ...PROGRAMS[0], acceptanceRate: 3 }).success).toBe(false);
    expect(programSchema.safeParse({ ...PROGRAMS[0], id: "Плохой ID" }).success).toBe(false);
  });
});

import { POSTS } from "./posts";
import { postSchema } from "./schemas";
import { parseBody } from "@/components/site/Prose";

describe("блог", () => {
  it("статьи из кода проходят схему и имеют уникальные адреса", () => {
    for (const p of POSTS) expect(postSchema.safeParse(p).success, p.id).toBe(true);
    expect(new Set(POSTS.map((p) => p.id)).size).toBe(POSTS.length);
  });
  it("разбор текста: подзаголовки, списки, абзацы; HTML не исполняется", () => {
    const b = parseBody("Абзац один.\n\n## Заголовок\n\n- раз\n- два\n\n<script>alert(1)</script>");
    expect(b.map((x) => x.type)).toEqual(["p", "h", "ul", "p"]);
    expect(b[3]).toEqual({ type: "p", text: "<script>alert(1)</script>" });
  });
  it("разбор текста: «> » — цитата (строки склеиваются), смешанный блок — абзацы", () => {
    const b = parseBody("> Первая строка\n> вторая строка\n\n> цитата\nне цитата");
    expect(b[0]).toEqual({ type: "q", text: "Первая строка вторая строка" });
    expect(b.slice(1).map((x) => x.type)).toEqual(["p", "p"]);
  });
});

describe("участник команды (/admin/team)", () => {
  const filled = {
    id: "aziz-karimov", name: "Азиз Каримов", role: "Сооснователь · CEO", bio: "Отвечает за продукт и партнёрства со школами.",
    photo: "", highlights: ["IELTS 8.0", "", "Грант GKS 2025", "  "],
    links: { telegram: "@aziz", linkedin: "", instagram: null, email: "" },
    uz: { role: "", bio: "" }, en: { role: "", bio: "" }, order: 10, published: true,
  };
  it("заполненная форма из админки сохраняется: пустые ссылки, фото и строки достижений не мешают", async () => {
    const { teamMemberSchema } = await import("./schemas");
    const r = teamMemberSchema.safeParse(filled);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.photo).toBeNull();
      expect(r.data.highlights).toEqual(["IELTS 8.0", "Грант GKS 2025"]);
      expect(r.data.links).toEqual({ telegram: "@aziz", linkedin: null, instagram: null, email: null });
    }
  });
  it("понятные ошибки: кириллица в ID и короткий текст", async () => {
    const { teamMemberSchema } = await import("./schemas");
    const r = teamMemberSchema.safeParse({ ...filled, id: "азиз", bio: "коротко" });
    expect(r.success).toBe(false);
    const msg = r.success ? "" : r.error.issues.map((i) => i.message).join("; ");
    expect(msg).toContain("ID — латиница");
    expect(msg).toContain("минимум 10 символов");
  });
});
