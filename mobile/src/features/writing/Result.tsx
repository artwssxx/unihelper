import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { fmtNum } from "@/lib/format";
import { isPartial, scopeLabel } from "@/lib/mocks/scope";
import { writingBand, writingChecks, type WritingCheck } from "@/lib/writingRules";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { shortDate } from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { Burst, Gauge, Tiles, useCountUp } from "~/features/mocks/result";
import { AiOffer } from "./Offer";
import { BarChart } from "./Chart";
import type { StoredWriting, TaskEval, TaskKey } from "./types";

// Результат Writing — как у сайта (app/(app)/mocks/result/[id]): band диапазоном с подписью «примерная оценка»,
// 4 критерия с цитатами и советами; без ИИ — подсчёт слов, разбор по правилам и предложение открыть оценку.

const range = (e: TaskEval) => (e.overallLow === e.overallHigh ? fmtNum(e.overallLow) : `${fmtNum(e.overallLow)}–${fmtNum(e.overallHigh)}`);
const TASK_NAME: Record<TaskKey, string> = { task1: "Task 1", task2: "Task 2" };

export function WritingResultView({ s, fresh, busy, onRecheck }: { s: StoredWriting; fresh: boolean; busy: boolean; onRecheck: () => void }) {
  const { t } = useTheme();
  const r = s.result;
  const keys = (["task1", "task2"] as const).filter((k) => s.scope.kind !== "task" || (s.scope.n === 1 ? k === "task1" : k === "task2"));
  const evals = keys.filter((k) => r[k]);
  const part = isPartial(s.scope);
  return (
    <>
      <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 4 }}>
        <Txt v="eyebrow">{part ? `Результат · ${scopeLabel(s.scope)}` : "Результат Writing"}</Txt>
        <Txt v="h1">IELTS Writing</Txt>
        <Txt v="small" color="faint">{shortDate(s.finishedAt)}</Txt>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(560)}>
        <Card enamel="navy">
          {evals.length ? <BandHero s={s} keys={keys} /> : <WordsHero s={s} keys={keys} />}
          {fresh && evals.length ? <Burst /> : null}
        </Card>
      </Animated.View>

      {!r.ai ? (
        r.pro ? (
          busy ? <Checking /> : (
            <AiOffer
              title="Это тренировка без оценки ИИ"
              text="Ниже — подсчёт слов и разбор по правилам. Band по 4 критериям с цитатами — в Pro или за UniCoins: тексты сохранены, проверим эту же работу."
              action="Оценить ИИ"
              onUnlocked={onRecheck}
            />
          )
        ) : (
          <Animated.View entering={FadeInDown.delay(120).duration(420)} style={[styles.note, { backgroundColor: t.warnBg }]}>
            <Glyph name="history" size={18} color={t.warn} />
            <View style={{ flex: 1, gap: 8 }}>
              <Txt v="small" style={{ color: t.ink }}>
                {r.limit ? "Лимит ИИ-проверок Writing на сегодня исчерпан. Тексты сохранены — проверь эту работу завтра." : "ИИ-оценка сейчас недоступна. Тексты сохранены — можно проверить эту работу позже."}
              </Txt>
              <Press onPress={onRecheck} disabled={busy} haptic="medium" style={[styles.recheck, { borderColor: t.line2, backgroundColor: t.surface }]}>
                {busy ? <ActivityIndicator color={t.accent} /> : <Glyph name="retry" size={16} color={t.accent} />}
                <Txt v="small">{busy ? "Проверяем…" : "Проверить ещё раз"}</Txt>
              </Press>
            </View>
          </Animated.View>
        )
      ) : null}

      {keys.map((k, i) => (
        <Animated.View key={k} entering={FadeInDown.delay(160 + i * 80).duration(500)}>
          <TaskCard s={s} k={k} />
        </Animated.View>
      ))}
    </>
  );
}

/** Главный балл: два задания — итог (Task 2 весит вдвое больше Task 1), одно — диапазон задания. */
function BandHero({ s, keys }: { s: StoredWriting; keys: TaskKey[] }) {
  const r = s.result;
  const evals = keys.map((k) => r[k]).filter((e): e is TaskEval => Boolean(e));
  const both = keys.length === 2 && evals.length === 2 ? writingBand([r.task1, r.task2]) : null;
  const low = both ?? evals[0].overallLow;
  const high = both ?? evals[0].overallHigh;
  const lowN = useCountUp(low, { step: 0.5 });
  const highN = useCountUp(high, { step: 0.5 });
  const value = lowN === highN ? fmtNum(lowN) : `${fmtNum(lowN)}–${fmtNum(highN)}`;
  return (
    <View style={{ gap: 16 }}>
      <Gauge min={0} max={9} low={low} high={high}>
        <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>{both != null ? "Примерный band за два задания" : "Примерный band задания"}</Txt>
        <Txt style={[styles.score, { fontSize: both != null ? 52 : 42, lineHeight: both != null ? 58 : 48 }]} accessibilityLabel={`примерно ${value}`}>
          <Txt style={styles.approx}>≈ </Txt>{value}
        </Txt>
        <Animated.View entering={ZoomIn.delay(1500).springify().damping(13)} style={styles.badge}>
          <Txt v="tiny" color="white">примерная оценка</Txt>
        </Animated.View>
      </Gauge>
      <Tiles items={[...keys.map((k) => ({ label: TASK_NAME[k], value: r[k] ? range(r[k]!) : "—" })), { label: "Режим", value: "лёгкий" }]} />
      <Txt v="tiny" style={{ color: "rgba(255,255,255,0.55)", textAlign: "center" }}>
        {both != null ? "Оценка по 4 официальным критериям, Task 2 весит вдвое больше Task 1. Не официальный балл." : "Оценка по 4 официальным критериям. Не официальный балл."}
      </Txt>
    </View>
  );
}

/** Без оценки ИИ: слова в каждом задании и минимум. */
function WordsHero({ s, keys }: { s: StoredWriting; keys: TaskKey[] }) {
  const r = s.result;
  const total = keys.reduce((n, k) => n + (r.counts[k] ?? 0), 0);
  const n = useCountUp(total, { step: 1, duration: 900 });
  return (
    <View style={{ gap: 16, alignItems: "center" }}>
      <View style={[styles.wordsBadge]}><Glyph name="pen" size={26} color="#ffffff" /></View>
      <View style={{ alignItems: "center" }}>
        <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>Тренировка · написано слов</Txt>
        <Txt style={[styles.score, { fontSize: 50, lineHeight: 56 }]}>{String(n)}</Txt>
      </View>
      <Tiles items={keys.map((k) => ({ label: TASK_NAME[k], value: `${r.counts[k]} из ${r.minWords[k]}` }))} />
    </View>
  );
}

function Checking() {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(200)} style={[styles.note, { backgroundColor: t.infoBg, alignItems: "center" }]}>
      <ActivityIndicator color={t.accent} />
      <Txt v="small" style={{ flex: 1, color: t.ink }}>ИИ оценивает работу… до минуты</Txt>
    </Animated.View>
  );
}

/** Одно задание: балл, слова, критерии с цитатами, советы, разбор по правилам, задание и свой текст. */
function TaskCard({ s, k }: { s: StoredWriting; k: TaskKey }) {
  const { t } = useTheme();
  const ev = s.result[k];
  const text = s.texts[k] ?? "";
  const n = s.result.counts[k] ?? 0;
  const min = s.result.minWords[k] ?? (k === "task1" ? 150 : 250);
  const checks = writingChecks(k === "task1" ? 1 : 2, text, min, s.tasks[k]?.prompt ?? "");
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.taskHead}>
        <Txt v="h3" noTranslate style={{ flex: 1 }}>{TASK_NAME[k]}</Txt>
        {ev ? <Pill text={`band ≈ ${range(ev)}`} tone="accent" /> : null}
        <Pill text={`${n} слов, минимум ${min}`} tone={n >= min ? "good" : "warn"} />
      </View>
      {!text.trim() ? (
        <Txt color="muted">Задание не выполнено.</Txt>
      ) : ev ? (
        <>
          {ev.rules?.length ? (
            <View style={[styles.rulesBox, { backgroundColor: t.warnBg }]}>
              <Txt v="small" style={{ color: t.ink, fontFamily: FONT.bold }}>Официальные правила IELTS, которые учёл код</Txt>
              {ev.rules.map((x, i) => (
                <View key={i} style={styles.check}>
                  <Glyph name="flag" size={14} color={t.warn} />
                  <Txt v="small" style={{ flex: 1, color: t.ink }}>{x}</Txt>
                </View>
              ))}
            </View>
          ) : null}
          {ev.criteria.map((c, i) => <Criterion key={c.name} name={c.name} band={c.band} comment={c.comment} quotes={c.quotes} delay={200 + i * 120} />)}
          {ev.tips.length ? (
            <View style={{ gap: 8 }}>
              <Txt v="eyebrow">Что сделать дальше</Txt>
              {ev.tips.map((tip, i) => (
                <View key={i} style={styles.tip}>
                  <View style={[styles.tipNum, { backgroundColor: t.infoBg }]}><Txt v="tiny" color="accent">{String(i + 1)}</Txt></View>
                  <Txt v="small" noTranslate style={{ flex: 1 }}>{tip}</Txt>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      {checks.length ? <Rules checks={checks} /> : null}
      <Fold title="Задание">
        <Txt v="small" noTranslate style={{ lineHeight: 21 }}>{s.tasks[k].prompt}</Txt>
        {s.tasks[k].chart ? <BarChart chart={s.tasks[k].chart!} /> : null}
      </Fold>
      {text.trim() ? (
        <Fold title="Твой текст">
          <Txt v="small" noTranslate selectable style={{ lineHeight: 22 }}>{text}</Txt>
        </Fold>
      ) : null}
    </Card>
  );
}

/** Критерий: полоска band из 9 наливается, комментарий и дословные цитаты из текста. */
function Criterion({ name, band, comment, quotes, delay }: { name: string; band: number; comment: string; quotes: string[]; delay: number }) {
  const { t } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(delay, withTiming(Math.max(0, Math.min(1, band / 9)), { duration: 800, easing: Easing.out(Easing.cubic) })); }, [w, band, delay]);
  const bar = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  const color = band >= 7 ? t.good : band >= 5.5 ? t.blue : t.acc;
  return (
    <View style={[styles.crit, { borderColor: t.line }]}>
      <View style={styles.critHead}>
        <Txt v="small" noTranslate style={{ flex: 1 }}>{name}</Txt>
        <Txt style={{ fontFamily: FONT.heavy, fontSize: 17, color }}>{fmtNum(band)}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.line }]}><Animated.View style={[styles.fill, { backgroundColor: color }, bar]} /></View>
      {comment ? <Txt v="small" color="muted" noTranslate>{comment}</Txt> : null}
      {quotes.map((q, i) => (
        <View key={i} style={[styles.quote, { backgroundColor: t.fill, borderLeftColor: color }]}>
          <Txt v="small" noTranslate style={{ fontStyle: "italic" }}>{`«${q}»`}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Разбор по правилам: форма текста (не band). */
function Rules({ checks }: { checks: WritingCheck[] }) {
  const { t } = useTheme();
  return (
    <View style={[styles.rules, { backgroundColor: t.fill }]}>
      <View style={{ gap: 2 }}>
        <Txt v="eyebrow">Разбор по правилам</Txt>
        <Txt v="tiny" color="faint">Проверка формы текста кодом — не оценка band.</Txt>
      </View>
      {checks.map((c) => (
        <View key={c.key} style={styles.check}>
          <View style={[styles.checkDot, { backgroundColor: c.ok ? t.goodBg : t.warnBg }]}>
            <Glyph name={c.ok ? "check" : "flag"} size={13} color={c.ok ? t.good : t.warn} width={2.6} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt v="small">{c.title}</Txt>
            <Txt v="tiny" color="muted" noTranslate={c.key === "linkers" && c.ok}>{c.detail}</Txt>
          </View>
        </View>
      ))}
    </View>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.fold, { backgroundColor: t.fill }]}>
      <Press onPress={() => setOpen(!open)} haptic="select" scale={0.99} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.foldHead}>
        <Txt v="title" style={{ flex: 1 }}>{title}</Txt>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Glyph name="down" size={18} color={t.faint} /></View>
      </Press>
      {open ? <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10, paddingTop: 2 }}>{children}</Animated.View> : null}
    </View>
  );
}

function Pill({ text, tone }: { text: string; tone: "accent" | "good" | "warn" }) {
  const { t } = useTheme();
  const bg = tone === "accent" ? t.infoBg : tone === "good" ? t.goodBg : t.warnBg;
  const fg = tone === "accent" ? t.accent : tone === "good" ? t.good : t.warn;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  score: { color: "#ffffff", fontFamily: FONT.heavy, letterSpacing: -1.2, marginTop: 2 },
  approx: { color: "rgba(255,255,255,0.6)", fontFamily: FONT.heavy, fontSize: 26 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 4, backgroundColor: "rgba(255,255,255,0.14)" },
  wordsBadge: { width: 56, height: 56, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center", marginTop: 4 },
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 18, padding: 14 },
  recheck: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1 },
  taskHead: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  crit: { gap: 8, borderTopWidth: 1, paddingTop: 12 },
  critHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  quote: { borderRadius: 10, borderLeftWidth: 3, paddingHorizontal: 10, paddingVertical: 7 },
  tip: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  tipNum: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", marginTop: 1 },
  rules: { borderRadius: 18, padding: 14, gap: 12 },
  rulesBox: { borderRadius: 16, padding: 12, gap: 8 },
  check: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  checkDot: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 1 },
  fold: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4 },
  foldHead: { flexDirection: "row", alignItems: "center", minHeight: 44 },
});
