// Рендеры Blender для публичных страниц: пути и размеры (без "use client" — нужны и серверным компонентам).

/** Объекты главной (public/landing). */
export type LandingRender = "fox" | "letter" | "coin" | "key" | "cup" | "plane";
/**
 * Свои объекты журнала, курсов и команды (public/landing/editorial, brand/render/editorial.py): book — шапка журнала,
 * scroll, pencil, pen, compass, paper — рубрики блога; backpack — шапка курсов, triangle, magnifier, headphones, bulb —
 * курсы SAT Math, SAT Reading & Writing, IELTS, «Эссе и гранты»; puzzle — страница команды. Главную не повторяют.
 */
export type EditorialRender =
  | "book" | "scroll" | "pencil" | "pen" | "compass" | "paper" | "puzzle"
  | "backpack" | "triangle" | "magnifier" | "headphones" | "bulb";
export type Render = LandingRender | EditorialRender;

const ED = (name: EditorialRender, w: number, h: number) => ({ src: `/landing/editorial/${name}.webp`, w, h });
// Размеры — из public/landing/editorial/sizes.json.
export const RENDER: Record<Render, { src: string; winter?: string; w: number; h: number }> = {
  fox: { src: "/landing/fox.webp", winter: "/landing/fox-winter.webp", w: 1476, h: 1714 },
  letter: { src: "/landing/letter.webp", winter: "/landing/letter-gift.webp", w: 1245, h: 1095 },
  coin: { src: "/landing/coin.webp", w: 1242, h: 1370 },
  key: { src: "/landing/key.webp", w: 1130, h: 1388 },
  cup: { src: "/landing/cup.webp", w: 793, h: 700 },
  plane: { src: "/landing/plane.webp", w: 600, h: 390 },
  book: ED("book", 900, 728),
  scroll: ED("scroll", 900, 484),
  pencil: ED("pencil", 900, 784),
  pen: ED("pen", 900, 616),
  compass: ED("compass", 827, 887),
  paper: ED("paper", 795, 912),
  puzzle: ED("puzzle", 841, 769),
  backpack: ED("backpack", 530, 721),
  triangle: ED("triangle", 806, 576),
  magnifier: ED("magnifier", 718, 630),
  headphones: ED("headphones", 722, 738),
  bulb: ED("bulb", 490, 732),
};

/** Соотношение сторон рендера (ширина / высота) — чтобы вписать предмет в поле любой формы. */
export const renderAspect = (name: Render) => RENDER[name].w / RENDER[name].h;
