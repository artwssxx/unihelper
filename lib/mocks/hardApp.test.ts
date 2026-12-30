import { describe, expect, it } from "vitest";
import { BLUR_GRACE_MS, appGuard, appHardAllowed, hardRemaining } from "./hardApp";

describe("appHardAllowed", () => {
  it("только полный мок SAT, IELTS Reading и Listening", () => {
    expect(appHardAllowed("math", { kind: "full" })).toBe(true);
    expect(appHardAllowed("rw", { kind: "full" })).toBe(true);
    expect(appHardAllowed("reading", { kind: "full" })).toBe(true);
    expect(appHardAllowed("listening", { kind: "full" })).toBe(true);
    expect(appHardAllowed("listening", { kind: "lpart" })).toBe(false);
    expect(appHardAllowed("math", { kind: "module" })).toBe(false);
    expect(appHardAllowed("reading", { kind: "passage" })).toBe(false);
    expect(appHardAllowed("writing", { kind: "full" })).toBe(false);
  });
});

describe("hardRemaining", () => {
  it("считает по сроку сервера с поправкой на часы телефона", () => {
    // Сервер на 30 с впереди телефона: попытку получили в 1000 (телефон), сервер тогда показывал 31000.
    const deadline = 31_000 + 35 * 60_000;
    expect(hardRemaining(deadline, 31_000, 1_000, 1_000)).toBe(35 * 60);
    expect(hardRemaining(deadline, 31_000, 1_000, 61_000)).toBe(35 * 60 - 60);
    expect(hardRemaining(deadline, 31_000, 1_000, 1_000 + 40 * 60_000)).toBe(0);
    expect(hardRemaining(null, 0, 0, 0)).toBe(0);
  });
});

describe("appGuard", () => {
  it("ушёл из приложения — сразу прерывание", () => {
    expect(appGuard({ awayAt: null }, "background", 0).violation).toBe("tab_hidden");
  });
  it("шторка ненадолго прощается, надолго — прерывание", () => {
    const away = appGuard({ awayAt: null }, "blur", 1000);
    expect(away).toEqual({ state: { awayAt: 1000 }, violation: null });
    expect(appGuard(away.state, "focus", 1000 + BLUR_GRACE_MS - 1).violation).toBeNull();
    expect(appGuard(away.state, "active", 1000 + BLUR_GRACE_MS + 1).violation).toBe("blur");
  });
  it("повторное «inactive» не сдвигает начало ухода; без ухода возврат ничего не делает", () => {
    const a = appGuard({ awayAt: 500 }, "inactive", 900);
    expect(a.state.awayAt).toBe(500);
    expect(appGuard({ awayAt: null }, "active", 5000)).toEqual({ state: { awayAt: null }, violation: null });
  });
  it("ушёл в фон после шторки — прерывание «вышел из приложения»", () => {
    expect(appGuard({ awayAt: 100 }, "background", 200)).toEqual({ state: { awayAt: null }, violation: "tab_hidden" });
  });
});
