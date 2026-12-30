// Аватары участников: 12 готовых рисунков в фирменном стиле (Юни в разных шапках и спокойные узоры)
// и фото профиля из Telegram или Google — только по выбору ученика. Своих фото не загружаем: участники — несовершеннолетние.
// Рисунки — данными (фигуры SVG и ключи цветов), чтобы сайт (components/avatar) и приложение (mobile/src/ui/AvatarArt)
// рисовали одно и то же. Цвета на сайте — токены --av-* в app/globals.css, в приложении — AVATAR_HEX (сверено тестом).
// Голова лиса — те же контуры, что у Юни (components/brand/foxParts.tsx, сцена 1000×900), без анимаций.
// Чистые функции, без DOM и пакетов (общий код с приложением).

/** Цвета рисунков: ключ → hex. Те же значения — токены --av-<ключ> в globals.css (тест сверяет). */
export const AVATAR_HEX = {
  fur: "#ee7f4f",
  cream: "#fff4ea",
  blush: "#f6b496",
  ink: "#111834",
  white: "#ffffff",
  tongue: "#f07a62",
  cap: "#1d2750",
  capband: "#111834",
  caphi: "#2a3566",
  blue: "#2f62e8",
  blue2: "#2449b8",
  orange: "#ee8a5c",
  orange2: "#c9562a",
  green: "#1f7a3d",
  green2: "#17602f",
  indigo: "#4b4ddb",
  indigo2: "#3335b0",
  navy: "#111834",
  red: "#c4532a",
  red2: "#9c3d1b",
  gold: "#f6c45f",
  gold2: "#e39a2e",
  sky: "#a9b8ee",
  mint: "#bfe8d2",
  peach: "#fdebe2",
} as const;
export type AvColor = keyof typeof AVATAR_HEX;

export type AvShape =
  | { k: "path"; d: string; fill?: AvColor; stroke?: AvColor; sw?: number; op?: number }
  | { k: "circle"; cx: number; cy: number; r: number; fill?: AvColor; stroke?: AvColor; sw?: number; op?: number }
  | { k: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill?: AvColor; op?: number }
  | { k: "rect"; x: number; y: number; w: number; h: number; rx?: number; fill?: AvColor; op?: number; rot?: number };
/** Слой: фигуры и необязательное преобразование (SVG transform). */
export type AvLayer = { tf?: string; shapes: AvShape[] };
export type AvatarPreset = { id: string; label: string; bg: AvColor; layers: AvLayer[] };

// ── Голова Юни (координаты сцены лиса) ──
/** Голова лиса в кадре 100×100: чуть ниже центра, уши и шапка помещаются в круг. */
const HEAD_TF = "translate(50 60) scale(0.2) translate(-500 -410)";

const EARS: AvShape[] = [
  { k: "path", d: "M376,356 L342,228 C338,210 354,200 368,210 L470,290 Z", fill: "fur" },
  { k: "path", d: "M388,332 L370,252 L428,298 Z", fill: "cream" },
  { k: "path", d: "M624,356 L658,228 C662,210 646,200 632,210 L530,290 Z", fill: "fur" },
  { k: "path", d: "M612,332 L630,252 L572,298 Z", fill: "cream" },
];
const FACE: AvShape[] = [
  { k: "path", d: "M500,276 C590,276 648,330 652,410 C654,452 640,486 618,508 L664,536 C620,566 566,582 500,582 C434,582 380,566 336,536 L382,508 C360,486 346,452 348,410 C352,330 410,276 500,276 Z", fill: "fur" },
  { k: "path", d: "M366,470 C384,524 434,568 500,570 C566,568 616,524 634,470 C604,506 566,516 540,504 C528,526 514,534 500,534 C486,534 472,526 460,504 C434,516 396,506 366,470 Z", fill: "cream" },
  { k: "ellipse", cx: 412, cy: 486, rx: 22, ry: 12, fill: "blush", op: 0.75 },
  { k: "ellipse", cx: 588, cy: 486, rx: 22, ry: 12, fill: "blush", op: 0.75 },
];
const EYES: AvShape[] = [
  { k: "ellipse", cx: 446, cy: 440, rx: 22, ry: 27, fill: "ink" },
  { k: "circle", cx: 454, cy: 430, r: 8, fill: "white" },
  { k: "circle", cx: 441, cy: 452, r: 3.5, fill: "white", op: 0.8 },
  { k: "ellipse", cx: 554, cy: 440, rx: 22, ry: 27, fill: "ink" },
  { k: "circle", cx: 562, cy: 430, r: 8, fill: "white" },
  { k: "circle", cx: 549, cy: 452, r: 3.5, fill: "white", op: 0.8 },
];
const HAPPY_EYES: AvShape[] = [
  { k: "path", d: "M422,450 Q446,416 470,450", stroke: "ink", sw: 11 },
  { k: "path", d: "M530,450 Q554,416 578,450", stroke: "ink", sw: 11 },
];
const NOSE: AvShape = { k: "path", d: "M484,490 C484,480 516,480 516,490 C516,500 506,507 500,507 C494,507 484,500 484,490 Z", fill: "ink" };
const MOUTH: AvShape[] = [
  { k: "path", d: "M474,516 C482,544 518,544 526,516 C514,522 486,522 474,516 Z", fill: "ink" },
  { k: "path", d: "M486,530 C492,540 508,540 514,530 C508,526 492,526 486,530 Z", fill: "tongue" },
];
const SMILE: AvShape[] = [
  { k: "path", d: "M466,514 C474,560 526,560 534,514 C516,523 484,523 466,514 Z", fill: "ink" },
  { k: "path", d: "M482,538 C490,553 510,553 518,538 C510,532 490,532 482,538 Z", fill: "tongue" },
];
/** Академическая шапочка Юни; кисточка — цветом, который виден на фоне. */
const gradCap = (tassel: AvColor): AvShape[] => [
  { k: "path", d: "M446,300 L446,340 C476,360 560,360 594,338 L594,298 Z", fill: "capband" },
  { k: "path", d: "M370,284 L516,232 L664,282 L518,334 Z", fill: "cap" },
  { k: "path", d: "M370,284 L516,232 L664,282 L516,262 Z", fill: "caphi" },
  { k: "path", d: "M517,283 C580,292 628,300 646,318 L646,350", stroke: tassel, sw: 7 },
  { k: "path", d: "M636,350 h20 l6,40 c0,8 -32,8 -32,0 Z", fill: tassel },
  { k: "circle", cx: 517, cy: 283, r: 9, fill: tassel },
];

function fox(opts: { happy?: boolean; behind?: AvShape[]; over?: AvShape[] }): AvLayer {
  return {
    tf: HEAD_TF,
    shapes: [...(opts.behind ?? []), ...EARS, ...FACE, ...(opts.happy ? HAPPY_EYES : EYES), NOSE, ...(opts.happy ? SMILE : MOUTH), ...(opts.over ?? [])],
  };
}

// Шапки и аксессуары — в координатах головы.
const BEANIE: AvShape[] = [
  { k: "path", d: "M366,352 C366,276 426,232 500,232 C574,232 634,276 634,352 Z", fill: "red" },
  { k: "path", d: "M444,246 C436,280 434,316 436,346 M500,234 L500,346 M556,246 C564,280 566,316 564,346", stroke: "red2", sw: 7 },
  { k: "rect", x: 352, y: 324, w: 296, h: 50, rx: 25, fill: "red2" },
  { k: "circle", cx: 500, cy: 226, r: 30, fill: "cream" },
];
const SCARF: AvShape[] = [
  { k: "path", d: "M362,540 C420,584 580,584 638,540 L646,582 C580,626 420,626 354,582 Z", fill: "red" },
  { k: "path", d: "M418,566 L410,606 M500,578 L500,616 M582,566 L590,606", stroke: "cream", sw: 9 },
];
const CROWN: AvShape[] = [
  { k: "path", d: "M408,306 L400,232 L452,272 L500,208 L548,272 L600,232 L592,306 Z", fill: "gold" },
  { k: "rect", x: 402, y: 292, w: 196, h: 26, rx: 10, fill: "gold2" },
  { k: "circle", cx: 400, cy: 230, r: 11, fill: "gold" },
  { k: "circle", cx: 500, cy: 204, r: 12, fill: "gold" },
  { k: "circle", cx: 600, cy: 230, r: 11, fill: "gold" },
  { k: "circle", cx: 452, cy: 305, r: 8, fill: "red" },
  { k: "circle", cx: 500, cy: 305, r: 10, fill: "blue" },
  { k: "circle", cx: 548, cy: 305, r: 8, fill: "red" },
];
const HEADBAND: AvShape[] = [{ k: "path", d: "M346,440 C346,300 414,238 500,238 C586,238 654,300 654,440", stroke: "navy", sw: 28 }];
const EARCUPS: AvShape[] = [
  { k: "rect", x: 312, y: 392, w: 62, h: 110, rx: 28, fill: "navy" },
  { k: "rect", x: 626, y: 392, w: 62, h: 110, rx: 28, fill: "navy" },
  { k: "rect", x: 352, y: 410, w: 22, h: 74, rx: 11, fill: "orange" },
  { k: "rect", x: 626, y: 410, w: 22, h: 74, rx: 11, fill: "orange" },
];
const GLASSES: AvShape[] = [
  { k: "circle", cx: 446, cy: 442, r: 42, fill: "white", op: 0.18 },
  { k: "circle", cx: 554, cy: 442, r: 42, fill: "white", op: 0.18 },
  { k: "circle", cx: 446, cy: 442, r: 42, stroke: "ink", sw: 10 },
  { k: "circle", cx: 554, cy: 442, r: 42, stroke: "ink", sw: 10 },
  { k: "path", d: "M488,436 Q500,424 512,436 M404,432 L356,418 M596,432 L644,418", stroke: "ink", sw: 10 },
];
const PARTY_HAT: AvShape[] = [
  { k: "path", d: "M500,150 L572,312 C530,326 470,326 428,312 Z", fill: "gold" },
  { k: "path", d: "M466,236 L534,236 M446,280 L554,280", stroke: "red", sw: 14 },
  { k: "circle", cx: 500, cy: 146, r: 22, fill: "red" },
];
const STAR_CLIP: AvShape[] = [
  { k: "path", d: "M606,250 L620,284 L656,286 L628,308 L638,344 L606,324 L574,344 L584,308 L556,286 L592,284 Z", fill: "gold" },
  { k: "circle", cx: 606, cy: 300, r: 9, fill: "gold2" },
];

// ── Узоры (кадр 100×100) ──
const star4 = (cx: number, cy: number, r: number, fill: AvColor, op = 1): AvShape => ({
  k: "path",
  d: `M${cx},${cy - r} Q${cx + r * 0.18},${cy - r * 0.18} ${cx + r},${cy} Q${cx + r * 0.18},${cy + r * 0.18} ${cx},${cy + r} Q${cx - r * 0.18},${cy + r * 0.18} ${cx - r},${cy} Q${cx - r * 0.18},${cy - r * 0.18} ${cx},${cy - r} Z`,
  fill,
  op,
});
const wave = (y: number, amp: number) => `M-5,${y} C10,${y - amp} 22,${y - amp} 37,${y} S64,${y + amp} 79,${y} S104,${y - amp} 110,${y} L110,110 L-5,110 Z`;

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: "fox-cap", label: "Юни в шапочке", bg: "blue", layers: [fox({ over: gradCap("cream") })] },
  { id: "fox-happy", label: "Юни радуется", bg: "orange", layers: [fox({ happy: true, over: gradCap("blue") })] },
  { id: "fox-beanie", label: "Юни зимой", bg: "sky", layers: [fox({ over: [...BEANIE, ...SCARF] })] },
  { id: "fox-crown", label: "Юни в короне", bg: "navy", layers: [fox({ happy: true, over: CROWN })] },
  { id: "fox-music", label: "Юни в наушниках", bg: "green", layers: [fox({ behind: HEADBAND, over: EARCUPS })] },
  { id: "fox-glasses", label: "Юни в очках", bg: "peach", layers: [fox({ over: [...GLASSES, ...gradCap("blue")] })] },
  { id: "fox-party", label: "Юни на празднике", bg: "indigo", layers: [fox({ happy: true, over: PARTY_HAT })] },
  { id: "fox-star", label: "Юни со звездой", bg: "mint", layers: [fox({ over: STAR_CLIP })] },
  {
    id: "stars",
    label: "Ночное небо",
    bg: "navy",
    layers: [{
      shapes: [
        { k: "path", d: "M66,20 A14,14 0 1,0 80,38 A11,11 0 1,1 66,20 Z", fill: "gold" },
        star4(28, 30, 9, "white"), star4(46, 62, 6, "gold"), star4(72, 72, 8, "white"), star4(22, 74, 5, "white", 0.7),
        { k: "circle", cx: 50, cy: 18, r: 1.6, fill: "white" }, { k: "circle", cx: 86, cy: 52, r: 1.4, fill: "white" },
        { k: "circle", cx: 14, cy: 48, r: 1.3, fill: "white", op: 0.8 }, { k: "circle", cx: 58, cy: 86, r: 1.5, fill: "white", op: 0.8 },
      ],
    }],
  },
  {
    id: "waves",
    label: "Волны",
    bg: "blue",
    layers: [{
      shapes: [
        { k: "path", d: wave(44, 8), fill: "blue2" },
        { k: "path", d: wave(60, 7), fill: "sky", op: 0.55 },
        { k: "path", d: wave(76, 6), fill: "white", op: 0.35 },
        { k: "circle", cx: 70, cy: 24, r: 10, fill: "gold" },
      ],
    }],
  },
  {
    id: "confetti",
    label: "Конфетти",
    bg: "peach",
    layers: [{
      shapes: [
        { k: "circle", cx: 24, cy: 26, r: 6, fill: "orange" }, { k: "circle", cx: 70, cy: 22, r: 4, fill: "blue" },
        { k: "circle", cx: 52, cy: 52, r: 7, fill: "indigo" }, { k: "circle", cx: 82, cy: 60, r: 5, fill: "green" },
        { k: "circle", cx: 28, cy: 74, r: 5, fill: "gold2" }, { k: "circle", cx: 62, cy: 82, r: 4, fill: "red" },
        { k: "rect", x: 40, y: 18, w: 12, h: 5, rx: 2.5, fill: "green", rot: 30 }, { k: "rect", x: 74, y: 38, w: 12, h: 5, rx: 2.5, fill: "orange", rot: -25 },
        { k: "rect", x: 14, y: 48, w: 12, h: 5, rx: 2.5, fill: "blue", rot: 60 }, { k: "rect", x: 44, y: 72, w: 12, h: 5, rx: 2.5, fill: "indigo", rot: -40 },
      ],
    }],
  },
  {
    id: "planet",
    label: "Планета",
    bg: "indigo",
    layers: [{
      shapes: [
        star4(20, 22, 5, "white", 0.8), star4(82, 78, 4, "white", 0.7), { k: "circle", cx: 84, cy: 24, r: 1.6, fill: "white" },
        { k: "circle", cx: 50, cy: 52, r: 22, fill: "orange" },
        { k: "path", d: "M33,44 C42,40 58,40 67,44 M30,56 C42,52 58,52 70,56", stroke: "orange2", sw: 3 },
        { k: "ellipse", cx: 50, cy: 54, rx: 38, ry: 9, fill: "gold", op: 0.25 },
        { k: "path", d: "M13,56 C14,64 86,62 87,52", stroke: "gold", sw: 4 },
      ],
    }],
  },
];

const PRESET_IDS = new Set(AVATAR_PRESETS.map((p) => p.id));
export const presetById = (id: string | null | undefined): AvatarPreset | null => (id ? AVATAR_PRESETS.find((p) => p.id === id) ?? null : null);
export const isPresetId = (id: unknown): id is string => typeof id === "string" && PRESET_IDS.has(id);

/** Выбор «фото профиля»: сам адрес фото хранится отдельно (user_state.avatar_url). */
export const AVATAR_PHOTO = "photo";
/** Выбор «своё фото»: загружено учеником и прошло проверку ИИ, адрес — user_state.avatar_upload (хранилище avatars). */
export const AVATAR_UPLOAD = "upload";
/** Что можно сохранить как выбор аватара: готовый рисунок, «фото», «своё фото» или ничего (буквы имени). */
export const isAvatarChoice = (v: unknown): v is string | null => v === null || v === AVATAR_PHOTO || v === AVATAR_UPLOAD || isPresetId(v);

export type PhotoSource = "telegram" | "google" | "upload";
// Фото — только с серверов Telegram и Google (то, что они сами отдали при входе) или своё из нашего хранилища avatars, только https.
const PHOTO_HOSTS: [RegExp, Exclude<PhotoSource, "upload">][] = [
  [/^(t\.me|telegram\.me|([a-z0-9-]+\.)*telegram\.org|([a-z0-9-]+\.)*telesco\.pe)$/, "telegram"],
  [/^([a-z0-9-]+\.)*googleusercontent\.com$/, "google"],
];
const UPLOAD_HOST = /^[a-z0-9]+\.supabase\.co$/;
const UPLOAD_PATH = /^\/storage\/v1\/object\/public\/avatars\/[0-9a-f-]{36}\/[a-z0-9-]{6,40}\.webp$/;

/** Откуда фото: telegram | google | upload (наше хранилище avatars); чужой или небезопасный адрес — null. */
export function photoSource(url: string | null | undefined): PhotoSource | null {
  if (!url || url.length > 600) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (UPLOAD_HOST.test(host)) return UPLOAD_PATH.test(u.pathname) && !u.search ? "upload" : null;
  return PHOTO_HOSTS.find(([re]) => re.test(host))?.[1] ?? null;
}
export const safePhotoUrl = (url: string | null | undefined): string | null => (photoSource(url) ? new URL(url!).toString() : null);

/** Что показывать: id рисунка, адрес фото или null (буквы имени). uploadUrl — своё фото (только из хранилища avatars). */
export function resolveAvatar(choice: string | null | undefined, photoUrl: string | null | undefined, uploadUrl?: string | null): string | null {
  if (typeof choice === "string" && PRESET_IDS.has(choice)) return choice;
  if (choice === AVATAR_PHOTO) return photoSource(photoUrl) === "upload" ? null : safePhotoUrl(photoUrl);
  if (choice === AVATAR_UPLOAD) return photoSource(uploadUrl) === "upload" ? safePhotoUrl(uploadUrl) : null;
  return null;
}

// ── Своё фото: что принимаем и что ИИ проверяет (участники — несовершеннолетние) ──
export const AVATAR_UPLOAD_MAX = 5 * 1024 * 1024;
export const AVATAR_UPLOADS_PER_DAY = 6;
/** Причины отказа проверки и подписи для ученика. */
export const AVATAR_REJECT: Record<string, string> = {
  nudity: "На фото откровенное содержание.",
  violence: "На фото насилие, кровь или оружие.",
  drugs: "На фото алкоголь, сигареты или наркотики.",
  hate: "На фото оскорбительные символы или жесты.",
  contacts: "На фото видны контакты: номер телефона, адрес, ник или QR-код.",
  document: "На фото документ: паспорт, ID-карта, аттестат или другие личные данные.",
  other: "Фото не подходит для аватара в UniHelper.",
};
/** Тип картинки по первым байтам: JPEG, PNG или WEBP; остальное — null. */
export function avatarImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return "image/webp";
  return null;
}
/** Показанный аватар — фото (адрес), а не рисунок. */
export const isPhotoAvatar = (v: string | null | undefined): v is string => Boolean(v && v.startsWith("https://"));

/** Буквы имени для аватара без рисунка: «Азиз Каримов» → «АК». */
export function avatarInitials(name: string | null | undefined): string {
  const s = (name ?? "").split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return s || "U";
}
