// Правила единого вида приложения (mobile/src), проверяемые по исходникам: чтобы новые экраны
// не возвращали то, что уже исправили при разборе интерфейса.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(process.cwd(), "mobile/src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(f) ? [p] : [];
  });
}
const all = files(ROOT).map((p) => ({ p: path.relative(ROOT, p), s: readFileSync(p, "utf8") }));

describe("приложение: единые правила интерфейса", () => {
  it("«Назад» — круглая кнопка BackButton, а не мелкая текстовая ссылка", () => {
    const bad = all.filter(({ s }) => /<Icon name="back"[^>]*\/>\s*<Txt[^>]*>\s*(Назад|Уроки|Ещё)\s*<\/Txt>/.test(s)).map((f) => f.p);
    expect(bad).toEqual([]);
  });

  it("центральная кнопка «Учиться» — не плюс в закрытом состоянии", () => {
    const tab = all.find((f) => f.p === path.join("ui", "TabBar.tsx"))!.s;
    expect(tab).toMatch(/style={cap}><Icon name="book"/);
  });

  it("в тексте интерфейса нет эмодзи (иконки — штриховые SVG)", () => {
    const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const bad = all.filter(({ s }) => s.split("\n").some((l) => !l.trim().startsWith("//") && emoji.test(l))).map((f) => f.p);
    expect(bad).toEqual([]);
  });

  it("хард-режим мока: экран не гаснет и скриншоты запрещены", () => {
    const run = all.find((f) => f.p === path.join("app", "mocks", "run.tsx"))!.s;
    expect(run).toMatch(/usePreventScreenCapture/);
    expect(run).toMatch(/activateKeepAwakeAsync/);
    expect(run).toMatch(/appGuard\(/);
  });
});
