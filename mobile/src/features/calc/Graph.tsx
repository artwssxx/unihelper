import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture, type GestureTouchEvent, type PanGestureConfig } from "react-native-gesture-handler";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";
import type { Poi } from "@/lib/calc/analysis";
import { fromPx, nearestOnCurves, toPx, type Trace, type View as GraphView } from "@/lib/calc/draw";
import type { Val } from "@/lib/calc/evaluate";
import { curvePath, gridGeometry, implicitGeometry, linePois, type GridGeo, type ImplicitGeo } from "@/lib/calc/geometry";
import { fmt, type Item, type Line } from "@/lib/calc/model";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Glyph } from "./glyphs";
import { HOME, paint } from "./store";

// График калькулятора на react-native-svg: сетка с подписями, графики, неявные кривые и области неравенств,
// точки, особые точки выбранной строки. Геометрию считает общий код сайта (lib/calc/geometry.ts — тот же разбор,
// что у холста сайта). Пальцы: перетаскивание, щипок, нажатие (особая точка → координаты, график → выбрать строку,
// пусто → снять выбор), по выбранному графику палец ведёт точку-трассировку. Во время жеста — черновое качество,
// вид живёт внутри графика и уходит в общее состояние, когда пальцы отпущены.

const MIN_SCALE = 1e-3, MAX_SCALE = 1e6;
const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
const branchVals = (v: Val): number[] => (typeof v === "number" ? [v] : Array.isArray(v) && typeof v[0] === "number" ? (v as number[]) : []);

export const POI_NAME: Record<Poi["kind"], string> = { root: "корень", yint: "пересечение с осью y", min: "минимум", max: "максимум", cross: "пересечение" };

type Shape = { i: number; color: string; curve?: string; implicit?: ImplicitGeo };

type Props = {
  lines: Line[];
  items: Item[];
  view: GraphView;
  onView: (v: GraphView) => void;
  grid: boolean;
  focusIdx: number;
  onFocusLine: (id: string | null) => void;
  selected: Poi | null;
  onSelect: (p: Poi | null) => void;
  compact?: boolean;
};

export function Graph({ lines, items, view: committed, onView, grid, focusIdx, onFocusLine, selected, onSelect, compact }: Props) {
  const { t } = useTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<GraphView | null>(null);
  const [trace, setTrace] = useState<Trace>(null);
  const view = live ?? committed;
  const moving = live !== null;
  // Пальцы отпущены — сначала тот же черновой кадр, точный пересчёт — следом, в фоне (экран не замирает).
  const settled = useDeferredValue(!moving);
  const draft = moving || !settled;
  const { w, h } = size;

  // Для обработчиков жестов — всегда свежие значения без пересоздания жеста.
  const latest = useRef({ view, w, h, lines, items, focusIdx, pois: [] as Poi[] });

  const raf = useRef(0);
  const pending = useRef<GraphView | null>(null);
  const tween = useRef(0);
  const schedule = (v: GraphView) => {
    pending.current = v;
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; if (pending.current) setLive(pending.current); });
  };
  const commit = (v: GraphView | null) => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
    pending.current = null;
    if (v) onView(v);
    setLive(null);
  };
  useEffect(() => () => { cancelAnimationFrame(raf.current); cancelAnimationFrame(tween.current); }, []);

  // Геометрия: сетка и подписи, графики строк. Во время жеста — крупнее шаг и клетка.
  const gridGeo = useMemo<GridGeo | null>(() => (w && h ? gridGeometry(view, w, h, compact ? 70 : 80) : null), [view, w, h, compact]);
  const shapes = useMemo<Shape[]>(() => {
    if (!w || !h) return [];
    const out: Shape[] = [];
    items.forEach((it, i) => {
      const line = lines[i];
      if (!line || line.hidden) return;
      const color = paint(line.color, t.dark);
      if (it.t === "curve") out.push({ i, color, curve: curvePath(it, view, w, h, draft ? { step: 4, depth: 1 } : { step: 2, depth: 3 }) });
      else if (it.t === "implicit") out.push({ i, color, implicit: implicitGeometry(it.F, it.op, view, w, h, draft ? 10 : 6) });
    });
    return out;
  }, [items, lines, view, w, h, draft, t.dark]);

  // Особые точки — по уже отпущенному виду (во время жеста не пересчитываются, только двигаются вместе с графиком).
  const poiView = useDeferredValue(committed);
  const [cx0, cx1] = w ? [fromPx(poiView, w, h, 0, 0)[0], fromPx(poiView, w, h, w, 0)[0]] : [0, 0];
  const pois = useMemo<Poi[]>(() => (w ? linePois(lines, items, focusIdx, cx0, cx1) : []), [lines, items, focusIdx, cx0, cx1, w]);

  useEffect(() => {
    latest.current = { view, w, h, lines, items, focusIdx, pois };
  });

  // Трассировка держится за свою строку: строку убрали или скрыли — точка исчезает; график изменился
  // (ползунок) — точка остаётся на нём при том же x (для x = g(y) — при том же y).
  const shownTrace = useMemo<Trace>(() => {
    const line = trace ? lines[trace.line] : undefined;
    const it = trace ? items[trace.line] : undefined;
    if (!trace || !line || line.hidden || it?.t !== "curve") return null;
    const cur = it.axis === "y" ? trace.y : trace.x;
    const vals = branchVals(it.f(it.axis === "y" ? trace.x : trace.y)).filter(Number.isFinite);
    if (!vals.length) return null;
    const v = vals.reduce((a, b) => (Math.abs(b - cur) < Math.abs(a - cur) ? b : a));
    const color = paint(line.color, t.dark);
    return it.axis === "y" ? { ...trace, y: v, color } : { ...trace, x: v, color };
  }, [trace, items, lines, t.dark]);

  /** Точка на графике строки i под пальцем (ближайшая ветка). */
  const traceAt = (i: number, px: number, py: number): Trace => {
    const L = latest.current;
    const it = L.items[i];
    if (it?.t !== "curve") return null;
    const [x, y] = fromPx(L.view, L.w, L.h, px, py);
    let best: Trace = null, bestD = Infinity;
    for (const v of branchVals(it.f(it.axis === "y" ? x : y))) {
      if (!Number.isFinite(v)) continue;
      const pt = it.axis === "y" ? { x, y: v } : { x: v, y };
      const [qx, qy] = toPx(L.view, L.w, L.h, pt.x, pt.y);
      const d = Math.hypot(qx - px, qy - py);
      if (d < bestD) { bestD = d; best = { ...pt, color: paint(L.lines[i].color, t.dark), line: i }; }
    }
    return best;
  };

  // Жест: свои расчёты по пальцам, как у сайта (components/calc/Graph.tsx): один палец — сдвиг или трассировка,
  // два — масштаб вокруг середины с переносом, без движения — нажатие.
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gest = useRef<{ moved: boolean; start: GraphView; x: number; y: number; dist?: number; mx?: number; my?: number; mode: "pan" | "trace"; line: number } | null>(null);

  const rebase = (mode: "pan" | "trace", line: number) => {
    const pts = [...ptrs.current.values()];
    if (!pts.length) return;
    const two = pts.length >= 2;
    gest.current = {
      moved: gest.current?.moved ?? false,
      start: latest.current.view,
      x: pts[0].x, y: pts[0].y,
      dist: two ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || undefined : undefined,
      mx: two ? (pts[0].x + pts[1].x) / 2 : undefined,
      my: two ? (pts[0].y + pts[1].y) / 2 : undefined,
      mode: two ? "pan" : mode,
      line,
    };
  };

  const onDown = (touches: { id: number; x: number; y: number }[]) => {
    // Палец во время плавного масштаба — останавливаемся там, где сейчас.
    if (tween.current) {
      cancelAnimationFrame(tween.current);
      tween.current = 0;
      commit(latest.current.view);
    }
    const first = ptrs.current.size === 0;
    for (const p of touches) ptrs.current.set(p.id, { x: p.x, y: p.y });
    if (first) {
      gest.current = null;
      // По выбранному графику палец ведёт точку; в остальных местах — сдвигает плоскость.
      const L = latest.current;
      const p = touches[0];
      const near = L.focusIdx >= 0 ? traceAt(L.focusIdx, p.x, p.y) : null;
      const close = near ? Math.hypot(toPx(L.view, L.w, L.h, near.x, near.y)[0] - p.x, toPx(L.view, L.w, L.h, near.x, near.y)[1] - p.y) < 26 : false;
      rebase(close ? "trace" : "pan", L.focusIdx);
    } else {
      // второй палец: дальше — щипок от текущего вида
      if (pending.current) latest.current.view = pending.current;
      rebase("pan", -1);
    }
  };

  const onMove = (touches: { id: number; x: number; y: number }[]) => {
    for (const p of touches) if (ptrs.current.has(p.id)) ptrs.current.set(p.id, { x: p.x, y: p.y });
    const g = gest.current;
    if (!g) return;
    const { w: W, h: H } = latest.current;
    const pts = [...ptrs.current.values()];
    if (pts.length >= 2 && g.dist && g.mx !== undefined && g.my !== undefined) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      const scale = clampScale(g.start.scale * (d / g.dist));
      const [x, y] = fromPx(g.start, W, H, g.mx, g.my);
      g.moved = true;
      schedule({ scale, cx: x - (mx - W / 2) / scale, cy: y + (my - H / 2) / scale });
      return;
    }
    const p = pts[0];
    if (!p) return;
    const dx = p.x - g.x, dy = p.y - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 6) return;
    g.moved = true;
    if (g.mode === "trace") {
      const tr = traceAt(g.line, p.x, p.y);
      if (tr) setTrace(tr);
      return;
    }
    schedule({ ...g.start, cx: g.start.cx - dx / g.start.scale, cy: g.start.cy + dy / g.start.scale });
  };

  const tap = (px: number, py: number) => {
    const L = latest.current;
    const hit = L.pois.find((q) => { const [qx, qy] = toPx(L.view, L.w, L.h, q.x, q.y); return Math.hypot(qx - px, qy - py) < 22; });
    if (hit) { onSelect(hit); return; }
    const near = nearestOnCurves({ w: L.w, h: L.h, view: L.view, items: L.items, lines: L.lines }, px, py, 26);
    if (near) {
      onFocusLine(L.lines[near.line].id);
      setTrace({ ...near, color: paint(near.color, t.dark) });
      onSelect(null);
    } else {
      onFocusLine(null);
      onSelect(null);
      setTrace(null);
    }
  };

  const onUp = (ids: number[], cancel: boolean) => {
    for (const id of ids) ptrs.current.delete(id);
    if (ptrs.current.size && !cancel) {
      if (pending.current) latest.current.view = pending.current;
      rebase("pan", -1);
      return;
    }
    ptrs.current.clear();
    const g = gest.current;
    gest.current = null;
    if (!g) return;
    if (g.moved) {
      if (g.mode === "pan") commit(pending.current ?? latest.current.view);
      return;
    }
    if (!cancel) tap(g.x, g.y);
  };

  // Настройки жеста — один объект на всё время жизни графика (иначе он уходит в натив при каждой перерисовке),
  // обработчики берутся из ref свежими.
  const handlers = useRef({ onDown, onMove, onUp });
  useEffect(() => { handlers.current = { onDown, onMove, onUp }; });
  const config = useMemo<PanGestureConfig>(() => ({
    runOnJS: true,
    minDistance: 0,
    onTouchesDown: (e: GestureTouchEvent) => handlers.current.onDown(e.changedTouches),
    onTouchesMove: (e: GestureTouchEvent) => handlers.current.onMove(e.allTouches),
    onTouchesUp: (e: GestureTouchEvent) => handlers.current.onUp(e.changedTouches.map((c) => c.id), false),
    onTouchesCancel: (e: GestureTouchEvent) => handlers.current.onUp(e.changedTouches.map((c) => c.id), true),
  }), []);
  const pan = usePanGesture(config);

  /** Плавный переход вида (кнопки масштаба и «Сбросить вид»). */
  const animateTo = (target: GraphView) => {
    cancelAnimationFrame(tween.current);
    const from = latest.current.view;
    const t0 = Date.now(), dur = 220;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / dur);
      const e = 1 - (1 - k) ** 3;
      const v = { cx: from.cx + (target.cx - from.cx) * e, cy: from.cy + (target.cy - from.cy) * e, scale: from.scale * (target.scale / from.scale) ** e };
      if (k < 1) { setLive(v); tween.current = requestAnimationFrame(step); }
      else { tween.current = 0; commit(target); }
    };
    tween.current = requestAnimationFrame(step);
  };
  const zoom = (k: number) => { const v = latest.current.view; animateTo({ ...v, scale: clampScale(v.scale * k) }); };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: Math.max(120, Math.floor(width)), h: Math.max(100, Math.floor(height)) });
  };

  const P = (x: number, y: number) => toPx(view, w, h, x, y);
  const mark = selected ?? shownTrace;
  const btn = [styles.zoomBtn, { backgroundColor: t.surface, borderColor: t.line2 }];
  const bg = t.dark ? t.surface : "#ffffff";

  return (
    <View style={[styles.wrap, { backgroundColor: bg, borderColor: t.line }]} onLayout={onLayout} accessibilityLabel="График выражений">
      <GestureDetector gesture={pan}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          {w > 0 && gridGeo ? (
            <Svg width={w} height={h} pointerEvents="none">
              <GridLayer geo={gridGeo} grid={grid} minor={t.dark ? "rgba(255,255,255,0.05)" : "rgba(17,24,52,0.05)"} major={t.dark ? "rgba(255,255,255,0.13)" : "rgba(17,24,52,0.13)"} axis={t.dark ? "rgba(238,241,250,0.75)" : "rgba(17,24,52,0.8)"} label={t.muted} halo={bg} />
              {shapes.map((s) => (s.implicit ? <ImplicitShape key={`i${lines[s.i].id}`} geo={s.implicit} color={s.color} /> : null))}
              {shapes.map((s) => (s.curve ? <CurveShape key={`c${lines[s.i].id}`} d={s.curve} color={s.color} bold={s.i === focusIdx} /> : null))}
              {items.map((it, i) => {
                const line = lines[i];
                if (!line || line.hidden || (it.t !== "points" && it.t !== "table")) return null;
                const color = paint(line.color, t.dark);
                return (
                  <G key={`p${line.id}`}>
                    {it.pts.map((pt, k) => {
                      const [px, py] = P(pt.x, pt.y);
                      if (!Number.isFinite(px) || !Number.isFinite(py) || px < -10 || px > w + 10 || py < -10 || py > h + 10) return null;
                      return (
                        <G key={k}>
                          <Circle cx={px} cy={py} r={5} fill={color} />
                          {it.t === "points" && it.pts.length <= 6 ? (
                            <SvgText x={px + 9} y={py - 9} fill={t.ink} stroke={bg} strokeWidth={3} fontSize={11} fontFamily={FONT.bold}>{`(${fmt(pt.x)}, ${fmt(pt.y)})`}</SvgText>
                          ) : null}
                          {it.t === "points" && it.pts.length <= 6 ? (
                            <SvgText x={px + 9} y={py - 9} fill={t.ink} fontSize={11} fontFamily={FONT.bold}>{`(${fmt(pt.x)}, ${fmt(pt.y)})`}</SvgText>
                          ) : null}
                        </G>
                      );
                    })}
                  </G>
                );
              })}
              {pois.map((p, k) => {
                const [px, py] = P(p.x, p.y);
                if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
                return <Circle key={`poi${k}`} cx={px} cy={py} r={5} fill={bg} stroke={t.muted} strokeWidth={2} />;
              })}
              {mark ? <Mark x={mark.x} y={mark.y} color={"color" in mark ? mark.color : t.ink} P={P} w={w} bg={bg} ink={t.ink} line={t.line2} /> : null}
            </Svg>
          ) : null}
        </View>
      </GestureDetector>
      <View style={[styles.zoom, compact && { top: 6, right: 6, gap: 6 }]} pointerEvents="box-none">
        <Press onPress={() => zoom(1.6)} haptic="select" accessibilityLabel="Приблизить" style={btn}><Glyph name="plus" size={18} color={t.ink} /></Press>
        <Press onPress={() => zoom(1 / 1.6)} haptic="select" accessibilityLabel="Отдалить" style={btn}><Glyph name="minus" size={18} color={t.ink} /></Press>
        <Press onPress={() => animateTo(HOME)} haptic="select" accessibilityLabel="Сбросить вид" style={btn}><Glyph name="home" size={17} color={t.ink} /></Press>
      </View>
    </View>
  );
}

const GridLayer = memo(function GridLayer({ geo, grid, minor, major, axis, label, halo }: { geo: GridGeo; grid: boolean; minor: string; major: string; axis: string; label: string; halo: string }) {
  return (
    <G>
      {grid && geo.minor ? <Path d={geo.minor} stroke={minor} strokeWidth={1} /> : null}
      {grid && geo.major ? <Path d={geo.major} stroke={major} strokeWidth={1} /> : null}
      {geo.axes ? <Path d={geo.axes} stroke={axis} strokeWidth={1.5} /> : null}
      {geo.labels.map((l, i) => (
        <G key={`${l.anchor}${i}`}>
          <SvgText x={l.x} y={l.y} textAnchor={l.anchor} fontSize={10.5} fontFamily={FONT.semi} fill={halo} stroke={halo} strokeWidth={3.5}>{l.text}</SvgText>
          <SvgText x={l.x} y={l.y} textAnchor={l.anchor} fontSize={10.5} fontFamily={FONT.semi} fill={label}>{l.text}</SvgText>
        </G>
      ))}
    </G>
  );
});

const CurveShape = memo(function CurveShape({ d, color, bold }: { d: string; color: string; bold: boolean }) {
  if (!d) return null;
  return <Path d={d} stroke={color} strokeWidth={bold ? 3.2 : 2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />;
});

const ImplicitShape = memo(function ImplicitShape({ geo, color }: { geo: ImplicitGeo; color: string }) {
  return (
    <G>
      {geo.fill ? <Path d={geo.fill} fill={color} fillOpacity={0.18} /> : null}
      {geo.stroke ? <Path d={geo.stroke} stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeDasharray={geo.dashed ? [8, 6] : undefined} fill="none" /> : null}
    </G>
  );
});

/** Выбранная точка с подписью координат в плашке. */
function Mark({ x, y, color, P, w, bg, ink, line }: { x: number; y: number; color: string; P: (x: number, y: number) => readonly [number, number]; w: number; bg: string; ink: string; line: string }) {
  const [px, py] = P(x, y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  const text = `(${fmt(x)}, ${fmt(y)})`;
  const tw = text.length * 7 + 14;
  const by = Math.max(py - 34, 4);
  // Плашка справа от точки; если там кнопки масштаба (правый верхний угол) или край — слева.
  let bx = px + 10;
  if (bx + tw > w - 4 || (bx + tw > w - 54 && by < 150)) bx = px - 10 - tw;
  bx = Math.max(4, Math.min(bx, w - tw - 4));
  return (
    <G>
      <Circle cx={px} cy={py} r={9} fill={color} opacity={0.22} />
      <Circle cx={px} cy={py} r={5.5} fill={color} />
      <Rect x={bx} y={by} width={tw} height={24} rx={7} fill={bg} stroke={line} strokeWidth={1} />
      <SvgText x={bx + 7} y={by + 16.5} fill={ink} fontSize={12} fontFamily={FONT.bold}>{text}</SvgText>
    </G>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  zoom: { position: "absolute", right: 8, top: 8, gap: 8 },
  zoomBtn: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center", shadowColor: "#0a1238", shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
});
