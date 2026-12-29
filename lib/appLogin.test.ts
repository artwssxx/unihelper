import { describe, expect, it } from "vitest";
import { APP_LOGIN_PICKUP_MS, appLoginKeyboard, appLoginLink, appLoginPrompt, appLoginStatus, isAppLoginId, parseAppLoginCallback, parseAppLoginStart } from "./appLogin";

const ID = "AbCdEfGhIjKlMnOpQrSt_-";

describe("app login via bot", () => {
  it("accepts only 22-char base64url ids in /start", () => {
    expect(isAppLoginId(ID)).toBe(true);
    expect(parseAppLoginStart(`al_${ID}`)).toBe(ID);
    expect(parseAppLoginStart(`al_${ID}x`)).toBeNull();
    expect(parseAppLoginStart(`al_short`)).toBeNull();
    expect(parseAppLoginStart(`ev_${ID}`)).toBeNull();
    expect(parseAppLoginStart(`al_${ID.slice(0, 21)}!`)).toBeNull();
  });
  it("builds a start link within Telegram limits", () => {
    const link = appLoginLink("@unihelperapp_bot", ID);
    expect(link).toBe(`https://t.me/unihelperapp_bot?start=al_${ID}`);
    expect(`al_${ID}`.length).toBeLessThanOrEqual(64);
  });
  it("parses confirm / deny buttons and fits callback_data", () => {
    expect(parseAppLoginCallback(`al:ok:${ID}`)).toEqual({ ok: true, id: ID });
    expect(parseAppLoginCallback(`al:no:${ID}`)).toEqual({ ok: false, id: ID });
    expect(parseAppLoginCallback(`al:yes:${ID}`)).toBeNull();
    expect(parseAppLoginCallback(undefined)).toBeNull();
    for (const row of appLoginKeyboard(ID).inline_keyboard) for (const b of row) expect(new TextEncoder().encode(b.callback_data).length).toBeLessThanOrEqual(64);
  });
  it("expires pending and unclaimed requests", () => {
    const now = Date.parse("2026-12-29T10:00:00Z");
    expect(appLoginStatus(null, now)).toBe("expired");
    expect(appLoginStatus({ status: "pending", expires_at: "2026-12-29T10:01:00Z" }, now)).toBe("pending");
    expect(appLoginStatus({ status: "pending", expires_at: "2026-12-29T09:59:00Z" }, now)).toBe("expired");
    expect(appLoginStatus({ status: "approved", expires_at: "2026-12-29T09:59:00Z", decided_at: new Date(now - 60_000).toISOString() }, now)).toBe("approved");
    expect(appLoginStatus({ status: "approved", expires_at: "x", decided_at: new Date(now - APP_LOGIN_PICKUP_MS - 1).toISOString() }, now)).toBe("expired");
    expect(appLoginStatus({ status: "denied", expires_at: "x" }, now)).toBe("denied");
    expect(appLoginStatus({ status: "used", expires_at: "x" }, now)).toBe("used");
    expect(appLoginStatus({ status: "weird", expires_at: "x" }, now)).toBe("expired");
  });
  it("escapes names in the prompt", () => {
    const t = appLoginPrompt("<b>Aziz</b>", "a&b@example.com");
    expect(t).toContain("&lt;b&gt;Aziz&lt;/b&gt;");
    expect(t).toContain("a&amp;b@example.com");
    expect(t).toContain("Это не я");
  });
});
