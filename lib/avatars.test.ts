import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AVATAR_HEX, AVATAR_PHOTO, AVATAR_PRESETS, AVATAR_UPLOAD, avatarImageType, avatarInitials, isAvatarChoice, isPhotoAvatar, isPresetId, photoSource, presetById, resolveAvatar, safePhotoUrl, type AvColor } from "./avatars";

describe("готовые аватары", () => {
  it("12 рисунков с уникальными id, подходящими под проверку базы", () => {
    expect(AVATAR_PRESETS).toHaveLength(12);
    const ids = AVATAR_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    // user_state.avatar: check (avatar ~ '^[a-z0-9-]{2,24}$') — миграция 0052.
    for (const id of [...ids, AVATAR_PHOTO]) expect(id).toMatch(/^[a-z0-9-]{2,24}$/);
  });
  it("все цвета рисунков есть в палитре, у каждого — подпись", () => {
    const colors = new Set(Object.keys(AVATAR_HEX));
    for (const p of AVATAR_PRESETS) {
      expect(p.label.length).toBeGreaterThan(2);
      expect(colors.has(p.bg)).toBe(true);
      for (const l of p.layers) {
        for (const s of l.shapes) {
          const used = [("fill" in s ? s.fill : undefined), ("stroke" in s ? s.stroke : undefined)].filter(Boolean) as AvColor[];
          expect(used.length, `${p.id}: фигура без цвета`).toBeGreaterThan(0);
          for (const c of used) expect(colors.has(c), `${p.id}: ${c}`).toBe(true);
        }
      }
    }
  });
  it("палитра приложения совпадает с токенами --av-* сайта", () => {
    const css = readFileSync(path.join(process.cwd(), "app", "globals.css"), "utf8");
    const tokens = Object.fromEntries([...css.matchAll(/--av-([a-z0-9]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2].toLowerCase()]));
    expect(tokens).toEqual(Object.fromEntries(Object.entries(AVATAR_HEX).map(([k, v]) => [k, v.toLowerCase()])));
  });
  it("поиск по id", () => {
    expect(presetById("fox-cap")?.label).toBe("Юни в шапочке");
    expect(presetById("nope")).toBeNull();
    expect(presetById(null)).toBeNull();
    expect(isPresetId("stars")).toBe(true);
    expect(isPresetId("photo")).toBe(false);
  });
});

describe("выбор аватара", () => {
  it("можно сохранить рисунок, фото или ничего", () => {
    expect(isAvatarChoice("fox-crown")).toBe(true);
    expect(isAvatarChoice(AVATAR_PHOTO)).toBe(true);
    expect(isAvatarChoice(null)).toBe(true);
    expect(isAvatarChoice("https://t.me/i/userpic/320/x.jpg")).toBe(false);
    expect(isAvatarChoice("fox-unknown")).toBe(false);
    expect(isAvatarChoice(undefined)).toBe(false);
  });
  it("фото — только https с серверов Telegram и Google", () => {
    expect(photoSource("https://t.me/i/userpic/320/abc.jpg")).toBe("telegram");
    expect(photoSource("https://cdn4.telegram.org/file/abc.jpg")).toBe("telegram");
    expect(photoSource("https://cdn4.telesco.pe/file/abc.jpg")).toBe("telegram");
    expect(photoSource("https://lh3.googleusercontent.com/a/abc=s96-c")).toBe("google");
    expect(photoSource("http://t.me/i/userpic/320/abc.jpg")).toBeNull();
    expect(photoSource("https://evil.com/t.me/abc.jpg")).toBeNull();
    expect(photoSource("https://t.me.evil.com/abc.jpg")).toBeNull();
    expect(photoSource("https://user:pw@t.me/abc.jpg")).toBeNull();
    expect(photoSource("javascript:alert(1)")).toBeNull();
    expect(photoSource("https://t.me/" + "a".repeat(700))).toBeNull();
    expect(photoSource(null)).toBeNull();
    expect(safePhotoUrl("https://T.ME/i/userpic/320/abc.jpg")).toBe("https://t.me/i/userpic/320/abc.jpg");
  });
  it("показ: рисунок, фото по выбору, иначе буквы", () => {
    const photo = "https://t.me/i/userpic/320/abc.jpg";
    expect(resolveAvatar("fox-cap", photo)).toBe("fox-cap");
    expect(resolveAvatar(AVATAR_PHOTO, photo)).toBe(photo);
    expect(resolveAvatar(AVATAR_PHOTO, null)).toBeNull();
    expect(resolveAvatar(AVATAR_PHOTO, "https://evil.com/x.jpg")).toBeNull();
    // Фото есть, но ученик его не выбирал — не показываем.
    expect(resolveAvatar(null, photo)).toBeNull();
    expect(resolveAvatar("bad-id", photo)).toBeNull();
    expect(isPhotoAvatar(photo)).toBe(true);
    expect(isPhotoAvatar("fox-cap")).toBe(false);
  });
  it("буквы имени", () => {
    expect(avatarInitials("Азиз Каримов")).toBe("АК");
    expect(avatarInitials("madina")).toBe("M");
    expect(avatarInitials("aziz.k@mail.ru")).toBe("AK");
    expect(avatarInitials("")).toBe("U");
    expect(avatarInitials(null)).toBe("U");
  });
});

describe("своё фото", () => {
  const ok = "https://abcdefghij.supabase.co/storage/v1/object/public/avatars/0b6a3c1e-2f4d-4a5b-9c8d-7e6f5a4b3c2d/a1b2c3d4e5f6a7b8c9.webp";
  it("принимается только наше хранилище avatars с папкой ученика и .webp", () => {
    expect(photoSource(ok)).toBe("upload");
    expect(photoSource(ok.replace("/avatars/", "/event-covers/"))).toBeNull();
    expect(photoSource(ok.replace(".webp", ".svg"))).toBeNull();
    expect(photoSource(`${ok}?x=1`)).toBeNull();
    expect(photoSource(ok.replace("https:", "http:"))).toBeNull();
    expect(photoSource("https://evil.com/storage/v1/object/public/avatars/0b6a3c1e-2f4d-4a5b-9c8d-7e6f5a4b3c2d/a1b2c3d4e5f6.webp")).toBeNull();
  });
  it("выбор upload показывает своё фото, photo — не может подменить своё фото", () => {
    expect(isAvatarChoice(AVATAR_UPLOAD)).toBe(true);
    expect(resolveAvatar(AVATAR_UPLOAD, null, ok)).toBe(ok);
    expect(resolveAvatar(AVATAR_UPLOAD, ok, null)).toBeNull();
    expect(resolveAvatar(AVATAR_PHOTO, ok, null)).toBeNull();
    expect(resolveAvatar(AVATAR_UPLOAD, null, "https://t.me/i/userpic/320/x.jpg")).toBeNull();
  });
  it("тип картинки по байтам", () => {
    expect(avatarImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(avatarImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    expect(avatarImageType(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull();
    expect(avatarImageType(new TextEncoder().encode("<svg"))).toBeNull();
  });
});
