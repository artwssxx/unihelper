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
});
