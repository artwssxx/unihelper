import { describe, expect, it } from "vitest";
import { applyCertificate, base64Length, bytesToBase64, certificateOutcome, prepareUpload } from "./certUpload";
import type { Profile } from "./types";

const NOW = new Date("2026-12-29T10:00:00Z");
const profile: Profile = {
  grade: 11, city: "Ташкент", gpa: 4.5, gpaScale: 5, ielts: 6, sat: null, achievementsText: "", bestAchievementLevel: "none",
  activitiesCount: 0, ledSomething: false, targetCountries: ["DE"], major: "cs", budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed",
  testProof: { sat: { official: true, date: "2025-05-01" } },
};

describe("base64 без btoa", () => {
  it("совпадает с Buffer для любых длин", () => {
    for (const n of [0, 1, 2, 3, 4, 5, 100, 8191, 8192, 30_000]) {
      const b = new Uint8Array(n).map((_, i) => (i * 37 + 11) & 255);
      expect(bytesToBase64(b)).toBe(Buffer.from(b).toString("base64"));
      expect(bytesToBase64(b).length).toBe(base64Length(n));
    }
  });
});

describe("файл на проверку", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  it("тип — по первым байтам, не по имени", () => {
    const ok = prepareUpload(png);
    expect(ok.ok && ok.file.mime).toBe("image/png");
    expect(ok.ok && ok.file.base64).toBe(Buffer.from(png).toString("base64"));
    expect(prepareUpload(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])).ok).toBe(true);
    expect(prepareUpload(new Uint8Array([1, 2, 3, 4]))).toEqual({ ok: false, error: "type" });
    expect(prepareUpload(new Uint8Array())).toEqual({ ok: false, error: "empty" });
  });
  it("больше лимита сервера (4,2 млн символов base64) — слишком большой", () => {
    const big = new Uint8Array(3_200_000);
    big.set(png);
    expect(prepareUpload(big)).toEqual({ ok: false, error: "too_big" });
    const fits = new Uint8Array(3_100_000);
    fits.set(png);
    expect(prepareUpload(fits).ok).toBe(true);
  });
});

describe("сертификат IELTS / SAT", () => {
  it("официальный отчёт без замечаний — подтверждён; запись в историю с датой экзамена", () => {
    const o = certificateOutcome("ielts", { kind: "official", date: "2026-06-10", ielts: { listening: 7, reading: 7.5, writing: 6.5, speaking: 7, overall: 7 }, analysis: { summary: "", strengths: [], weaknesses: [], plan: [], targetNote: "", ai: true } }, { now: NOW, id: "r1" });
    expect(o.check.status).toBe("verified");
    expect(o.check.score).toBe(7);
    expect(o.official).toBe(true);
    expect(o.record).toMatchObject({ id: "r1", exam: "ielts", date: "2026-06-10", kind: "official", source: "file" });
    expect(o.record?.sat).toBeUndefined();
  });

  it("не официальный или старый — балл есть, но с замечаниями и без «подтверждено»", () => {
    const self = certificateOutcome("sat", { kind: "self", date: "2026-03-01", sat: { math: 700, rw: 650, total: 1350 } }, { now: NOW });
    expect(self.check.status).toBe("warn");
    expect(self.check.score).toBe(1350);
    expect(self.official).toBe(false);
    const old = certificateOutcome("ielts", { kind: "official", date: "2023-01-10", ielts: { overall: 6.5 } }, { now: NOW });
    expect(old.official).toBe(false);
    expect(old.check.notes.join(" ")).toMatch(/больше 2 лет/);
  });

  it("балла нет: ИИ не ответил — просим повторить; дату не по формату не берём; запись не создаём", () => {
    const o = certificateOutcome("ielts", { kind: "official", date: "10 июня", note: "  " }, { now: NOW });
    expect(o.check.score).toBeNull();
    expect(o.check.date).toBeNull();
    expect(o.check.notes[0]).toMatch(/перегружено/);
    expect(o.record).toBeNull();
    expect(o.note).toBeNull();
  });

  it("запись в аккаунт: балл, отметка сертификата, история до 40, другие отметки остаются", () => {
    const o = certificateOutcome("ielts", { kind: "official", date: "2026-06-10", ielts: { overall: 7.5 } }, { now: NOW, id: "new" });
    const scores = Array.from({ length: 40 }, (_, i) => ({ id: String(i) }));
    const out = applyCertificate({ profile, scores, other: 1 }, "ielts", o);
    const p = out.profile as Profile;
    expect(p.ielts).toBe(7.5);
    expect(p.testProof).toEqual({ sat: { official: true, date: "2025-05-01" }, ielts: { official: true, date: "2026-06-10" } });
    expect((out.scores as { id: string }[]).length).toBe(40);
    expect((out.scores as { id: string }[]).at(-1)?.id).toBe("new");
    expect(out.other).toBe(1);
    // Без анкеты или без балла — ничего не меняем.
    expect(applyCertificate({ x: 1 }, "ielts", o)).toEqual({ x: 1 });
    const none = certificateOutcome("sat", { kind: "official", date: null }, { now: NOW });
    expect(applyCertificate({ profile }, "sat", none)).toEqual({ profile });
  });
});
