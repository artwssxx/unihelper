// Общие части лиса UniHelper (логотип и маскот Юни). Рисунок — в координатах исходника brand/logo
// (сцена 1000×900), поэтому центры вращения анимаций заданы прямо в этих координатах (transform-origin в px
// при transform-box: view-box). Цвета — токены --fx-* из globals.css; анимации — классы .fx-* там же.
// Без хуков: годится и для серверных страниц.

import type { CSSProperties, ReactNode } from "react";

export type FoxMood = "idle" | "wave" | "thinking" | "happy";

/** Заливка токеном: v("fur") → fill: var(--fx-fur). */
export const v = (name: string): CSSProperties => ({ fill: `var(--fx-${name})` });
/** Центр вращения/масштаба в координатах рисунка. */
export const o = (x: number, y: number): CSSProperties => ({ transformOrigin: `${x}px ${y}px` });
const stroke = (name: string, width: number): CSSProperties => ({ fill: "none", stroke: `var(--fx-${name})`, strokeWidth: width, strokeLinecap: "round", strokeLinejoin: "round" });

/** Голова в шапочке: уши, глаза (моргают, подмигивают, смотрят), кисточка. */
export function FoxHead({ mood }: { mood: FoxMood }) {
  const happy = mood === "happy";
  return (
    <g className="fx-head" style={o(500, 570)}>
      <g className="fx-ear-l" style={o(420, 322)}>
        <path d="M376,356 L342,228 C338,210 354,200 368,210 L470,290 Z" style={v("fur")} />
        <path d="M388,332 L370,252 L428,298 Z" style={v("cream")} />
      </g>
      <g className="fx-ear-r" style={o(580, 322)}>
        <path d="M624,356 L658,228 C662,210 646,200 632,210 L530,290 Z" style={v("fur")} />
        <path d="M612,332 L630,252 L572,298 Z" style={v("cream")} />
      </g>
      <path d="M500,276 C590,276 648,330 652,410 C654,452 640,486 618,508 L664,536 C620,566 566,582 500,582 C434,582 380,566 336,536 L382,508 C360,486 346,452 348,410 C352,330 410,276 500,276 Z" style={v("fur")} />
      <path d="M366,470 C384,524 434,568 500,570 C566,568 616,524 634,470 C604,506 566,516 540,504 C528,526 514,534 500,534 C486,534 472,526 460,504 C434,516 396,506 366,470 Z" style={v("cream")} />
      <ellipse cx="412" cy="486" rx="22" ry="12" style={v("blush")} opacity={0.75} />
      <ellipse cx="588" cy="486" rx="22" ry="12" style={v("blush")} opacity={0.75} />
      {happy ? (
        <g>
          <path d="M422,450 Q446,416 470,450" style={stroke("ink", 11)} />
          <path d="M530,450 Q554,416 578,450" style={stroke("ink", 11)} />
        </g>
      ) : (
        <g className="fx-look">
          <g className="fx-blink" style={o(446, 440)}>
            <ellipse cx="446" cy="440" rx="22" ry="27" style={v("ink")} />
            <circle cx="454" cy="430" r="8" style={v("white")} />
            <circle cx="441" cy="452" r="3.5" style={v("white")} opacity={0.8} />
          </g>
          <g className="fx-wink" style={o(554, 440)}>
            <g className="fx-blink" style={o(554, 440)}>
              <ellipse cx="554" cy="440" rx="22" ry="27" style={v("ink")} />
              <circle cx="562" cy="430" r="8" style={v("white")} />
              <circle cx="549" cy="452" r="3.5" style={v("white")} opacity={0.8} />
            </g>
          </g>
        </g>
      )}
      <path d="M484,490 C484,480 516,480 516,490 C516,500 506,507 500,507 C494,507 484,500 484,490 Z" style={v("ink")} />
      {happy ? (
        <g>
          <path d="M466,514 C474,560 526,560 534,514 C516,523 484,523 466,514 Z" style={v("ink")} />
          <path d="M482,538 C490,553 510,553 518,538 C510,532 490,532 482,538 Z" style={v("tongue")} />
        </g>
      ) : (
        <g>
          <path d="M474,516 C482,544 518,544 526,516 C514,522 486,522 474,516 Z" style={v("ink")} />
          <path d="M486,530 C492,540 508,540 514,530 C508,526 492,526 486,530 Z" style={v("tongue")} />
        </g>
      )}
      {/* академическая шапочка; кисточка качается от пуговицы */}
      <path d="M446,300 L446,340 C476,360 560,360 594,338 L594,298 Z" style={v("cap-band")} />
      <path d="M370,284 L516,232 L664,282 L518,334 Z" style={{ fill: "var(--fx-cap)", stroke: "var(--fx-cap-rim)", strokeWidth: 4, strokeLinejoin: "round" }} />
      <path d="M370,284 L516,232 L664,282 L516,262 Z" style={v("cap-hi")} />
      <g className="fx-tassel" style={o(517, 283)}>
        <path d="M517,283 C580,292 628,300 646,318 L646,350" style={{ ...stroke("tassel", 7), fill: "none" }} />
        <path d="M636,350 h20 l6,40 c0,8 -32,8 -32,0 Z" style={v("tassel")} />
      </g>
      <circle cx="517" cy="283" r="9" style={v("tassel")} />
    </g>
  );
}

// ── кубики с «гербами» вузов ──
const shieldPath = (s: number) => `M${-s},${-s * 1.05} H${s} V${s * 0.05} C${s},${s * 0.75} ${s * 0.45},${s * 1.05} 0,${s * 1.25} C${-s * 0.45},${s * 1.05} ${-s},${s * 0.75} ${-s},${s * 0.05} Z`;
const white = v("white");

export const SYM = {
  bookShield: (c: string) => (
    <>
      <path d={shieldPath(30)} style={stroke("white", 9)} />
      <path d="M-18,-12 C-10,-16 -4,-14 0,-9 C4,-14 10,-16 18,-12 V12 C10,8 4,9 0,13 C-4,9 -10,8 -18,12 Z" style={white} />
      <path d="M0,-9 V13" style={stroke(c, 3)} />
    </>
  ),
  crown: () => (
    <>
      <path d="M-34,16 L-38,-18 L-18,0 L0,-26 L18,0 L38,-18 L34,16 Z" style={{ ...white, stroke: "var(--fx-white)", strokeWidth: 6, strokeLinejoin: "round" }} />
      <rect x="-36" y="22" width="72" height="10" rx="5" style={white} />
      <circle cx="0" cy="-34" r="6" style={white} />
    </>
  ),
  leaf: () => (
    <path d="M0,-38 L8,-20 L22,-26 L18,-8 L36,-10 L24,6 L30,12 L10,12 L12,26 L2,20 L2,38 L-2,38 L-2,20 L-12,26 L-10,12 L-30,12 L-24,6 L-36,-10 L-18,-8 L-22,-26 L-8,-20 Z" style={{ ...white, stroke: "var(--fx-white)", strokeWidth: 3, strokeLinejoin: "round" }} />
  ),
  chevronShield: () => (
    <>
      <path d={shieldPath(28)} style={{ fill: "var(--fx-ink)", stroke: "var(--fx-white)", strokeWidth: 7, strokeLinejoin: "round" }} />
      <path d="M-20,2 L0,-14 L20,2" style={stroke("fur", 9)} />
      <path d="M-16,18 L0,6 L16,18" style={stroke("fur", 9)} />
    </>
  ),
  crestShield: (c: string) => (
    <>
      <path d={shieldPath(32)} style={white} />
      <path d="M-20,8 L0,-8 L20,8" style={stroke(c, 10)} />
      <circle cx="-14" cy="-20" r="5" style={v(c)} />
      <circle cx="0" cy="-22" r="5" style={v(c)} />
      <circle cx="14" cy="-20" r="5" style={v(c)} />
    </>
  ),
  booksShield: () => (
    <>
      <path d={shieldPath(30)} style={stroke("white", 8)} />
      <rect x="-17" y="-16" width="14" height="12" rx="2" style={white} />
      <rect x="3" y="-16" width="14" height="12" rx="2" style={white} />
      <rect x="-7" y="4" width="14" height="12" rx="2" style={white} />
    </>
  ),
  // Буква Y из Manrope 800 (как в надписи).
  Y: () => (
    <g transform="translate(-26.46,30.24) scale(0.042)">
      <path d="M492 0V-586L0 -1440H318L630 -898L942 -1440H1260L768 -586V0Z" style={white} />
    </g>
  ),
};

/** Кубик: грань, тень снизу (объём), блик, символ по центру. c — имя токена цвета (тень — c-2). */
export function Block({ x, y, w, h, c, rot = 0, children }: { x: number; y: number; w: number; h: number; c: string; rot?: number; children: ReactNode }) {
  const cx = x + w / 2, cy = y + h / 2;
  return (
    <g transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}>
      <rect x={x} y={y + 10} width={w} height={h} rx={24} style={v(`${c}-2`)} />
      <rect x={x} y={y} width={w} height={h} rx={24} style={v(c)} />
      <rect x={x + 10} y={y + 8} width={w - 20} height={10} rx={5} style={white} opacity={0.14} />
      <g transform={`translate(${cx},${cy + 2})`}>{children}</g>
    </g>
  );
}
