// Обложки ивентов в одном виде: картинка организатора → аккуратная обложка 16:9 нужной ширины
// (app/api/cover/route.ts). Здесь — только решения без зависимостей: где картинка наша, как её уложить.
// Оригинал в хранилище не меняется: в «крупно» (зум) показываем его.

/** Ширины, которые отдаёт сервис обложек: карточки в ленте и экран ивента / ретина. */
export const COVER_WIDTHS = [640, 1280] as const;
export type CoverWidth = (typeof COVER_WIDTHS)[number];

/** Обложка из нашего хранилища (Supabase Storage, корзина event-covers) — только такие обрабатываем (не открытый прокси). */
export function isOurCover(url: string | null | undefined, supabaseUrl: string | undefined): boolean {
  if (!url || !supabaseUrl) return false;
  try {
    const u = new URL(url);
    const base = new URL(supabaseUrl);
    return u.protocol === "https:" && u.host === base.host && u.pathname.startsWith("/storage/v1/object/public/event-covers/") && !u.pathname.includes("..");
  } catch {
    return false;
  }
}

/** Ближайшая ширина из COVER_WIDTHS, не меньше нужной (с учётом плотности экрана). */
export function coverWidthFor(cssWidth: number, dpr = 1): CoverWidth {
  const need = cssWidth * Math.min(3, Math.max(1, dpr));
  return COVER_WIDTHS.find((w) => w >= need) ?? COVER_WIDTHS[COVER_WIDTHS.length - 1];
}

/** Ссылка на обработанную обложку; чужие картинки и пустое — как есть. */
export function coverSrc(url: string | null | undefined, supabaseUrl: string | undefined, w: CoverWidth, base = ""): string | null {
  if (!url) return null;
  return isOurCover(url, supabaseUrl) ? `${base}/api/cover?u=${encodeURIComponent(url)}&w=${w}` : url;
}

export type CoverPlan =
  | { mode: "crop"; w: number; h: number }
  | { mode: "frame"; w: number; h: number; box: { w: number; h: number; left: number; top: number } };

/** Больше чем во столько раз не увеличиваем: мелкая картинка остаётся чёткой карточкой на фоне, а не «мылом» на весь кадр. */
export const MAX_UPSCALE = 2.4;

/** Как уложить картинка srcW×srcH в обложку outW×(outW·9/16):
 *  почти 16:9 (1.55…1.95) — заполнить кадр с умной обрезкой краёв;
 *  афиша (вертикальная, квадратная) или очень широкая — целиком в рамке на фоне её же цветов, с полями.
 *  Мелкую картинку не увеличиваем больше MAX_UPSCALE — тогда тоже рамка. */
export function coverPlan(srcW: number, srcH: number, outW: number): CoverPlan {
  const w = outW, h = Math.round((outW * 9) / 16);
  const r = srcW / srcH;
  if (r >= 1.55 && r <= 1.95 && w / srcW <= MAX_UPSCALE) return { mode: "crop", w, h };
  // Поля: сверху/снизу 6% высоты, по бокам — не меньше 6% ширины; и не крупнее MAX_UPSCALE от оригинала.
  const scale = Math.min((w * 0.88) / srcW, (h * 0.88) / srcH, MAX_UPSCALE);
  const bw = Math.round(srcW * scale), bh = Math.round(srcH * scale);
  return { mode: "frame", w, h, box: { w: bw, h: bh, left: Math.round((w - bw) / 2), top: Math.round((h - bh) / 2) } };
}

/** Фон рамки из двух доминирующих цветов картинки: светлее — сверху, темнее — снизу, приглушённо (не спорит с афишей). */
export function frameColors(dominant: { r: number; g: number; b: number }): { top: string; bottom: string } {
  const mix = (c: { r: number; g: number; b: number }, k: number, to: number) => ({ r: c.r + (to - c.r) * k, g: c.g + (to - c.g) * k, b: c.b + (to - c.b) * k });
  const hex = (c: { r: number; g: number; b: number }) => `#${[c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
  return { top: hex(mix(dominant, 0.18, 255)), bottom: hex(mix(dominant, 0.55, 12)) };
}
