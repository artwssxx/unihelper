import { describe, expect, it } from "vitest";
import { LIMITS, PRO_PRICE, PRO_PRICE_LABEL, TRIAL_DAYS, TRIAL_SINCE, trialEligible } from "./plans";

describe("тарифы", () => {
  it("Pro — один вариант: 30 000 сум в месяц (как сумма в pro_launch_payments)", () => {
    expect(PRO_PRICE).toBe(30_000);
    expect(PRO_PRICE_LABEL).toBe("30 000 сум");
  });
  it("пробный Pro — 3 дня, только аккаунтам, созданным после запуска платного Pro", () => {
    expect(TRIAL_DAYS).toBe(3);
    expect(trialEligible(new Date(TRIAL_SINCE + 60_000).toISOString())).toBe(true);
    expect(trialEligible(new Date(TRIAL_SINCE - 60_000).toISOString())).toBe(false);
    expect(trialEligible(null)).toBe(false);
    expect(trialEligible(undefined)).toBe(false);
  });
  it("Pro снимает лимиты Free", () => {
    expect(LIMITS.pro.satMocksPerMonth).toBeGreaterThan(LIMITS.free.satMocksPerMonth);
    expect(LIMITS.pro.hardMode).toBe(true);
    expect(LIMITS.free.hardMode).toBe(false);
  });
});
