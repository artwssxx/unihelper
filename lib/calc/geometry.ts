// Геометрия графика без холста: сетка с подписями, явные графики, неявные кривые и области неравенств —
// готовыми строками SVG-путей. Тот же разбор, что в draw.ts (разрывы на асимптотах, marching squares),
// только результат — данные: их рисует приложение (react-native-svg) или любой другой вывод.
// Явные графики считаются адаптивно: крупный шаг, а где график круто идёт или обрывается — мельче.

import { crossings, curvePois, type Poi } from "./analysis";
import { fromPx, niceStep, toPx, type View } from "./draw";
import type { Val } from "./evaluate";
import { fmt, type Item, type Line } from "./model";

const r1 = (v: number) => Math.round(v * 10) / 10;
const branches = (v: Val): number[] => (typeof v === "number" ? [v] : Array.isArray(v) && typeof v[0] === "number" ? (v as number[]) : [NaN]);

export type GridLabel = { text: string; x: number; y: number; anchor: "middle" | "end" };
export interface GridGeo {
  /** Мелкая сетка (пятая часть шага), крупная сетка, оси. */
  minor: string;
  major: string;
  axes: string;
  labels: GridLabel[];
  step: number;
}

/** Сетка и подписи осей, как в draw(): шаг 1/2/5·10ⁿ примерно через `spacing` пикселей. */
export function gridGeometry(view: View, w: number, h: number, spacing = 80): GridGeo {
  const [x0, y1] = fromPx(view, w, h, 0, 0);
  const [x1, y0] = fromPx(view, w, h, w, h);
  const step = niceStep(spacing / view.scale);
  const minorStep = step / 5;
  const P = (x: number, y: number) => toPx(view, w, h, x, y);
  // По номеру линии, а не прибавлением: далеко от нуля x += шаг перестаёт расти (точность float).
  const ticks = (from: number, to: number, s: number) => {
    const out: number[] = [];
    const a = Math.ceil(from / s), b = Math.floor(to / s);
    for (let i = a; i <= b && out.length < 400; i++) out.push(i);
    return out;
  };
  const minor: string[] = [], major: string[] = [];
  for (const i of ticks(x0, x1, minorStep)) {
    const px = r1(Math.round(P(i * minorStep, 0)[0]) + 0.5);
    (i % 5 === 0 ? major : minor).push(`M${px} 0V${h}`);
  }
  for (const i of ticks(y0, y1, minorStep)) {
    const py = r1(Math.round(P(0, i * minorStep)[1]) + 0.5);
    (i % 5 === 0 ? major : minor).push(`M0 ${py}H${w}`);
  }
  const [ox, oy] = P(0, 0);
  const axes: string[] = [];
  if (oy >= -2 && oy <= h + 2) axes.push(`M0 ${r1(oy)}H${w}`);
  if (ox >= -2 && ox <= w + 2) axes.push(`M${r1(ox)} 0V${h}`);

  const labels: GridLabel[] = [];
  const ly = Math.min(Math.max(oy + 15, 13), h - 5);
  for (const i of ticks(x0, x1, step)) {
    if (i === 0) continue;
    labels.push({ text: fmt(i * step), x: r1(P(i * step, 0)[0]), y: r1(ly), anchor: "middle" });
  }
  const lx = Math.min(Math.max(ox - 5, 30), w - 4);
  for (const i of ticks(y0, y1, step)) {
    if (i === 0) continue;
    labels.push({ text: fmt(i * step), x: r1(lx), y: r1(P(0, i * step)[1] + 4), anchor: "end" });
  }
  return { minor: minor.join(""), major: major.join(""), axes: axes.join(""), labels, step };
}

export type CurveItem = Extract<Item, { t: "curve" }>;
export type SampleOpts = { step?: number; depth?: number };

/** Путь явного графика y = f(x) или x = g(y): отрезки без разрывов (асимптоты и вне области определения — пропуск).
 *  step — базовый шаг в пикселях; там, где соседние точки дальше 3 px друг от друга или график обрывается,
 *  шаг делится пополам до `depth` раз. */
export function curvePath(it: CurveItem, view: View, w: number, h: number, opts: SampleOpts = {}): string {
  const step = opts.step ?? 2, depth = opts.depth ?? 3;
  const n = it.axis === "y" ? w : h;
  const lim = it.axis === "y" ? h : w;
  const far = lim * 50;
  const qOf = (p: number): number[] => {
    const t = it.axis === "y" ? fromPx(view, w, h, p, 0)[0] : fromPx(view, w, h, 0, p)[1];
    return branches(it.f(t)).map((v) => (it.axis === "y" ? toPx(view, w, h, 0, v)[1] : toPx(view, w, h, v, 0)[0]));
  };
  const ok = (q: number | undefined) => q !== undefined && Number.isFinite(q) && Math.abs(q) <= far;

  // Точки по порядку: [пиксель вдоль оси, значения веток в пикселях].
  const samples: [number, number[]][] = [];
  const refine = (pa: number, qa: number[], pb: number, qb: number[], d: number) => {
    if (d >= depth) return;
    let need = false;
    for (let b = 0; b < Math.max(qa.length, qb.length) && !need; b++) {
      const a = qa[b], c = qb[b];
      if (ok(a) !== ok(c)) need = true;
      else if (ok(a) && Math.abs(a - c) > 3) need = true;
    }
    if (!need) return;
    const pm = (pa + pb) / 2, qm = qOf(pm);
    refine(pa, qa, pm, qm, d + 1);
    samples.push([pm, qm]);
    refine(pm, qm, pb, qb, d + 1);
  };
  let prev: [number, number[]] | null = null;
  for (let p = 0; ; p += step) {
    const pp = Math.min(p, n);
    const q = qOf(pp);
    if (prev) refine(prev[0], prev[1], pp, q, 0);
    samples.push([pp, q]);
    prev = [pp, q];
    if (pp >= n) break;
  }

  // Ветка → отрезки без разрывов → точки (как в draw()).
  const segs: [number, number][][][] = [];
  for (const [p, qs] of samples) {
    qs.forEach((q, b) => {
      const br = (segs[b] ??= [[]]);
      const cur = br[br.length - 1];
      if (!ok(q)) {
        if (cur.length) br.push([]);
        return;
      }
      const pt: [number, number] = it.axis === "y" ? [p, q] : [q, p];
      const last = cur[cur.length - 1];
      // скачок больше экрана — асимптота, не соединяем
      if (last && Math.abs((it.axis === "y" ? last[1] : last[0]) - q) > lim * 1.5) br.push([pt]);
      else cur.push(pt);
    });
  }
  const out: string[] = [];
  for (const br of segs) {
    for (const seg of br ?? []) {
      if (seg.length < 2) continue;
      out.push(`M${r1(seg[0][0])} ${r1(seg[0][1])}`);
      for (let k = 1; k < seg.length; k++) out.push(`L${r1(seg[k][0])} ${r1(seg[k][1])}`);
    }
  }
  return out.join("");
}

export interface ImplicitGeo {
  /** Область неравенства (пусто для уравнения) — прямоугольники, слитые по строкам. */
  fill: string;
  /** Граница F = 0. */
  stroke: string;
  /** Строгое неравенство — граница пунктиром. */
  dashed: boolean;
}

/** Неявная кривая F(x, y) = 0 (marching squares) и область неравенства, как в draw(). cell — размер клетки в пикселях. */
export function implicitGeometry(F: (x: number, y: number) => number, op: string, view: View, w: number, h: number, cell = 4): ImplicitGeo {
  const cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / cell) + 1;
  const vals = new Float64Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [x, y] = fromPx(view, w, h, c * cell, r * cell);
      let v: number;
      try {
        v = F(x, y);
      } catch {
        v = NaN;
      }
      vals[r * cols + c] = v;
    }
  }
  const V = (c: number, r: number) => vals[r * cols + c];

  const fill: string[] = [];
  if (op !== "=") {
    const inside = (v: number) => (op === "<" || op === "<=" ? v < 0 : v > 0);
    for (let r = 0; r < rows - 1; r++) {
      let start = -1;
      for (let c = 0; c <= cols - 1; c++) {
        let isIn = false;
        if (c < cols - 1) {
          const m = (V(c, r) + V(c + 1, r) + V(c, r + 1) + V(c + 1, r + 1)) / 4;
          isIn = Number.isFinite(m) && inside(m);
        }
        if (isIn && start < 0) start = c;
        if (!isIn && start >= 0) {
          fill.push(`M${start * cell} ${r * cell}h${(c - start) * cell}v${cell}h${-(c - start) * cell}z`);
          start = -1;
        }
      }
    }
  }

  const segs: number[][] = [];
  const lerp = (a: number, b: number) => (a / (a - b)) * cell;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = V(c, r), b = V(c + 1, r), d = V(c, r + 1), e = V(c + 1, r + 1);
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(d) || !Number.isFinite(e)) continue;
      // Разрыв (например, 1/x): огромные значения разных знаков — не кривая.
      const big = Math.max(Math.abs(a), Math.abs(b), Math.abs(d), Math.abs(e));
      if (big > 1e6 * (1 + Math.min(Math.abs(a), Math.abs(b), Math.abs(d), Math.abs(e)))) continue;
      const X = c * cell, Y = r * cell;
      const pts: [number, number][] = [];
      if (a * b < 0) pts.push([X + lerp(a, b), Y]);
      if (b * e < 0) pts.push([X + cell, Y + lerp(b, e)]);
      if (d * e < 0) pts.push([X + lerp(d, e), Y + cell]);
      if (a * d < 0) pts.push([X, Y + lerp(a, d)]);
      for (let k = 0; k + 1 < pts.length; k += 2) {
        const sg = [r1(pts[k][0]), r1(pts[k][1]), r1(pts[k + 1][0]), r1(pts[k + 1][1])];
        if (sg[0] !== sg[2] || sg[1] !== sg[3]) segs.push(sg);
      }
    }
  }
  return { fill: fill.join(""), stroke: joinSegments(segs), dashed: op === "<" || op === ">" };
}

/** Отрезки клеток → ломаные: соседние клетки делят концы (одна и та же точка на общем ребре).
 *  Путь короче, а пунктир строгого неравенства идёт по всей кривой, а не начинается заново в каждой клетке. */
export function joinSegments(segs: number[][]): string {
  const key = (x: number, y: number) => `${x},${y}`;
  const at = new Map<string, number[]>();
  segs.forEach((s, i) => {
    for (const k of [key(s[0], s[1]), key(s[2], s[3])]) {
      const list = at.get(k);
      if (list) list.push(i);
      else at.set(k, [i]);
    }
  });
  const used = new Uint8Array(segs.length);
  // Идём от точки (x, y) по неиспользованным отрезкам, пока цепочка не кончится.
  const walk = (x: number, y: number): [number, number][] => {
    const out: [number, number][] = [];
    for (;;) {
      const next = at.get(key(x, y))?.find((j) => !used[j]);
      if (next === undefined) return out;
      used[next] = 1;
      const s = segs[next];
      [x, y] = s[0] === x && s[1] === y ? [s[2], s[3]] : [s[0], s[1]];
      out.push([x, y]);
    }
  };
  const out: string[] = [];
  segs.forEach((s, i) => {
    if (used[i]) return;
    used[i] = 1;
    const fwd = walk(s[2], s[3]);
    const back = walk(s[0], s[1]).reverse();
    const pts: [number, number][] = [...back, [s[0], s[1]], [s[2], s[3]], ...fwd];
    out.push(`M${pts[0][0]} ${pts[0][1]}`);
    for (let k = 1; k < pts.length; k++) out.push(`L${pts[k][0]} ${pts[k][1]}`);
  });
  return out.join("");
}

/** y = f(x) как числовая функция (для особых точек); x = g(y) и списки — нет. */
export const scalarFn = (it: Item | undefined): ((x: number) => number) | null =>
  it?.t === "curve" && it.axis === "y"
    ? (x: number) => {
        const v = it.f(x);
        return typeof v === "number" ? v : NaN;
      }
    : null;

/** Особые точки выбранной строки на [x0, x1]: корни, пересечение с осью y, экстремумы и пересечения с другими видимыми графиками. */
export function linePois(lines: Line[], items: Item[], index: number, x0: number, x1: number, max = 40): Poi[] {
  if (index < 0 || !lines[index] || lines[index].hidden) return [];
  const f = scalarFn(items[index]);
  if (!f) return [];
  const out = curvePois(f, x0, x1);
  items.forEach((it, j) => {
    const g = j !== index && !lines[j]?.hidden ? scalarFn(it) : null;
    if (g) out.push(...crossings(f, g, x0, x1));
  });
  return out.slice(0, max);
}
