import { describe, expect, it } from "vitest";
import type { Stored } from "./clientStore";
import { mergeStates } from "./stateMerge";

const prof = (city: string) => ({ city, grade: 10 }) as unknown as NonNullable<Stored["profile"]>;

describe("слияние браузера и аккаунта", () => {
  it("обычно анкета из аккаунта важнее браузера", () => {
    expect(mergeStates({ profile: prof("Самарканд") }, { profile: prof("Ташкент") }).profile?.city).toBe("Ташкент");
  });
  it("восстановленная сервером анкета — только запасная: браузер важнее, пометка не сохраняется", () => {
    const m = mergeStates({ profile: prof("Самарканд") }, { profile: prof("Ташкент"), _restored: true });
    expect(m.profile?.city).toBe("Самарканд");
    expect(JSON.parse(JSON.stringify(m))).not.toHaveProperty("_restored");
    // Браузер пуст — берём восстановленную.
    expect(mergeStates({}, { profile: prof("Ташкент"), _restored: true }).profile?.city).toBe("Ташкент");
  });
  it("профориентация: более свежая копия теста, с любой стороны", () => {
    const old = { answers: { r1: 2 }, updatedAt: "2026-12-01T00:00:00Z" };
    const fresh = { answers: { r1: 5, i1: 4 }, updatedAt: "2026-12-05T00:00:00Z", finishedAt: "2026-12-05T00:00:00Z", code: "IRC" };
    expect(mergeStates({ career: fresh }, { career: old }).career).toEqual(fresh);
    expect(mergeStates({ career: old }, { career: fresh }).career).toEqual(fresh);
    expect(mergeStates({ career: old }, {}).career).toEqual(old);
  });
  it("заметки к урокам: по каждому уроку — более свежая запись", () => {
    const m = mergeStates(
      { lessonNotes: { a: { text: "браузер", updatedAt: "2026-12-10T00:00:00Z" }, b: { text: "только тут", updatedAt: "2026-12-01T00:00:00Z" } } },
      { lessonNotes: { a: { text: "аккаунт", updatedAt: "2026-12-05T00:00:00Z" } } },
    );
    expect(m.lessonNotes?.a.text).toBe("браузер");
    expect(m.lessonNotes?.b.text).toBe("только тут");
    expect(mergeStates({}, {}).lessonNotes).toBeUndefined();
  });
  it("таймер учёбы: сессии с обоих устройств, удалённые не возвращаются", () => {
    const x = (id: string, min: number) => ({ id, subject: "ielts" as const, start: "2026-12-28T05:00:00.000Z", min, mode: "stopwatch" as const });
    const m = mergeStates({ studySessions: [x("st-a", 10), x("st-b", 5)], removed: ["st-b"] }, { studySessions: [x("st-c", 20)] });
    expect(m.studySessions?.map((s) => s.id).sort()).toEqual(["st-a", "st-c"]);
    expect(mergeStates({}, {}).studySessions).toBeUndefined();
  });
});
