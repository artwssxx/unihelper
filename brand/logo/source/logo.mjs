// Сборка логотипа UniHelper (лис в шапочке, профиль) из вектора brand/logo/source/fox.svg (trace_logo.py)
// и надписи «uniHelper» в контурах Manrope 800 (wordmark-uni.json, wordmark.py).
// Пишет: components/brand/logoPaths.ts (знак для сайта), brand/logo/svg|png/unihelper-logo*, иконки сайта
// (app/icon.svg, app/apple-icon.png, app/favicon.ico) и превью ссылок (app/opengraph-image.png).
// Запуск из корня: node brand/logo/source/logo.mjs

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const DIR = "brand/logo";
const NAVY = "#14214D"; // фон плиток и тёмных вариантов — как в исходном логотипе
const INK = "#111834"; // «Helper» на светлом
const FOX = "#FF7B1A"; // «uni» и лис
const TOKENS = { "#FF7B1A": "fox", "#F4F5FC": "fur", "#111C45": "cap", "#090E25": "cap-shade", "#B8C6E1": "cap-edge", "#060817": "nose" };

// ---- знак ----
const foxSvg = readFileSync(`${DIR}/source/fox.svg`, "utf8");
const [, FW, FH] = foxSvg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
const layers = [...foxSvg.matchAll(/<path fill="(#[0-9A-F]+)" fill-rule="evenodd" d="([^"]+)"\/>/g)].map(([, hex, d]) => ({ hex, d, token: TOKENS[hex] }));
if (layers.some((l) => !l.token)) throw new Error("неизвестный цвет в fox.svg");
const markPaths = layers.map((l) => `<path fill="${l.hex}" fill-rule="evenodd" d="${l.d}"/>`).join("");
/** Знак высотой h, левый верхний угол — (x, y). */
const mark = (x, y, h) => `<g transform="translate(${x} ${y}) scale(${h / FH})">${markPaths}</g>`;

writeFileSync(
  "components/brand/logoPaths.ts",
  `// Сгенерировано brand/logo/source/logo.mjs из логотипа brand/logo/source/fox-logo.webp — руками не править.
// Слои снизу вверх; цвет — токен --lg-* из app/globals.css (в скобках — исходный цвет).
export const LOGO_W = ${FW};
export const LOGO_H = ${FH};
export const LOGO_LAYERS: { token: string; hex: string; d: string }[] = [
${layers.map((l) => `  { token: "${l.token}", hex: "${l.hex}", d: "${l.d}" },`).join("\n")}
];
`,
);

// ---- надпись «uniHelper»: первые три буквы оранжевые ----
const wm = JSON.parse(readFileSync(`${DIR}/source/wordmark-uni.json`, "utf8"));
/** Надпись с базовой линией y, высотой заглавных cap; возвращает svg и ширину. */
function wordmark(x, y, cap, helper) {
  const s = cap / wm.capHeight;
  const g = (glyphs, fill) => `<path fill="${fill}" d="${glyphs.map((x) => x.d).join("")}"/>`;
  return {
    svg: `<g transform="translate(${x} ${y}) scale(${s})">${g(wm.glyphs.slice(0, 3), FOX)}${g(wm.glyphs.slice(3), helper)}</g>`,
    width: wm.advance * s,
  };
}

// Горизонтальный: лис + надпись, как в образце (заглавные ≈ 27% высоты лиса, база — чуть ниже середины).
function horizontal(helper) {
  const gap = 70, cap = 270;
  const w = wordmark(FW + gap, 640, cap, helper);
  const W = Math.ceil(FW + gap + w.width + 10);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${FH}" width="${W}" height="${FH}">${mark(0, 0, FH)}${w.svg}</svg>`, W };
}
/** Плитка: тёмно-синий скруглённый квадрат (r = 0 — без скругления) с лисом по центру. */
function tile(size, r, k = 0.78) {
  const h = size * k, w = (h * FW) / FH;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" fill="${NAVY}"/>${mark((size - w) / 2, (size - h) / 2, h)}</svg>`;
}

mkdirSync(`${DIR}/svg`, { recursive: true });
mkdirSync(`${DIR}/png`, { recursive: true });
const files = {
  "unihelper-logo": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}">${markPaths}</svg>`,
  "unihelper-logo-horizontal": horizontal(INK).svg,
  "unihelper-logo-horizontal-dark": horizontal("#FFFFFF").svg,
  "unihelper-logo-tile": tile(1024, 224),
};
for (const [n, svg] of Object.entries(files)) writeFileSync(`${DIR}/svg/${n}.svg`, svg);
writeFileSync("app/icon.svg", tile(512, 112));

// ---- растр ----
const font = (f) => readFileSync(`${DIR}/source/fonts/${f}`).toString("base64");
const FONTS = `@font-face{font-family:M;font-weight:200 800;src:url(data:font/woff2;base64,${font("manrope-cyrillic.woff2")}) format("woff2");unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:M;font-weight:200 800;src:url(data:font/woff2;base64,${font("manrope-latin.woff2")}) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+2212}`;

const browser = await chromium.launch();
async function png(svgOrHtml, out, w, h, bg = "") {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const body = svgOrHtml.startsWith("<svg") ? svgOrHtml.replace("<svg ", `<svg style="display:block;width:${w}px;height:${h}px" `) : svgOrHtml;
  await page.setContent(`<html><head><style>${FONTS}html,body{margin:0}</style></head><body style="background:${bg || "transparent"}">${body}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, omitBackground: !bg, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
}
const hz = horizontal(INK), hzd = horizontal("#FFFFFF");
await png(files["unihelper-logo"], `${DIR}/png/unihelper-logo.png`, FW, FH);
await png(hz.svg, `${DIR}/png/unihelper-logo-horizontal.png`, Math.round(hz.W / 2), FH / 2);
await png(hzd.svg, `${DIR}/png/unihelper-logo-horizontal-dark.png`, Math.round(hzd.W / 2), FH / 2);
await png(`<div style="width:1600px;height:800px;background:${NAVY};display:flex;align-items:center;justify-content:center">${hzd.svg.replace("<svg ", '<svg style="width:1180px;height:auto" ')}</div>`, `${DIR}/png/unihelper-logo-horizontal-navy.png`, 1600, 800);
await png(tile(1024, 224), `${DIR}/png/unihelper-logo-tile.png`, 1024, 1024);
// Аватар для Telegram (бот и канал обрезают кругом — лис целиком внутри круга).
await png(tile(640, 0, 0.66), `${DIR}/png/unihelper-avatar-telegram.png`, 640, 640);
await png(tile(180, 0, 0.74), "app/apple-icon.png", 180, 180);
const fav = `${tmpdir()}/uh-favicon-256.png`;
await png(tile(256, 56), fav, 256, 256);
execFileSync("python3", ["-I", "-c", `from PIL import Image; Image.open("${fav}").save("app/favicon.ico", sizes=[(16,16),(32,32),(48,48)])`]);

// Превью ссылок 1200×630.
const og = `<div style="width:1200px;height:630px;background:${NAVY};display:flex;align-items:center;gap:56px;padding:0 80px;box-sizing:border-box;font-family:M,sans-serif;color:#fff">
  <svg viewBox="0 0 ${FW} ${FH}" style="height:440px;width:auto;flex:none">${markPaths}</svg>
  <div style="min-width:0">
    <svg viewBox="0 -${wm.capHeight + 40} ${wm.advance} ${wm.capHeight + 520}" style="height:120px;width:auto;display:block">${wordmark(0, 0, wm.capHeight, "#FFFFFF").svg}</svg>
    <p style="margin:28px 0 0;font-size:46px;line-height:1.12;font-weight:800">Поступление за рубеж на грант — по плану</p>
    <p style="margin:18px 0 0;font-size:24px;line-height:1.4;font-weight:600;color:#b9c2de">Подбор вузов и грантов, моки SAT и IELTS, план подготовки · unihelper.net</p>
  </div>
</div>`;
await png(og, "app/opengraph-image.png", 1200, 630);
await browser.close();
console.log("готово: знак", FW, "×", FH, "слоёв", layers.length);
