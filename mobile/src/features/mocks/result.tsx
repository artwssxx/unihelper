import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import { fmtOf } from "@/lib/format";
import { DOMAIN_LABEL } from "@/lib/mocks/labels";
import { PERCENTILE_NOTE, PERCENTILE_SOURCE, satScoreContext } from "@/lib/mocks/satContext";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";
import { fmtTime } from "./catalog";
import { Glyph } from "./glyphs";
import { LETTERS } from "./runner";
import type { DomainStat, ReviewItem } from "./types";

const APath = Animated.createAnimatedComponent(Path);

/** Число «набирается» от start до цели (для балла и диапазона). */
export function useCountUp(target: number, opts: { from?: number; duration?: number; delay?: number; step?: number } = {}) {
  const { from = 0, duration = 1300, delay = 250, step = 1 } = opts;
  const [v, setV] = useState(from);
  useEffect(() => {
    let raf = 0;
    const t0 = Date.now() + delay;
    const tick = () => {
      const p = Math.max(0, Math.min(1, (Date.now() - t0) / duration));
      const e = 1 - Math.pow(1 - p, 3);
      setV(Math.round((from + (target - from) * e) / step) * step);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, from, duration, delay, step]);
  return v;
}

/**
 * Дуга-шкала результата: SAT — диапазон на шкале 200–800, IELTS и части — значение на шкале.
 * Дуга заполняется, потом проявляется полоса диапазона и точка.
 */
export function Gauge({ min, max, low, high, children }: { min: number; max: number; low: number; high: number; children?: ReactNode }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const W = Math.min(320, width - 80), r = W / 2 - 14, cx = W / 2, cy = W / 2, H = W / 2 + 26;
  const L = Math.PI * r;
  const f = (x: number) => Math.max(0, Math.min(1, (x - min) / (max - min)));
  const lo = f(low), hi = f(high);
  const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const p = useSharedValue(0);
  const seg = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(200, withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) }));
    seg.value = withDelay(1350, withTiming(1, { duration: 500 }));
  }, [p, seg, hi]);
  const fill = useAnimatedProps(() => ({ strokeDashoffset: L * (1 - hi * p.value) }));
  const range = useAnimatedProps(() => ({ opacity: seg.value }));
  const ang = Math.PI * (1 - (lo + hi) / 2);
  const dot = { x: cx + r * Math.cos(ang), y: cy - r * Math.sin(ang) };
  const dotStyle = useAnimatedStyle(() => ({ opacity: seg.value, transform: [{ scale: 0.4 + 0.6 * seg.value }] }));
  const segLen = Math.max(L * (hi - lo), 2);
  return (
    <View style={{ width: W, height: H, alignSelf: "center" }}>
      <Svg width={W} height={H}>
        <Defs>
          <SvgGradient id="gg" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={NIGHT.accent} />
            <Stop offset="0.6" stopColor={t.acc} />
            <Stop offset="1" stopColor={NIGHT.gold} />
          </SvgGradient>
        </Defs>
        <Path d={d} stroke="rgba(255,255,255,0.12)" strokeWidth={14} strokeLinecap="round" fill="none" />
        <APath d={d} stroke="url(#gg)" strokeWidth={14} strokeLinecap="round" fill="none" strokeDasharray={`${L} ${L}`} animatedProps={fill} />
        <APath d={d} stroke="#ffffff" strokeWidth={5} strokeLinecap="round" fill="none" strokeDasharray={`${segLen} ${L * 2}`} strokeDashoffset={-L * lo} animatedProps={range} />
      </Svg>
      <Animated.View style={[styles.dot, { left: dot.x - 9, top: dot.y - 9, borderColor: t.acc }, dotStyle]} />
      <Txt v="tiny" style={[styles.end, { left: cx - r - 20 }]}>{String(min)}</Txt>
      <Txt v="tiny" style={[styles.end, { right: cx - r - 20 }]}>{String(max)}</Txt>
      <View style={[styles.center, { top: cy - r * 0.62 }]}>{children}</View>
    </View>
  );
}

/** Повторяемые «случайные» числа 0…1 от зерна (Park–Miller). */
function prng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const SPARK_COLORS = [NIGHT.gold, NIGHT.acc, "#ffffff", NIGHT.accent];

/** Праздничный «салют» из звёздочек — только сразу после мока. */
export function Burst({ count = 16 }: { count?: number }) {
  const parts = useMemo(() => {
    const rnd = prng(7);
    return Array.from({ length: count }, (_, i) => ({ a: Math.PI * (1.1 + rnd() * 0.8) + (i % 2 ? 0 : Math.PI * rnd() * 0.2), d: 80 + rnd() * 90, size: 10 + rnd() * 10, c: SPARK_COLORS[i % SPARK_COLORS.length], delay: 250 + rnd() * 350 }));
  }, [count]);
  return (
    <View style={styles.burst} pointerEvents="none">
      {parts.map((p, i) => <Spark key={i} {...p} />)}
    </View>
  );
}

function Spark({ a, d, size, c, delay }: { a: number; d: number; size: number; c: string; delay: number }) {
  const v = useSharedValue(0);
  const o = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
    o.value = withDelay(delay, withSequence(withTiming(1, { duration: 180 }), withDelay(520, withTiming(0, { duration: 600 }))));
  }, [v, o, delay]);
  const st = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: Math.cos(a) * d * v.value }, { translateY: Math.sin(a) * d * v.value }, { scale: 0.3 + 0.7 * v.value }, { rotate: `${v.value * 90}deg` }],
  }));
  return (
    <Animated.View style={[{ position: "absolute", left: -size / 2, top: -size / 2 }, st]}>
      <Glyph name="spark" size={size} color={c} fill={c} width={1} />
    </Animated.View>
  );
}

/** Плитки под баллом: верно, время на вопрос, ветка модуля 2 или режим. */
export function Tiles({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {items.map((it, i) => (
        <Animated.View key={it.label} entering={FadeInDown.delay(900 + i * 90).duration(420)} style={styles.tile}>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>{it.label}</Txt>
          <Txt v="title" color="white" numberOfLines={1} adjustsFontSizeToFit>{it.value}</Txt>
        </Animated.View>
      ))}
    </View>
  );
}

const shareTone = (share: number, t: ReturnType<typeof useTheme>["t"]) => (share >= 0.7 ? t.good : share >= 0.45 ? t.blue : t.acc);

/** Точность по темам: полоски наливаются по очереди. Цвет — тот же порог, что у сайта (lib/format toneFor). */
export function DomainBars({ domains, title = "Точность по темам" }: { domains: DomainStat[]; title?: string }) {
  return (
    <Card style={{ gap: 14 }}>
      <Txt v="h3">{title}</Txt>
      {domains.map((d, i) => <Bar key={d.domain} d={d} delay={200 + i * 110} />)}
    </Card>
  );
}

function Bar({ d, delay }: { d: DomainStat; delay: number }) {
  const { t } = useTheme();
  const share = d.total ? d.correct / d.total : 0;
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(delay, withTiming(share, { duration: 800, easing: Easing.out(Easing.cubic) })); }, [share, delay, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
        <Txt v="small" style={{ flex: 1 }} numberOfLines={1}>{DOMAIN_LABEL[d.domain] ?? d.domain}</Txt>
        <Txt v="small" color="muted">{fmtOf(d.correct, d.total)}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.fill }]}>
        <Animated.View style={[styles.trackFill, { backgroundColor: shareTone(share, t) }, a]} />
      </View>
    </View>
  );
}

export function Tips({ tips }: { tips: string[] }) {
  const { t } = useTheme();
  if (!tips.length) return null;
  return (
    <Card style={{ gap: 12 }}>
      <Txt v="h3">Что делать дальше</Txt>
      {tips.map((tip, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          <View style={[styles.num, { backgroundColor: t.infoBg }]}><Txt v="small" color="accent">{i + 1}</Txt></View>
          <Txt style={{ flex: 1 }}>{tip}</Txt>
        </View>
      ))}
    </Card>
  );
}

/** Контекст балла SAT (как у сайта): процентиль по официальной таблице College Board и порог готовности. */
export function SatContextCard({ low, high, section }: { low: number; high: number; section: "math" | "rw" }) {
  const { t } = useTheme();
  const c = satScoreContext(low, high, section);
  const b = c.benchmark;
  const fg = b.status === "above" ? t.good : b.status === "below" ? t.warn : t.accent;
  const bg = b.status === "above" ? t.goodBg : b.status === "below" ? t.warnBg : t.infoBg;
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Txt v="eyebrow">Процентиль</Txt>
        <Txt style={{ fontFamily: FONT.heavy, fontSize: 30, lineHeight: 36, color: t.ink }}>{c.label}</Txt>
        <Txt v="small" color="muted">{PERCENTILE_NOTE}</Txt>
        <Txt v="small">{c.detail}</Txt>
        <Txt v="tiny" color="faint">{`${PERCENTILE_SOURCE}: ${c.table}.`}</Txt>
      </View>
      <View style={[styles.bench, { borderTopColor: t.line }]}>
        <Glyph name="target" size={22} color={fg} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Txt v="title">{`Порог готовности: ${b.benchmark}`}</Txt>
            <View style={[styles.benchPill, { backgroundColor: bg }]}>
              <Txt v="tiny" style={{ color: fg }}>{b.status === "above" ? "выше порога" : b.status === "below" ? "ниже порога" : "около порога"}</Txt>
            </View>
          </View>
          <Txt v="small" color="muted">{b.text}</Txt>
        </View>
      </View>
    </Card>
  );
}

/** Тема вопроса для подписи: SAT — домен, IELTS Reading и Listening — тип вопроса (как у сайта). */
const topicOf = (it: Pick<ReviewItem, "domain" | "skill">) => (/^(Passage|Part) \d/.test(it.domain) ? it.skill : DOMAIN_LABEL[it.domain] ?? it.domain);

/** Разбор ответов: сначала ошибки, по нажатию — текст, варианты, правильный ответ и объяснение. */
export function ReviewList({ items, nums }: { items: ReviewItem[]; nums?: Record<string, number> }) {
  const [filter, setFilter] = useState<"wrong" | "all">(() => (items.some((i) => !i.correct) ? "wrong" : "all"));
  const [open, setOpen] = useState<string | null>(null);
  const wrong = items.filter((i) => !i.correct).length;
  const shown = filter === "wrong" ? items.filter((i) => !i.correct) : items;
  return (
    <Card style={{ gap: 14 }}>
      <Txt v="h3">Разбор ответов</Txt>
      <Segmented<"wrong" | "all"> items={[{ key: "wrong", label: `Ошибки · ${wrong}` }, { key: "all", label: `Все · ${items.length}` }]} value={filter} onChange={setFilter} />
      {shown.length === 0 ? <Txt color="muted">Ошибок нет — отличная работа.</Txt> : null}
      <View style={{ gap: 10 }}>
        {shown.map((it) => (
          <ReviewRow key={it.id} it={it} n={nums?.[it.id] ?? items.indexOf(it) + 1} open={open === it.id} onToggle={() => setOpen(open === it.id ? null : it.id)} />
        ))}
      </View>
    </Card>
  );
}

function ReviewRow({ it, n, open, onToggle }: { it: ReviewItem; n: number; open: boolean; onToggle: () => void }) {
  const { t } = useTheme();
  const [first, ...rest] = it.stem.split("\n");
  const more = rest.join("\n").trim();
  return (
    <Animated.View layout={LinearTransition.duration(220)} style={[styles.row, { borderColor: open ? t.line2 : t.line, backgroundColor: open ? t.fill : "transparent" }]}>
      <Press onPress={onToggle} haptic="select" scale={0.99} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }} accessibilityState={{ expanded: open }}>
        <View style={[styles.mark, { backgroundColor: it.correct ? t.goodBg : t.badBg }]}>
          <Glyph name={it.correct ? "check" : "close"} size={14} color={it.correct ? t.good : t.bad} width={2.8} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title" numberOfLines={open ? undefined : 2} style={{ fontSize: 15 }}>{`${n}. ${first}`}</Txt>
          <Txt v="tiny" color="faint">{it.timeSec ? `${topicOf(it)} · ${fmtTime(it.timeSec)}` : topicOf(it)}</Txt>
        </View>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }], marginTop: 2 }}><Glyph name="down" size={18} color={t.faint} /></View>
      </Press>
      {open ? (
        <Animated.View entering={FadeIn.duration(220)} style={{ gap: 10, marginTop: 12 }}>
          {it.passage ? <Txt v="small" color="muted">{it.passage}</Txt> : null}
          {more ? <Txt v="title" style={{ fontSize: 15 }}>{more}</Txt> : null}
          {it.choices ? (
            <View style={{ gap: 6 }}>
              {it.choices.map((c, i) => {
                const L = LETTERS[i];
                const right = L === it.answer, given = L === it.given;
                return (
                  <View key={i} style={[styles.choice, { backgroundColor: right ? t.goodBg : given ? t.badBg : "transparent", borderColor: right ? t.good : given ? t.bad : t.line }]}>
                    <Txt v="small" style={{ color: right ? t.good : given ? t.bad : t.muted, width: 18 }}>{L}</Txt>
                    <Txt v="small" style={{ flex: 1, color: t.ink, textDecorationLine: given && !right ? "line-through" : "none" }}>{c}</Txt>
                    {right ? <Glyph name="check" size={16} color={t.good} width={2.6} /> : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <Txt v="small">
              Твой ответ: <Txt v="small" noTranslate style={{ color: it.correct ? t.good : t.bad }}>{it.given || "—"}</Txt> · Правильный: <Txt v="small" style={{ color: t.good }}>{it.answer}</Txt>
            </Txt>
          )}
          {it.note ? (
            <View style={[styles.expl, { backgroundColor: t.warnBg }]}>
              <Glyph name="flag" size={17} color={t.warn} />
              <Txt v="small" style={{ flex: 1, color: t.ink }}>{it.note}</Txt>
            </View>
          ) : null}
          <View style={[styles.expl, { backgroundColor: t.infoBg }]}>
            <Glyph name="bulb" size={17} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{it.explanation}</Txt>
          </View>
          {it.strategy ? (
            <Txt v="small" style={{ color: t.muted }}>
              <Txt v="small" style={{ color: t.ink, fontFamily: FONT.bold }}>Как решать такие задания. </Txt>
              {it.strategy}
            </Txt>
          ) : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dot: { position: "absolute", width: 18, height: 18, borderRadius: 9, backgroundColor: "#ffffff", borderWidth: 4 },
  end: { position: "absolute", bottom: 0, color: "rgba(255,255,255,0.55)", width: 40, textAlign: "center" },
  center: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  burst: { position: "absolute", left: "50%", top: 120, width: 0, height: 0 },
  tile: { flex: 1, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)", paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  trackFill: { height: 8, borderRadius: 4 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  row: { borderWidth: 1, borderRadius: 18, padding: 14 },
  mark: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", marginTop: 1 },
  choice: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  expl: { flexDirection: "row", gap: 10, borderRadius: 14, padding: 12 },
  bench: { flexDirection: "row", gap: 12, alignItems: "flex-start", borderTopWidth: 1, paddingTop: 14 },
  benchPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
});
