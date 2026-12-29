import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { PortfolioBlock, PortfolioState } from "@/lib/clientStore";
import { BUILTIN_SECTIONS, newBlock, type PortfolioSnapshot } from "@/lib/portfolio";
import { PF_MAX, blockSummary, hiddenReason, moveBy } from "@/lib/portfolioKit";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { BLOCK_GLYPH, Glyph, SECTION_GLYPH } from "./glyphs";
import { Block, Toggle } from "./kit";
import { updatePortfolio } from "./store";

// Разделы и порядок: удерживай строку и перетаскивай (или стрелки), встроенные разделы включаются переключателем,
// свои блоки (текст, ссылки, навыки) правятся в листе снизу — как «Разделы и порядок» на сайте.

const ROW = 64;
const GAP = 8;
const STEP = ROW + GAP;
const SPRING = { damping: 20, stiffness: 240, mass: 0.7 };

type Pos = Record<string, number>;
const toPos = (order: string[]): Pos => Object.fromEntries(order.map((id, i) => [id, i]));

/** Перенос с места from на место to: остальные сдвигаются на одну позицию. */
function shiftPos(p: Pos, from: number, to: number): Pos {
  "worklet";
  const out: Pos = {};
  for (const k of Object.keys(p)) {
    const v = p[k];
    if (v === from) out[k] = to;
    else if (from < to && v > from && v <= to) out[k] = v - 1;
    else if (from > to && v >= to && v < from) out[k] = v + 1;
    else out[k] = v;
  }
  return out;
}

function orderOf(p: Pos): string[] {
  "worklet";
  return Object.keys(p).sort((a, b) => p[a] - p[b]);
}

const tick = () => { Haptics.selectionAsync().catch(() => {}); };
const lift = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); };

/** Строка, которую можно перетащить за левую часть (после короткого удержания). */
function SortRow({ id, index, positions, count, onStart, onDrop, handle, children }: {
  id: string; index: number; positions: SharedValue<Pos>; count: SharedValue<number>;
  onStart: () => void; onDrop: (order: string[]) => void; handle: ReactNode; children: ReactNode;
}) {
  const { t } = useTheme();
  const y = useSharedValue(index * STEP);
  const start = useSharedValue(0);
  const active = useSharedValue(false);
  const lifted = useSharedValue(0);
  // Жест держит свои обработчики — зовём последние версии через ссылку.
  const cbs = useRef({ onStart, onDrop });
  useEffect(() => { cbs.current = { onStart, onDrop }; });
  const started = useCallback(() => cbs.current.onStart(), []);
  const dropped = useCallback((o: string[]) => cbs.current.onDrop(o), []);

  // Место строки поменялось (перетащили соседа, стрелки) — едет пружиной; перетаскиваемая — за пальцем.
  useAnimatedReaction(
    () => positions.get()[id],
    (p, prev) => {
      if (p == null || active.get()) return;
      if (prev == null) y.set(p * STEP);
      else if (p !== prev) y.set(withSpring(p * STEP, SPRING));
    },
  );

  const pan = usePanGesture({
    activateAfterLongPress: 200,
    onActivate: () => {
      "worklet";
      const p = positions.get()[id] ?? 0;
      start.set(p * STEP);
      y.set(p * STEP);
      active.set(true);
      lifted.set(withTiming(1, { duration: 140 }));
      scheduleOnRN(lift);
      scheduleOnRN(started);
    },
    onUpdate: (e) => {
      "worklet";
      if (!active.get()) return;
      const max = (count.get() - 1) * STEP;
      const ny = Math.min(Math.max(start.get() + e.translationY, -14), max + 14);
      y.set(ny);
      const to = Math.min(Math.max(Math.round(ny / STEP), 0), count.get() - 1);
      const cur = positions.get();
      const from = cur[id];
      if (from !== undefined && to !== from) {
        positions.set(shiftPos(cur, from, to));
        scheduleOnRN(tick);
      }
    },
    onFinalize: () => {
      "worklet";
      if (!active.get()) return;
      active.set(false);
      lifted.set(withTiming(0, { duration: 180 }));
      y.set(withSpring((positions.get()[id] ?? 0) * STEP, SPRING));
      scheduleOnRN(dropped, orderOf(positions.get()));
    },
  });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.get() }, { scale: 1 + lifted.get() * 0.025 }],
    zIndex: lifted.get() > 0 ? 20 : 1,
    elevation: lifted.get() * 12,
    shadowOpacity: lifted.get() * 0.28,
  }));

  return (
    <Animated.View style={[styles.row, { backgroundColor: t.dark ? t.surface2 : "#ffffff", borderColor: t.line2, shadowColor: "#0a1238" }, style]}>
      <GestureDetector gesture={pan}>
        <View style={styles.dragZone} accessibilityHint={tr("Удерживай и перетаскивай, чтобы поменять порядок")}>
          <Glyph name="grip" size={18} color={t.faint} width={2.6} />
          {handle}
        </View>
      </GestureDetector>
      {children}
    </Animated.View>
  );
}

/** Две стрелки столбиком: выше / ниже. */
function UpDown({ label, first, last, onMove }: { label: string; first: boolean; last: boolean; onMove: (dir: -1 | 1) => void }) {
  const { t } = useTheme();
  return (
    <View style={styles.updown}>
      <Press onPress={() => onMove(-1)} disabled={first} haptic="select" scale={0.85} hitSlop={{ left: 6, right: 4, top: 4 }} accessibilityRole="button" accessibilityLabel={trf("# выше", label)} style={[styles.arrow, { opacity: first ? 0.25 : 1 }]}>
        <Glyph name="up" size={16} color={t.muted} width={2.4} />
      </Press>
      <Press onPress={() => onMove(1)} disabled={last} haptic="select" scale={0.85} hitSlop={{ left: 6, right: 4, bottom: 4 }} accessibilityRole="button" accessibilityLabel={trf("# ниже", label)} style={[styles.arrow, { opacity: last ? 0.25 : 1 }]}>
        <Glyph name="down" size={16} color={t.muted} width={2.4} />
      </Press>
    </View>
  );
}

export function SectionsBlock({ pf, snap, onDragging, onEditBlock, delay }: { pf: PortfolioState; snap: PortfolioSnapshot; onDragging: (on: boolean) => void; onEditBlock: (id: string) => void; delay?: number }) {
  const { t } = useTheme();
  const order = pf.order ?? [];
  const blocks = pf.blocks ?? [];
  const positions = useSharedValue<Pos>(toPos(order));
  const count = useSharedValue(order.length);
  const key = order.join("|");
  useEffect(() => {
    positions.set(toPos(key ? key.split("|") : []));
    count.set(key ? key.split("|").length : 0);
  }, [key, positions, count]);

  const onDrop = (next: string[]) => {
    onDragging(false);
    if (next.join("|") !== key) updatePortfolio({ order: next });
  };
  const move = (id: string, dir: -1 | 1) => {
    const next = moveBy(order, id, dir);
    if (next) updatePortfolio({ order: next });
  };
  const add = (type: PortfolioBlock["type"]) => {
    const b = newBlock(type);
    updatePortfolio((p) => ({ blocks: [...(p.blocks ?? []), b], order: [...(p.order ?? []), b.id] }));
    onEditBlock(b.id);
  };

  return (
    <Block glyph="layers" title="Разделы и порядок" delay={delay}>
      <Txt v="tiny" color="faint">Удерживай раздел и перетаскивай — или двигай стрелками. Пустые разделы на странице не показываются.</Txt>
      <View style={{ height: Math.max(0, order.length * STEP - GAP) }}>
        {order.map((id, idx) => {
          const block = blocks.find((b) => b.id === id);
          const builtin = BUILTIN_SECTIONS.find((s) => s.id === id);
          const label = builtin?.label ?? block?.title ?? id;
          const reason = block ? null : hiddenReason(id, pf, snap);
          const sum = block ? blockSummary(block) : null;
          const visible = block ? !sum?.empty : !reason;
          return (
            <SortRow
              key={id}
              id={id}
              index={idx}
              positions={positions}
              count={count}
              onStart={() => onDragging(true)}
              onDrop={onDrop}
              handle={
                <>
                  <View style={[styles.ico, { backgroundColor: visible ? t.infoBg : t.fill }]}>
                    <Glyph name={block ? BLOCK_GLYPH[block.type] : SECTION_GLYPH[id] ?? "text"} size={16} color={visible ? t.accent : t.faint} width={2.2} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="title" numberOfLines={1} noTranslate={Boolean(block)} style={{ color: visible ? t.ink : t.muted }}>{label}</Txt>
                    <View style={styles.subRow}>
                      <Glyph name={visible ? "eye" : "eyeOff"} size={12} color={visible ? t.good : t.faint} width={2.2} />
                      <Txt v="tiny" numberOfLines={1} style={{ flex: 1, color: visible ? t.good : t.faint }}>
                        {block ? `свой блок · ${sum?.text ?? ""}` : reason ?? "на странице"}
                      </Txt>
                    </View>
                  </View>
                </>
              }
            >
              <UpDown label={label} first={idx === 0} last={idx === order.length - 1} onMove={(dir) => move(id, dir)} />
              {block ? (
                <Press onPress={() => onEditBlock(id)} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel={trf("Изменить блок «#»", label)} style={[styles.edit, { borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface2 }]}>
                  <Glyph name="pen" size={16} color={t.accent} width={2.2} />
                </Press>
              ) : (
                <Toggle on={pf.sections[id] !== false} onChange={(v) => updatePortfolio((p) => ({ sections: { ...p.sections, [id]: v } }))} label={trf("Показывать: #", label)} />
              )}
            </SortRow>
          );
        })}
      </View>

      {blocks.length < PF_MAX.blocks && (
        <View style={{ gap: 8 }}>
          <Txt v="small" color="muted">Добавить блок</Txt>
          <View style={styles.adds}>
            {([["text", "Текст"], ["links", "Ссылки"], ["skills", "Навыки"]] as const).map(([type, title]) => (
              <Press key={type} onPress={() => add(type)} haptic="medium" scale={0.95} accessibilityRole="button" accessibilityLabel={`Добавить блок: ${title}`} style={[styles.addBtn, { borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface2 }]}>
                <Glyph name={BLOCK_GLYPH[type]} size={17} color={t.accent} width={2.2} />
                <Txt v="small">{title}</Txt>
                <Glyph name="plus" size={14} color={t.faint} width={2.4} />
              </Press>
            ))}
          </View>
        </View>
      )}
    </Block>
  );
}

const styles = StyleSheet.create({
  row: { position: "absolute", left: 0, right: 0, top: 0, height: ROW, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", paddingRight: 10, gap: 6, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  dragZone: { flex: 1, minWidth: 0, height: "100%", flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 8 },
  ico: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  subRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 },
  updown: { width: 30, height: ROW - 6, justifyContent: "center" },
  arrow: { height: 28, width: 30, alignItems: "center", justifyContent: "center" },
  edit: { width: 46, height: 36, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  adds: { flexDirection: "row", gap: 8 },
  addBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 46, borderRadius: 14, borderWidth: 1 },
});
