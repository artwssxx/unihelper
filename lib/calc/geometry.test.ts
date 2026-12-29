import { describe, expect, it } from "vitest";
import { fromPx, toPx, type View } from "./draw";
import { curvePath, gridGeometry, implicitGeometry, joinSegments, linePois, type CurveItem } from "./geometry";
import { applyKey } from "./keys";
import { buildModel, type Line } from "./model";

const HOME: View = { cx: 0, cy: 0, scale: 40 };
const W = 400, H = 300;
const lines = (...texts: string[]): Line[] => texts.map((text, i) => ({ id: String(i), kind: "expr", text, color: "#000" }));
const items = (...texts: string[]) => buildModel(lines(...texts)).items;
const curve = (text: string) => items(text)[0] as CurveItem;
/** Отрезки пути: каждый начинается с M. */
const segments = (d: string) => d.split("M").filter(Boolean).map((s) => s.split("L").map((p) => p.trim().split(" ").map(Number)));

describe("геометрия графика: сетка", () => {
  it("шаг, подписи без нуля, оси через начало координат", () => {
    const g = gridGeometry(HOME, W, H);
    expect(g.step).toBe(2);
    const xs = g.labels.filter((l) => l.anchor === "middle").map((l) => l.text);
    expect(xs).toEqual(["-4", "-2", "2", "4"]);
    expect(g.labels.some((l) => l.text === "0")).toBe(false);
    expect(g.axes).toBe("M0 150H400M200 0V300");
    // подпись x = 2 — под осью, по центру своей линии
    const two = g.labels.find((l) => l.text === "2" && l.anchor === "middle")!;
    expect(two.x).toBe(280);
    expect(two.y).toBe(165);
  });
  it("оси вне экрана не рисуются, подписи прижаты к краю; далеко от нуля сетка не зависает", () => {
    const g = gridGeometry({ cx: 1000, cy: 1000, scale: 40 }, W, H);
    expect(g.axes).toBe("");
    expect(g.labels.find((l) => l.anchor === "middle")!.y).toBe(H - 5);
    const far = gridGeometry({ cx: 1e17, cy: 0, scale: 1e6 }, W, H);
    expect(far.major.length + far.minor.length).toBeLessThan(200000);
  });
});

describe("геометрия графика: явные графики", () => {
  it("прямая — один отрезок через весь экран, точки на графике", () => {
    const d = curvePath(curve("y = 2x + 1"), HOME, W, H);
    const segs = segments(d);
    expect(segs).toHaveLength(1);
    const first = segs[0][0], last = segs[0].at(-1)!;
    expect(first[0]).toBe(0);
    expect(last[0]).toBe(W);
    for (const [px, py] of segs[0]) {
      const [x, y] = fromPx(HOME, W, H, px, py);
      expect(y).toBeCloseTo(2 * x + 1, 1);
    }
  });
  it("асимптота 1/x и tan x — разрыв, а не вертикальная черта", () => {
    expect(segments(curvePath(curve("y = 1/x"), HOME, W, H))).toHaveLength(2);
    const tan = segments(curvePath(curve("y = tan x"), HOME, W, H));
    expect(tan.length).toBeGreaterThanOrEqual(3);
    for (const seg of tan) {
      for (let k = 1; k < seg.length; k++) expect(Math.abs(seg[k][1] - seg[k - 1][1])).toBeLessThan(H * 1.5);
    }
  });
  it("вне области определения — пусто; у края области шаг мельче", () => {
    const sqrt = segments(curvePath(curve("y = sqrt(x)"), HOME, W, H));
    expect(sqrt).toHaveLength(1);
    // график начинается почти точно в x = 0 (адаптивный шаг у края)
    expect(fromPx(HOME, W, H, sqrt[0][0][0], 0)[0]).toBeLessThan(0.02);
    expect(curvePath(curve("y = sqrt(-1 - x^2)"), HOME, W, H)).toBe("");
  });
  it("x = g(y) и списки — несколько веток", () => {
    expect(segments(curvePath(curve("x = y^2"), HOME, W, H))).toHaveLength(1);
    expect(segments(curvePath(curve("y = [1, 2, 3]x"), HOME, W, H))).toHaveLength(3);
  });
  it("черновое качество — меньше точек, та же форма", () => {
    const fine = curvePath(curve("y = sin x"), HOME, W, H);
    const draft = curvePath(curve("y = sin x"), HOME, W, H, { step: 4, depth: 1 });
    expect(draft.length).toBeLessThan(fine.length);
    expect(segments(draft)).toHaveLength(1);
  });
});

describe("геометрия графика: неявные кривые и неравенства", () => {
  it("окружность: граница из отрезков на расстоянии 5 от центра, без заливки", () => {
    const it0 = items("x^2 + y^2 = 25")[0];
    if (it0.t !== "implicit") throw new Error("не неявная");
    const g = implicitGeometry(it0.F, it0.op, HOME, W, H);
    expect(g.fill).toBe("");
    expect(g.dashed).toBe(false);
    const pts = segments(g.stroke).flat();
    expect(pts.length).toBeGreaterThan(50);
    for (const [px, py] of pts) {
      const [x, y] = fromPx(HOME, W, H, px, py);
      expect(Math.hypot(x, y)).toBeCloseTo(5, 0);
    }
  });
  it("строгое неравенство: заливка слита в полосы по строкам, граница пунктиром", () => {
    const it0 = items("y < x")[0];
    if (it0.t !== "implicit") throw new Error("не неявная");
    const g = implicitGeometry(it0.F, it0.op, HOME, W, H, 4);
    expect(g.dashed).toBe(true);
    const rects = g.fill.match(/M/g)?.length ?? 0;
    // одна полоса на строку клеток, а не клетка на клетку
    expect(rects).toBeLessThanOrEqual(Math.ceil(H / 4) + 1);
    expect(rects).toBeGreaterThan(50);
    // точка (2, 0) — внутри области: её клетка лежит в одной из полос
    const [px, py] = toPx(HOME, W, H, 2, 0);
    const row = Math.floor(py / 4) * 4;
    const strip = g.fill.split("M").filter(Boolean).map((s) => s.match(/^([\d.-]+) ([\d.-]+)h([\d.-]+)/)!.slice(1).map(Number)).find(([, y]) => y === row)!;
    expect(strip[0]).toBeLessThanOrEqual(px);
    expect(strip[0] + strip[2]).toBeGreaterThanOrEqual(px);
  });
  it("отрезки клеток сшиваются в ломаные: окружность — один замкнутый путь", () => {
    const it0 = items("x^2 + y^2 = 25")[0];
    if (it0.t !== "implicit") throw new Error("не неявная");
    // окружность радиуса 5 (200 px) целиком на холсте 400 × 420 — один путь; на 400 × 300 срезана сверху и снизу — две дуги
    const paths = segments(implicitGeometry(it0.F, it0.op, HOME, 420, 420).stroke);
    expect(paths).toHaveLength(1);
    expect(segments(implicitGeometry(it0.F, it0.op, HOME, W, H).stroke)).toHaveLength(2);
    expect(paths[0][0]).toEqual(paths[0].at(-1));
    expect(segments(joinSegments([[0, 0, 1, 1], [2, 2, 1, 1], [5, 5, 6, 6]]))).toEqual([[[0, 0], [1, 1], [2, 2]], [[5, 5], [6, 6]]]);
  });
  it("разрыв 1/x не рисуется как кривая", () => {
    const it0 = items("x y = 1")[0];
    if (it0.t !== "implicit") throw new Error("не неявная");
    const g = implicitGeometry(it0.F, it0.op, HOME, W, H);
    for (const [px, py] of segments(g.stroke).flat()) {
      const [x, y] = fromPx(HOME, W, H, px, py);
      expect(Math.abs(x * y - 1)).toBeLessThan(0.3);
    }
  });
});

describe("особые точки выбранной строки", () => {
  it("корни, пересечение с осью y, вершина и пересечение с другим графиком", () => {
    const ls = lines("y = x^2 - 4", "y = x + 2", "x = 3");
    const its = buildModel(ls).items;
    const p = linePois(ls, its, 0, -5, 5);
    const kinds = p.map((q) => q.kind).sort();
    expect(kinds).toEqual(["cross", "cross", "min", "root", "root", "yint"]);
    expect(p.find((q) => q.kind === "min")!.y).toBeCloseTo(-4, 4);
    const cross = p.filter((q) => q.kind === "cross").map((q) => Math.round(q.x * 1e4) / 1e4).sort((a, b) => a - b);
    expect(cross).toEqual([-2, 3]);
  });
  it("скрытая строка и не график — без точек", () => {
    const ls = lines("y = x^2 - 4", "a = 2");
    ls[0].hidden = true;
    const its = buildModel(ls).items;
    expect(linePois(ls, its, 0, -5, 5)).toEqual([]);
    expect(linePois(ls, its, 1, -5, 5)).toEqual([]);
  });
});

describe("экранная клавиатура", () => {
  it("вставка у курсора с заменой выделения и сдвигом курсора внутрь скобок", () => {
    expect(applyKey("y=x", 3, 3, { insert: "^2" })).toEqual({ text: "y=x^2", caret: 5 });
    expect(applyKey("y=x", 2, 3, { insert: "sqrt()", caret: -1 })).toEqual({ text: "y=sqrt()", caret: 7 });
    expect(applyKey("x".repeat(200), 0, 0, { insert: "1" })).toEqual({ text: "x".repeat(200), caret: 0 });
  });
  it("стирание, курсор, дробь", () => {
    expect(applyKey("abc", 3, 3, { cmd: "back" })).toEqual({ text: "ab", caret: 2 });
    expect(applyKey("abc", 0, 2, { cmd: "back" })).toEqual({ text: "c", caret: 0 });
    expect(applyKey("abc", 0, 0, { cmd: "back" })).toEqual({ text: "abc", caret: 0 });
    expect(applyKey("abc", 0, 0, { cmd: "left" }).caret).toBe(0);
    expect(applyKey("abc", 3, 3, { cmd: "right" }).caret).toBe(3);
    expect(applyKey("y=3", 3, 3, { cmd: "frac" })).toEqual({ text: "y=3/()", caret: 5 });
    expect(applyKey("y=", 2, 2, { cmd: "frac" })).toEqual({ text: "y=()/()", caret: 3 });
    expect(applyKey("y=x+1", 2, 5, { cmd: "frac" })).toEqual({ text: "y=(x+1)/()", caret: 9 });
  });
});
