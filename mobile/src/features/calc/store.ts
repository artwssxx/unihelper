import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import type { View } from "@/lib/calc/draw";
import type { Line } from "@/lib/calc/model";

// Состояние калькулятора — одно на всё приложение (как sessionStorage у сайта, components/calc/useCalcState.ts):
// полноэкранный калькулятор, лист в моке и в уроке видят одни и те же строки. Отмена/повтор, набор подряд
// склеивается в один шаг. Копия на телефоне — чтобы строки пережили закрытие приложения системой.

export const COLORS = ["#2F62E8", "#E8652B", "#1F9D55", "#8B5CF6", "#D6336C", "#0EA5E9"];
/** Ночью те же цвета ярче — на тёмно-синем фоне. */
const NIGHT_COLORS: Record<string, string> = {
  "#2F62E8": "#7B98FF", "#E8652B": "#FF915C", "#1F9D55": "#4FD08A", "#8B5CF6": "#B197FC", "#D6336C": "#F7709F", "#0EA5E9": "#4CC6FA",
};
export const paint = (color: string, dark: boolean) => (dark ? NIGHT_COLORS[color] ?? color : color);

export const HOME: View = { cx: 0, cy: 0, scale: 40 };
const KEY = "uh-calc";

export type CalcState = { lines: Line[]; view: View; deg: boolean; grid: boolean };

let seq = 0;
export const uid = () => `l${Date.now().toString(36)}${(seq++).toString(36)}`;
export const nextColor = (lines: Line[]) => COLORS[lines.length % COLORS.length];
export const nextColorAfter = (color: string) => COLORS[(COLORS.indexOf(color) + 1) % COLORS.length];

const fresh = (): CalcState => ({ lines: [{ id: uid(), kind: "expr", text: "", color: COLORS[0] }], view: HOME, deg: false, grid: true });

let st: CalcState = fresh();
let past: Line[][] = [];
let future: Line[][] = [];
let lastPush = 0;
let touched = false;
const subs = new Set<() => void>();

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function set(next: CalcState) {
  st = next;
  touched = true;
  subs.forEach((f) => f());
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify(st)).catch(() => {}); }, 400);
}

const validView = (v: unknown): v is View => {
  const o = v as View | null;
  return !!o && [o.cx, o.cy, o.scale].every((n) => typeof n === "number" && Number.isFinite(n)) && o.scale > 0;
};

// Восстановление: только если ученик ещё ничего не менял в этом запуске.
AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (!raw || touched) return;
    const s = JSON.parse(raw) as Partial<CalcState> | null;
    if (!s || !Array.isArray(s.lines) || !s.lines.length || !validView(s.view)) return;
    const lines = s.lines
      .filter((l) => l && typeof l.id === "string" && typeof l.color === "string" && (l.kind === "expr" ? typeof l.text === "string" : l.kind === "table" && Array.isArray(l.xs) && Array.isArray(l.ys)))
      .slice(0, 60);
    if (!lines.length) return;
    st = { lines, view: s.view, deg: !!s.deg, grid: s.grid !== false };
    subs.forEach((f) => f());
  })
  .catch(() => {});

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const snap = () => st;

/** Текущее состояние калькулятора; компонент перерисуется при изменении. */
export const useCalc = () => useSyncExternalStore(subscribe, snap, snap);

export const calc = {
  get: snap,
  /** Изменение строк с записью в историю (правки чаще раза в 600 мс склеиваются). */
  setLines(fn: (l: Line[]) => Line[], opts: { history?: boolean } = {}) {
    const next = fn(st.lines);
    if (next === st.lines) return;
    const now = Date.now();
    if (opts.history !== false && now - lastPush > 600) {
      past = [...past.slice(-49), st.lines];
      future = [];
    }
    lastPush = now;
    set({ ...st, lines: next });
  },
  setView(v: View) {
    if (validView(v)) set({ ...st, view: v });
  },
  setOpt(p: Partial<Pick<CalcState, "deg" | "grid">>) {
    set({ ...st, ...p });
  },
  undo() {
    const prev = past.pop();
    if (!prev) return;
    future.push(st.lines);
    lastPush = 0;
    set({ ...st, lines: prev });
  },
  redo() {
    const nxt = future.pop();
    if (!nxt) return;
    past.push(st.lines);
    lastPush = 0;
    set({ ...st, lines: nxt });
  },
  clear() {
    past = [...past.slice(-49), st.lines];
    future = [];
    lastPush = 0;
    set({ ...fresh(), deg: st.deg, grid: st.grid });
  },
  canUndo: () => past.length > 0,
  canRedo: () => future.length > 0,
};
