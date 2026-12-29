import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { fmtNum, fmtOf } from "@/lib/format";
import type { SpeakingQuestion } from "@/lib/mocks/bank/ieltsSpeaking";
import { SOUND_LABEL, soundSummary } from "@/lib/pronunciation";
import type { PronDetail, SpeakingResult } from "@/lib/speaking";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import { Burst, Gauge, Tiles, useCountUp } from "~/features/mocks/result";
import { SGlyph } from "./glyphs";

// Результат IELTS Speaking — как у сайта (components/speaking/SpeakingResultView.tsx): band диапазоном
// («примерная оценка»), 4 критерия с цитатами, произношение подробно, что посчитал код, советы и пометки.
// Итоговый band и потолки считает код (lib/speaking.ts, правило округления IELTS), ИИ только оценивает критерии.

const dec = (x: number) => fmtNum(x, 2);

export function SpeakingResultView({ r, topic, compare, limited, fresh, steps, transcripts }: {
  r: SpeakingResult; topic: string; compare: { prev: number | null; best: number | null; record: boolean } | null; limited: boolean; fresh: boolean;
  steps: SpeakingQuestion[]; transcripts: Record<string, string>;
}) {
  const { t } = useTheme();
  const m = r.metrics;
  const v = useCountUp(r.overall, { step: 0.5 });
  return (
    <>
      <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 4 }}>
        <Txt v="eyebrow">Результат IELTS Speaking</Txt>
        <Txt v="h1" noTranslate>{topic}</Txt>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(560)}>
        <Card enamel="navy">
          <View style={{ gap: 16 }}>
            <Gauge min={0} max={9} low={r.low} high={r.high}>
              <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>Примерный band</Txt>
              <Txt style={styles.score} accessibilityLabel={`примерно ${fmtNum(r.overall)}`}><Txt style={styles.approx}>≈ </Txt>{fmtNum(v)}</Txt>
              <Animated.View entering={ZoomIn.delay(1500).springify().damping(13)} style={styles.badge}>
                <Txt v="tiny" color="white">примерная оценка</Txt>
              </Animated.View>
            </Gauge>
            <Tiles items={[
              { label: "Диапазон", value: `${fmtNum(r.low)}–${fmtNum(r.high)}` },
              { label: "Слов в ответах", value: String(m.words) },
              { label: "Оценка", value: r.source === "ai" ? "ИИ" : "по правилам" },
            ]} />
            {compare && compare.prev != null ? (
              <View style={styles.prev}>
                <Glyph name="trend" size={16} color="rgba(255,255,255,0.7)" />
                <Txt v="small" style={{ flex: 1, color: "rgba(255,255,255,0.85)" }}>
                  {compare.record ? `Новый личный рекорд: прежний лучший ≈ ${fmtNum(compare.best!)}.` : `Прошлая попытка ≈ ${fmtNum(compare.prev)}, лучший результат ≈ ${fmtNum(compare.best ?? compare.prev)}.`}
                </Txt>
              </View>
            ) : null}
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.55)", textAlign: "center" }}>
              {r.source === "ai" ? "Критерии оценил ИИ-экзаменатор, итог посчитан по правилу IELTS. Не официальный балл." : "Оценка по правилам — по темпу, словарю и сложности фраз; без ИИ она грубее. Не официальный балл."}
            </Txt>
          </View>
          {fresh ? <Burst /> : null}
        </Card>
      </Animated.View>

      {limited ? (
        <View style={[styles.note, { backgroundColor: t.warnBg }]}>
          <Glyph name="history" size={18} color={t.warn} />
          <Txt v="small" style={{ flex: 1, color: t.ink }}>Лимит оценок ИИ на сегодня исчерпан — показана оценка по правилам. Завтра ИИ снова оценит критерии с цитатами.</Txt>
        </View>
      ) : null}

      <Animated.View entering={FadeInDown.delay(160).duration(500)}>
        <Card style={{ gap: 14 }}>
          <Txt v="h3">4 критерия IELTS</Txt>
          {r.criteria.map((c, i) => (
            <View key={c.key} style={[styles.crit, i > 0 && { borderTopWidth: 1, borderTopColor: t.line, paddingTop: 12 }]}>
              <BandBar label={c.name} band={c.band} delay={300 + i * 120} />
              {c.comment ? <Txt v="small" color="muted" noTranslate>{c.comment}</Txt> : null}
              {c.quotes.map((q) => (
                <View key={q} style={[styles.quote, { backgroundColor: t.fill, borderLeftColor: t.accent }]}>
                  <Txt v="small" noTranslate style={{ fontStyle: "italic" }}>{`«${q}»`}</Txt>
                </View>
              ))}
            </View>
          ))}
        </Card>
      </Animated.View>

      {r.pronunciation ? <Animated.View entering={FadeInDown.delay(220).duration(500)}><Pronunciation p={r.pronunciation} /></Animated.View> : null}

      <Animated.View entering={FadeInDown.delay(260).duration(500)}>
        <Card style={{ gap: 12 }}>
          <Txt v="h3">Что посчитал код</Txt>
          <View style={styles.grid}>
            <Metric label="Темп" value={m.wpm === null ? "—" : `${m.wpm} сл/мин`} hint="Естественная речь — 110–160" />
            <Metric label="Слова-паразиты" value={`${dec(m.fillersPer100)} на 100 слов`} hint="um, uh, you know…" />
            <Metric label="Разнообразие слов" value={`${Math.round(m.variety * 100)} из 100`} hint="Разных слов в отрезке из 50" />
            <Metric label="Сложные предложения" value={`${dec(m.complexPer100)} на 100 слов`} hint="because, although, which…" />
            <Metric label="Всего слов" value={String(m.words)} />
            <Metric label="Part 2" value={`${m.part2Words} слов${m.part2Sec ? `, ${m.part2Sec} с` : ""}`} hint="Цель — 1,5–2 минуты" />
            <Metric label="Связки" value={`${dec(m.linkersPer100)} на 100 слов`} hint="for example, however…" />
            <Metric label="Короткие ответы" value={String(m.shortAnswers)} hint="Part 1 < 12 слов, Part 3 < 25" />
          </View>
        </Card>
      </Animated.View>

      {r.strengths.length ? (
        <Card style={{ gap: 10 }}>
          <View style={styles.row}><Glyph name="checkCircle" size={18} color={t.good} /><Txt v="h3">Что получилось</Txt></View>
          {r.strengths.map((s) => <Bullet key={s} text={s} color={t.good} />)}
        </Card>
      ) : null}
      {r.tips.length ? (
        <Card style={{ gap: 10 }}>
          <View style={styles.row}><SGlyph name="spark" size={18} color={t.accent} /><Txt v="h3">Что делать дальше</Txt></View>
          {r.tips.map((s) => <Bullet key={s} text={s} color={t.accent} />)}
        </Card>
      ) : null}

      {r.notes.length ? (
        <View style={{ gap: 8, paddingHorizontal: 4 }}>
          {r.notes.map((n) => (
            <View key={n} style={styles.row}>
              <SGlyph name="warn" size={15} color={t.faint} />
              <Txt v="small" color="muted" style={{ flex: 1 }}>{n}</Txt>
            </View>
          ))}
        </View>
      ) : null}

      <Fold title="Расшифровка ответов">
        {steps.map((x) => (
          <View key={x.id} style={{ gap: 2 }}>
            <Txt v="small" noTranslate style={{ fontFamily: FONT.bold }}>{x.text}</Txt>
            <Txt v="small" color="muted" noTranslate>{transcripts[x.id] || "—"}</Txt>
          </View>
        ))}
        <Txt v="tiny" color="faint">Расшифровка видна только сейчас — в историю идут только баллы.</Txt>
      </Fold>
    </>
  );
}

/** Полоска band из 9: наливается; без оценки — «—». */
export function BandBar({ label, band, delay = 200, note }: { label: string; band: number | null; delay?: number; note?: string }) {
  const { t } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(delay, withTiming(band == null ? 0 : Math.max(0, Math.min(1, band / 9)), { duration: 800, easing: Easing.out(Easing.cubic) })); }, [w, band, delay]);
  const bar = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  const color = band == null ? t.line2 : band >= 7 ? t.good : band >= 5.5 ? t.blue : t.acc;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.barHead}>
        <Txt v="small" noTranslate style={{ flex: 1 }}>{label}</Txt>
        <Txt style={{ fontFamily: FONT.heavy, fontSize: 17, color: band == null ? t.faint : color }}>{band == null ? "—" : fmtNum(band)}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.line }]}><Animated.View style={[styles.fill, { backgroundColor: color }, bar]} /></View>
      {note ? <Txt v="tiny" color="faint">{note}</Txt> : null}
    </View>
  );
}

const FEATURES: [keyof NonNullable<NonNullable<PronDetail["audio"]>["features"]>, string][] = [
  ["sounds", "Отдельные звуки"], ["stress", "Ударение"], ["intonation", "Интонация и ритм"], ["connected", "Слитность речи"],
];

/** Произношение подробно: что услышал ИИ в записи Part 2 и какие слова при чтении вслух распознались неверно. */
function Pronunciation({ p }: { p: PronDetail }) {
  const { t } = useTheme();
  const groups = p.read ? soundSummary(p.read.mismatches) : [];
  const f = p.audio?.features;
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.row}><SGlyph name="mic" size={18} color={t.accent} /><Txt v="h3">Произношение подробно</Txt></View>
      {f ? FEATURES.map(([k, label], i) => <BandBar key={k} label={label} band={f[k]} delay={300 + i * 100} />) : null}
      {p.audio?.issues.length ? (
        <View style={{ gap: 8 }}>
          <Txt v="title">Что было трудно понять в записи</Txt>
          {p.audio.issues.map((x) => (
            <View key={x.word} style={[styles.issue, { backgroundColor: t.fill }]}>
              <Txt v="small" noTranslate><Txt v="small" noTranslate style={{ fontFamily: FONT.heavy }}>{x.word}</Txt>{` — ${x.note}`}</Txt>
            </View>
          ))}
        </View>
      ) : null}
      {p.read ? (
        <View style={{ gap: 10 }}>
          <ReadShare correct={p.read.correct} total={p.read.total} />
          {groups.length ? groups.map((g) => (
            <View key={g.sound} style={{ gap: 2 }}>
              <Txt v="small" style={{ fontFamily: FONT.bold }}>{SOUND_LABEL[g.sound]}</Txt>
              <Txt v="small" color="muted" noTranslate>
                {p.read!.mismatches.filter((x) => x.sound === g.sound).slice(0, 5).map((x) => (x.heard ? `${x.expected} → ${x.heard}` : x.note ? x.expected : `${x.expected} (—)`) + (x.note ? ` (${x.note})` : "")).join(", ")}
              </Txt>
            </View>
          )) : <Txt v="small" style={{ color: t.good }}>Все слова распознаны верно.</Txt>}
          <Txt v="tiny" color="faint">Ошибки нашли распознавание речи и ИИ, который слушал чтение с текстом перед глазами. «—» — слово пропущено.</Txt>
        </View>
      ) : null}
      {p.audio?.tips.length ? p.audio.tips.map((tip) => <Bullet key={tip} text={tip} color={t.accent} />) : null}
    </Card>
  );
}

function ReadShare({ correct, total }: { correct: number; total: number }) {
  const { t } = useTheme();
  const share = correct / Math.max(1, total);
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(300, withTiming(share, { duration: 800 })); }, [w, share]);
  const bar = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.barHead}>
        <Txt v="small" style={{ flex: 1 }}>Чтение вслух</Txt>
        <Txt v="small" style={{ fontFamily: FONT.heavy }}>{`понято ${fmtOf(correct, total)} слов`}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.line }]}><Animated.View style={[styles.fill, { backgroundColor: share >= 0.9 ? t.good : share >= 0.75 ? t.blue : t.acc }, bar]} /></View>
    </View>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.metric, { backgroundColor: t.fill }]}>
      <Txt v="tiny" color="muted">{label}</Txt>
      <Txt v="title" style={{ fontVariant: ["tabular-nums"] }}>{value}</Txt>
      {hint ? <Txt v="tiny" color="faint" noTranslate={/^[a-z]/.test(hint)}>{hint}</Txt> : null}
    </View>
  );
}

function Bullet({ text, color }: { text: string; color: string }) {
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Txt v="small" noTranslate style={{ flex: 1 }}>{text}</Txt>
    </View>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.fold, { backgroundColor: t.surface, borderColor: t.line }]}>
      <Press onPress={() => setOpen(!open)} haptic="select" scale={0.99} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.foldHead}>
        <Txt v="title" style={{ flex: 1 }}>{title}</Txt>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Glyph name="down" size={18} color={t.faint} /></View>
      </Press>
      {open ? <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12, paddingBottom: 12 }}>{children}</Animated.View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  score: { color: "#ffffff", fontFamily: FONT.heavy, letterSpacing: -1.2, marginTop: 2, fontSize: 52, lineHeight: 58 },
  approx: { color: "rgba(255,255,255,0.6)", fontFamily: FONT.heavy, fontSize: 26 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 4, backgroundColor: "rgba(255,255,255,0.14)" },
  prev: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)", paddingTop: 12 },
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
  crit: { gap: 8 },
  quote: { borderRadius: 10, borderLeftWidth: 3, paddingHorizontal: 10, paddingVertical: 7 },
  barHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: { width: "48.5%", flexGrow: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  dot: { width: 7, height: 7, borderRadius: 4, alignSelf: "flex-start", marginTop: 7 },
  issue: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  fold: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 16 },
  foldHead: { flexDirection: "row", alignItems: "center", minHeight: 52 },
});
