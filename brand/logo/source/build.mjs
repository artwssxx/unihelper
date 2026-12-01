// Логотип UniHelper: лиса в стиле сайта (плоские формы, палитра токенов globals.css), варианты с надписью и без.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const DIR = process.argv[2], OUT = process.argv[3];
mkdirSync(OUT, { recursive: true });
const WM = JSON.parse(readFileSync(`${DIR}/wordmark.json`, "utf8"));
const YG = JSON.parse(readFileSync(`${DIR}/y.json`, "utf8"));

const C = {
  ink: "#111834", ink2: "#1d2750", pri: "#2f62e8", pri2: "#4b4ddb", priSoft: "#9db4f5",
  fox: "#ee7f4f", foxDark: "#d9612e", foxDeep: "#a9441c", cream: "#fff4ea", creamShade: "#f7dccb",
  blush: "#f6b496", tongue: "#f07a62", green: "#1f7a3d", greenDark: "#17602f", paper: "#f5f6fa",
  red: "#c4532a", redDark: "#9c3d1b", brick: "#8a3a1c", brickDark: "#6c2c14",
};

const defs = `
  <linearGradient id="gPri" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.pri}"/><stop offset="1" stop-color="${C.pri2}"/></linearGradient>
  <linearGradient id="gFox" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f38a5a"/><stop offset="1" stop-color="${C.fox}"/></linearGradient>
  <linearGradient id="gOrange" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f39a6e"/><stop offset="1" stop-color="${C.foxDark}"/></linearGradient>
  <linearGradient id="gHelper" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.pri}"/><stop offset="1" stop-color="${C.pri2}"/></linearGradient>
  <linearGradient id="gHelperO" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f08a58"/><stop offset="1" stop-color="${C.foxDark}"/></linearGradient>`;

// ── символы на кубиках (белые, упрощённые) ──
const shieldPath = (s) => `M${-s},${-s * 1.05} H${s} V${s * 0.05} C${s},${s * 0.75} ${s * 0.45},${s * 1.05} 0,${s * 1.25} C${-s * 0.45},${s * 1.05} ${-s},${s * 0.75} ${-s},${s * 0.05} Z`;
const SYM = {
  bookShield: (c) => `<path d="${shieldPath(30)}" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>
    <path d="M-18,-12 C-10,-16 -4,-14 0,-9 C4,-14 10,-16 18,-12 V12 C10,8 4,9 0,13 C-4,9 -10,8 -18,12 Z" fill="#fff"/><path d="M0,-9 V13" stroke="${c}" stroke-width="3"/>`,
  crown: () => `<path d="M-34,16 L-38,-18 L-18,0 L0,-26 L18,0 L38,-18 L34,16 Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
    <rect x="-36" y="22" width="72" height="10" rx="5" fill="#fff"/><circle cx="0" cy="-34" r="6" fill="#fff"/>`,
  leaf: () => `<path d="M0,-38 L8,-20 L22,-26 L18,-8 L36,-10 L24,6 L30,12 L10,12 L12,26 L2,20 L2,38 L-2,38 L-2,20 L-12,26 L-10,12 L-30,12 L-24,6 L-36,-10 L-18,-8 L-22,-26 L-8,-20 Z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`,
  chevronShield: () => `<path d="${shieldPath(28)}" fill="${C.ink}" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>
    <path d="M-20,2 L0,-14 L20,2" fill="none" stroke="${C.fox}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-16,18 L0,6 L16,18" fill="none" stroke="${C.fox}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
  crestShield: (c) => `<path d="${shieldPath(32)}" fill="#fff"/>
    <path d="M-20,8 L0,-8 L20,8" fill="none" stroke="${c}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="-14" cy="-20" r="5" fill="${c}"/><circle cx="0" cy="-22" r="5" fill="${c}"/><circle cx="14" cy="-20" r="5" fill="${c}"/>`,
  booksShield: () => `<path d="${shieldPath(30)}" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>
    <rect x="-17" y="-16" width="14" height="12" rx="2" fill="#fff"/><rect x="3" y="-16" width="14" height="12" rx="2" fill="#fff"/>
    <rect x="-7" y="4" width="14" height="12" rx="2" fill="#fff"/>`,
  Y: () => {
    const g = YG.glyphs[0]; const s = 0.042; // глиф Y из Manrope 800
    return `<g transform="translate(${-YG.advance * s / 2},${YG.capHeight * s / 2}) scale(${s})"><path d="${g.d}" fill="#fff"/></g>`;
  },
};

// Кубик: передняя грань + тень снизу (объём), символ по центру.
function block(x, y, w, h, fill, shade, sym, rot = 0) {
  const cx = x + w / 2, cy = y + h / 2;
  return `<g transform="rotate(${rot} ${cx} ${cy})">
    <rect x="${x}" y="${y + 10}" width="${w}" height="${h}" rx="24" fill="${shade}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="24" fill="${fill}"/>
    <rect x="${x + 10}" y="${y + 8}" width="${w - 20}" height="10" rx="5" fill="#fff" opacity=".14"/>
    <g transform="translate(${cx},${cy + 2})">${sym}</g></g>`;
}

// ── лиса ──
const TAIL = "M604,792 C708,806 806,766 848,680 C884,606 872,526 828,476 C800,446 756,446 742,474 C768,536 760,604 722,652 C690,694 652,714 610,724 Z";
function tail() {
  return `<clipPath id="tailClip"><path d="${TAIL}"/></clipPath>
  <path d="${TAIL}" fill="url(#gFox)"/>
  <g clip-path="url(#tailClip)"><circle cx="806" cy="474" r="80" fill="${C.cream}"/><path d="M604,792 C690,800 770,776 814,722 C770,744 700,752 640,742 Z" fill="${C.foxDark}" opacity=".35"/></g>`;
}
function body() {
  return `<path d="M500,580 C600,580 640,670 632,760 C628,806 590,830 500,830 C410,830 372,806 368,760 C360,670 400,580 500,580 Z" fill="url(#gFox)"/>
  <path d="M500,640 C552,640 576,690 574,748 C572,792 548,816 500,816 C452,816 428,792 426,748 C424,690 448,640 500,640 Z" fill="${C.cream}"/>
  <ellipse cx="452" cy="828" rx="44" ry="26" fill="${C.foxDeep}"/>
  <ellipse cx="548" cy="828" rx="44" ry="26" fill="${C.foxDeep}"/>`;
}
function leftArm() {
  return `<path d="M418,650 C392,610 368,580 340,552" fill="none" stroke="url(#gFox)" stroke-width="52" stroke-linecap="round"/>
  ${block(214, 384, 140, 140, C.red, C.redDark, SYM.bookShield(C.red), -14)}
  <circle cx="338" cy="530" r="30" fill="${C.foxDeep}"/>
  <path d="M206,368 L186,336 M236,350 L230,312 M262,352 L276,318" stroke="${C.fox}" stroke-width="12" stroke-linecap="round"/>`;
}
// Голова с шапочкой — и для сцены, и для компактного знака.
function head(o = {}) {
  const cap = o.dark ? { band: "#26306a", top: "#33408a", hi: "#4352a6", rim: "#6f7fd0" } : { band: C.ink, top: C.ink2, hi: "#2a3566", rim: null };
  const tas = o.tassel ?? "url(#gPri)";
  return `
  <path d="M376,356 L342,228 C338,210 354,200 368,210 L470,290 Z" fill="url(#gFox)"/>
  <path d="M388,332 L370,252 L428,298 Z" fill="${C.cream}"/>
  <path d="M624,356 L658,228 C662,210 646,200 632,210 L530,290 Z" fill="url(#gFox)"/>
  <path d="M612,332 L630,252 L572,298 Z" fill="${C.cream}"/>
  <path d="M500,276 C590,276 648,330 652,410 C654,452 640,486 618,508 L664,536 C620,566 566,582 500,582 C434,582 380,566 336,536 L382,508 C360,486 346,452 348,410 C352,330 410,276 500,276 Z" fill="url(#gFox)"/>
  <path d="M366,470 C384,524 434,568 500,570 C566,568 616,524 634,470 C604,506 566,516 540,504 C528,526 514,534 500,534 C486,534 472,526 460,504 C434,516 396,506 366,470 Z" fill="${C.cream}"/>
  <ellipse cx="412" cy="486" rx="22" ry="12" fill="${C.blush}" opacity=".75"/>
  <ellipse cx="588" cy="486" rx="22" ry="12" fill="${C.blush}" opacity=".75"/>
  <ellipse cx="446" cy="440" rx="22" ry="27" fill="${C.ink}"/><circle cx="454" cy="430" r="8" fill="#fff"/><circle cx="441" cy="452" r="3.5" fill="#fff" opacity=".8"/>
  <ellipse cx="554" cy="440" rx="22" ry="27" fill="${C.ink}"/><circle cx="562" cy="430" r="8" fill="#fff"/><circle cx="549" cy="452" r="3.5" fill="#fff" opacity=".8"/>
  <path d="M484,490 C484,480 516,480 516,490 C516,500 506,507 500,507 C494,507 484,500 484,490 Z" fill="${C.ink}"/>
  <path d="M474,516 C482,544 518,544 526,516 C514,522 486,522 474,516 Z" fill="${C.ink}"/>
  <path d="M486,530 C492,540 508,540 514,530 C508,526 492,526 486,530 Z" fill="${C.tongue}"/>
  <path d="M446,300 L446,340 C476,360 560,360 594,338 L594,298 Z" fill="${cap.band}"/>
  <path d="M370,284 L516,232 L664,282 L518,334 Z" fill="${cap.top}"${cap.rim ? ` stroke="${cap.rim}" stroke-width="4" stroke-linejoin="round"` : ""}/>
  <path d="M370,284 L516,232 L664,282 L516,262 Z" fill="${cap.hi}"/>
  <circle cx="517" cy="283" r="9" fill="${tas}"/>
  <path d="M517,283 C580,292 628,300 646,318 L646,350" fill="none" stroke="${tas}" stroke-width="7" stroke-linecap="round"/>
  <path d="M636,350 h20 l6,40 c0,8 -32,8 -32,0 Z" fill="${tas}"/>`;
}
function rightArm(o = {}) {
  const f = o.dark ? "#33408a" : C.ink, sh = o.dark ? "#222b5e" : "#060a18";
  return `${block(600, 656, 136, 132, f, sh, SYM.crestShield(f))}
  <path d="M582,656 C600,650 622,648 642,652" fill="none" stroke="url(#gFox)" stroke-width="46" stroke-linecap="round"/>
  <ellipse cx="652" cy="656" rx="32" ry="22" fill="${C.foxDeep}"/>`;
}
function fox(o = {}) {
  return `${tail()}${body()}${leftArm()}${head(o)}${rightArm(o)}`;
}

function scene(o = {}) {
  return `
  <ellipse cx="510" cy="850" rx="380" ry="22" fill="${o.dark ? "#000" : C.ink}" opacity="${o.dark ? ".25" : ".08"}"/>
  ${fox(o)}
  ${block(170, 690, 140, 140, C.green, C.greenDark, SYM.leaf())}
  ${block(186, 560, 130, 128, C.pri2, "#3335b0", SYM.crown())}
  <g><circle cx="400" cy="800" r="66" fill="#c9562a"/><circle cx="400" cy="792" r="66" fill="url(#gOrange)"/>
     <g transform="translate(400,790)">${SYM.chevronShield()}</g></g>
  ${block(712, 714, 128, 124, C.brick, C.brickDark, SYM.booksShield(C.brick))}
  ${block(836, 724, 116, 114, C.pri, "#2449b8", SYM.Y())}`;
}

// ── надпись ──
function wordmark(colorUni, helperFill) {
  return WM.glyphs.map((g, i) => `<path d="${g.d}" fill="${i < 3 ? colorUni : helperFill}"/>`).join("");
}
const wmW = WM.advance, capH = WM.capHeight;

function svg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>`;
}

const files = {};
files["unihelper-mascot.svg"] = svg(1000, 900, scene());
// Надпись под сценой: ширина 760 px.
const s = 760 / wmW;
const wmY = 900 + capH * s + 40;
files["unihelper-mascot-wordmark.svg"] = svg(1000, wmY + 70, `${scene()}<g transform="translate(${(1000 - 760) / 2},${wmY}) scale(${s})">${wordmark(C.ink, "url(#gHelper)")}</g>`);
files["unihelper-mascot-wordmark-orange.svg"] = svg(1000, wmY + 70, `${scene()}<g transform="translate(${(1000 - 760) / 2},${wmY}) scale(${s})">${wordmark(C.ink, "url(#gHelperO)")}</g>`);
files["unihelper-mascot-wordmark-dark.svg"] = svg(1000, wmY + 70, `${scene({ dark: true })}<g transform="translate(${(1000 - 760) / 2},${wmY}) scale(${s})">${wordmark("#ffffff", "url(#gHelperO)")}</g>`, C.ink);
files["unihelper-mascot-dark.svg"] = svg(1000, 900, scene({ dark: true }), C.ink);
// Компактный знак: голова лисы в шапочке с полями (кадр 290..710 × 180..600 → квадрат 420).
const markOf = (o = {}) => `<g transform="translate(-290,-180)">${head(o)}</g>`;
const headMark = markOf();
files["unihelper-mark.svg"] = svg(420, 420, headMark);
files["unihelper-mark-dark.svg"] = svg(420, 420, markOf({ dark: true }));
// Иконка приложения/аватар: знак на круге в градиенте сайта и на светлом скруглённом квадрате.
const iconOf = (o) => `<g transform="translate(56,62) scale(0.95)">${markOf(o)}</g>`;
const inIcon = iconOf();
files["unihelper-icon-gradient.svg"] = svg(512, 512, `<rect width="512" height="512" rx="120" fill="url(#gPri)"/>${iconOf({ tassel: C.cream })}`);
files["unihelper-icon-light.svg"] = svg(512, 512, `<rect width="512" height="512" rx="120" fill="${C.paper}"/>${inIcon}`);
files["unihelper-icon-dark.svg"] = svg(512, 512, `<rect width="512" height="512" rx="120" fill="${C.ink}"/>${iconOf({ dark: true })}`);
files["unihelper-avatar-round.svg"] = svg(512, 512, `<circle cx="256" cy="256" r="256" fill="url(#gPri)"/>${iconOf({ tassel: C.cream })}`);
// Горизонтальный вариант: знак + надпись (как в шапке сайта).
const hs = 200 / capH; // высота заглавных ≈ половина знака (420 px)
const lock = (uni, helper, bg) => svg(Math.ceil(440 + wmW * hs + 40), 420, `${markOf({ dark: Boolean(bg) })}<g transform="translate(440,${226 + (capH * hs) / 2}) scale(${hs})">${wordmark(uni, helper)}</g>`, bg);
files["unihelper-horizontal.svg"] = lock(C.ink, "url(#gHelper)");
files["unihelper-horizontal-dark.svg"] = lock("#ffffff", "url(#gHelperO)", C.ink);
files["unihelper-wordmark-dark.svg"] = svg(Math.ceil(wmW * hs + 20), Math.ceil(capH * hs * 1.32), `<g transform="translate(10,${capH * hs}) scale(${hs})">${wordmark("#ffffff", "url(#gHelperO)")}</g>`, C.ink);
files["unihelper-wordmark.svg"] = svg(Math.ceil(wmW * hs + 20), Math.ceil(capH * hs * 1.32), `<g transform="translate(10,${capH * hs}) scale(${hs})">${wordmark(C.ink, "url(#gHelper)")}</g>`);
for (const [n, c] of Object.entries(files)) writeFileSync(`${OUT}/${n}`, c);
console.log(Object.keys(files).join("\n"));
