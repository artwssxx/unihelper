import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { fmtNum } from "@/lib/format";
import type { InterviewItem, InterviewResult } from "@/lib/interview";
import { KIND_LABEL } from "@/lib/interviewBank";
import { INTERVIEW_SHORT, interviewSeries, interviewStats, type InterviewAttempt } from "@/lib/interviewHistory";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { shortDate } from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { Burst, Tiles } from "~/features/mocks/result";

// Результат симулятора интервью — как у сайта (components/interview/InterviewResultView.tsx): итог 1–5 и уровень,
// 5 критериев с признаками (засчитанный — с дословной цитатой из ответа), что получилось и что улучшить, разбор
// каждого ответа с планом «как построить ответ» (не готовый текст), метрики кода. Баллы считает код, не ИИ.

const signed = (d: number) => (d > 0 ? `+${fmtNum(d)}` : d < 0 ? `−${fmtNum(-d)}` : "0");

/** Полоска балла 1–5: наливается при появлении. */
function ScoreBar({ label, score, note, delay = 200 }: { label: string; score: number | null; note?: string; delay?: number }) {
  const { t } = useTheme();
  const share = score == null ? 0 : score / 5;
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(delay, withTiming(share, { duration: 800, easing: Easing.out(Easing.cubic) })); }, [share, delay, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  const tone = share >= 0.7 ? t.good : share >= 0.5 ? t.blue : t.acc;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
        <Txt v="title" style={{ flex: 1 }}>{label}</Txt>
        <Txt v="small" color="muted">{score == null ? "—" : `${fmtNum(score)} из 5`}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.fill }]}><Animated.View style={[styles.trackFill, { backgroundColor: tone }, a]} /></View>
      {note ? <Txt v="tiny" color="faint">{note}</Txt> : null}
    </View>
  );
}

export function InterviewResultView({ r, items, answers, compare, kindLabel, fresh, limited }: {
  r: InterviewResult; items: InterviewItem[]; answers: Record<string, string>;
  compare: { prev: number | null; best: number | null; record: boolean } | null; kindLabel: string; fresh: boolean; limited: boolean;
}) {
  const { t } = useTheme();
  const m = r.metrics;
  const fromAi = r.tipsFrom === "ai";
  const [open, setOpen] = useState<string | null>(items[0]?.id ?? null);
  return (
    <View style={{ gap: 16 }}>
      <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 4 }}>
        <Txt v="eyebrow">Результат интервью</Txt>
        <Txt v="h1">{kindLabel}</Txt>
      </Animated.View>
      {limited ? (
        <View style={[styles.note, { backgroundColor: t.warnBg }]}>
          <Glyph name="flag" size={18} color={t.warn} />
          <Txt v="small" style={{ flex: 1, color: t.ink }}>Оценки ИИ на сегодня закончились (5 в день) — разбор по правилам. Завтра снова будет разбор ИИ.</Txt>
        </View>
      ) : null}

      <Card enamel="navy">
        <View style={{ gap: 14 }}>
          <Txt v="tiny" style={styles.heroLabel}>Итог интервью</Txt>
          <Txt style={styles.hero}>{`${fmtNum(r.overall)} из 5`}</Txt>
          <Txt v="small" style={styles.heroNote}>{`${r.level}. Тренировочная оценка, не шанс поступления: баллы посчитал код по признакам, подтверждённым цитатами из твоих ответов.`}</Txt>
          <Tiles items={[{ label: "Вопросов", value: String(m.answers) }, { label: "Слов в ответах", value: String(m.words) }, { label: "Оценка", value: r.source === "ai" ? "ИИ" : "по правилам" }]} />
          {compare && compare.prev != null ? (
            <View style={styles.prev}>
              <Glyph name="trend" size={16} color="rgba(255,255,255,0.7)" />
              <Txt v="small" style={{ flex: 1, color: "rgba(255,255,255,0.82)" }}>
                {compare.record
                  ? `Новый личный рекорд: прежний лучший — ${fmtNum(compare.best)} из 5.`
                  : `Прошлая попытка — ${fmtNum(compare.prev)} из 5, лучший результат — ${fmtNum(compare.best ?? compare.prev)} из 5.`}
              </Txt>
            </View>
          ) : null}
        </View>
        {fresh ? <Burst /> : null}
      </Card>

      {r.criteria.map((c, i) => (
        <Animated.View key={c.key} entering={FadeInDown.delay(120 + i * 60).duration(420)}>
          <Card style={{ gap: 12 }}>
            <ScoreBar label={c.name} score={c.score} delay={300 + i * 90} />
            {c.score == null ? (
              <Txt v="small" color="muted">Не оценивается: интервью было не на английском.</Txt>
            ) : (
              <View style={{ gap: 8 }}>
                {c.checks.map((k) => (
                  <View key={k.key} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                    <View style={[styles.mark, k.met ? { backgroundColor: t.goodBg } : { borderWidth: 1, borderColor: t.line2 }]}>
                      {k.met ? <Glyph name="check" size={13} color={t.good} width={2.8} /> : null}
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Txt v="small" style={{ color: k.met ? t.ink : t.muted }} accessibilityLabel={`${k.label}${k.met ? ": есть" : ": пока нет"}`}>{k.label}</Txt>
                      {k.quote ? <Txt v="small" noTranslate style={[styles.quote, { backgroundColor: t.fill, color: t.ink }]}>{`«${k.quote}»`}</Txt> : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </Animated.View>
      ))}

      {r.strengths.length ? (
        <Card style={{ gap: 8 }}>
          <View style={styles.row}><Glyph name="checkCircle" size={18} color={t.good} /><Txt v="h3">Что получилось</Txt></View>
          {r.strengths.map((s) => <Txt key={s} v="small" noTranslate={fromAi}>{`• ${s}`}</Txt>)}
        </Card>
      ) : null}
      {r.improve.length ? (
        <Card style={{ gap: 8 }}>
          <View style={styles.row}><Glyph name="spark" size={18} color={t.accent} /><Txt v="h3">Что улучшить</Txt></View>
          {r.improve.map((s) => <Txt key={s} v="small" noTranslate={fromAi}>{`• ${s}`}</Txt>)}
        </Card>
      ) : null}

      <Card style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Txt v="h3">Разбор ответов</Txt>
          <Txt v="small" color="muted">План — это шаги, как построить ответ сильнее. Готовых ответов для заучивания нет: говори своими словами о своём опыте.</Txt>
        </View>
        {items.map((q, i) => {
          const f = r.answers.find((a) => a.qid === q.id);
          const on = open === q.id;
          return (
            <Animated.View key={q.id} layout={LinearTransition.duration(220)} style={[styles.answer, { borderColor: on ? t.line2 : t.line, backgroundColor: on ? t.fill : "transparent" }]}>
              <Press onPress={() => setOpen(on ? null : q.id)} haptic="select" scale={0.99} accessibilityState={{ expanded: on }} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt v="eyebrow" color="faint">{q.followUp ? "Уточняющий вопрос" : `Вопрос ${items.slice(0, i + 1).filter((x) => !x.followUp).length}`}</Txt>
                  <Txt v="title" noTranslate numberOfLines={on ? undefined : 2}>{q.text}</Txt>
                </View>
                <View style={{ transform: [{ rotate: on ? "180deg" : "0deg" }], marginTop: 2 }}><Glyph name="down" size={18} color={t.faint} /></View>
              </Press>
              {on ? (
                <Animated.View entering={FadeIn.duration(220)} style={{ gap: 10, marginTop: 10 }}>
                  <Txt v="small" noTranslate={Boolean(answers[q.id]?.trim())} style={[styles.quote, { backgroundColor: t.surface2, color: t.ink }]}>{answers[q.id]?.trim() || "Нет ответа"}</Txt>
                  {f ? <Txt v="small" noTranslate={f.noteAi}>{f.note}</Txt> : null}
                  {f && f.outline.length ? (
                    <View style={{ gap: 4 }}>
                      <Txt v="title" style={{ fontSize: 15 }}>Как построить ответ</Txt>
                      {f.outline.map((s, k) => <Txt key={s} v="small" noTranslate={f.outlineAi}>{`${k + 1}. ${s}`}</Txt>)}
                    </View>
                  ) : null}
                </Animated.View>
              ) : null}
            </Animated.View>
          );
        })}
      </Card>

      <Card style={{ gap: 10 }}>
        <Txt v="h3">Что посчитал код</Txt>
        <View style={styles.metrics}>
          <Metric label="Слов в среднем" value={String(m.avgWords)} hint="Хороший ответ — 60–200" />
          <Metric label="Короткие ответы" value={String(m.shortAnswers)} hint="Меньше 25 слов" />
          <Metric label="С примером" value={`${m.withExample} из ${m.answers}`} hint="Случай, цифры, даты" />
          <Metric label="Слова-паразиты" value={`${fmtNum(m.fillersPer100)} на 100 слов`} hint="um, ну, haligi…" />
        </View>
      </Card>

      {r.notes.length ? (
        <View style={{ gap: 6 }}>
          {r.notes.map((n) => (
            <View key={n} style={{ flexDirection: "row", gap: 8 }}>
              <Glyph name="flag" size={15} color={t.faint} />
              <Txt v="small" color="muted" style={{ flex: 1 }}>{n}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.metric, { backgroundColor: t.fill }]}>
      <Txt v="tiny" color="muted">{label}</Txt>
      <Txt v="title" style={{ fontVariant: ["tabular-nums"] }}>{value}</Txt>
      <Txt v="tiny" color="faint">{hint}</Txt>
    </View>
  );
}

/** Динамика интервью — как у сайта (components/interview/InterviewProgress.tsx). Пока попыток нет — ничего. */
export function InterviewProgress({ list }: { list: InterviewAttempt[] }) {
  const { t } = useTheme();
  if (!list.length) return null;
  const st = interviewStats(list);
  const pts = interviewSeries(list, 12);
  return (
    <Card style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Txt v="h3" style={{ flex: 1 }}>Динамика интервью</Txt>
        <View style={[styles.pill, { backgroundColor: t.fill }]}><Txt v="tiny" color="muted">тренировочная оценка</Txt></View>
      </View>
      <View style={{ gap: 4 }}>
        <Txt v="num">{`${fmtNum(st.last!.overall)} из 5`}</Txt>
        <Txt v="tiny" color="faint">{`Последняя попытка — ${shortDate(st.last!.finishedAt)} · ${KIND_LABEL[st.last!.kind]}`}</Txt>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Tile label="Лучший" value={st.best ? fmtNum(st.best.overall) : "—"} />
        <Tile label="К прошлой" value={st.delta == null ? "—" : signed(st.delta)} />
        <Tile label="Попыток" value={String(st.count)} />
      </View>
      {pts.length > 1 ? <Chart pts={pts} /> : null}
      <View style={{ gap: 12 }}>
        {st.criteria.map((c, i) => (
          <ScoreBar
            key={c.key}
            label={c.name}
            score={c.last}
            delay={200 + i * 90}
            note={c.last == null ? (c.key === "language" ? "Не оценивалось: интервью было не на английском." : "Нет оценки.") : [c.best != null ? `лучший ${fmtNum(c.best)}` : null, c.delta != null ? `к прошлой ${signed(c.delta)}` : null].filter(Boolean).join(" · ")}
          />
        ))}
      </View>
      <View>
        <Txt v="title" style={{ marginBottom: 4 }}>Попытки</Txt>
        {[...list].reverse().slice(0, 8).map((a, i) => (
          <View key={a.id} style={[styles.att, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="small" numberOfLines={1}>{`${shortDate(a.finishedAt)} · ${KIND_LABEL[a.kind]}`}</Txt>
              <Txt v="tiny" color="faint">{a.criteria.filter((c) => c.score != null).map((c) => `${INTERVIEW_SHORT[c.key]} ${fmtNum(c.score)}`).join(" · ")}</Txt>
            </View>
            <View style={{ alignItems: "flex-end", gap: 2 }}>
              <Txt v="title" style={{ fontVariant: ["tabular-nums"] }}>{`${fmtNum(a.overall)} из 5`}</Txt>
              <Txt v="tiny" color="faint">{`${a.typed ? "текстом" : "голосом"} · ${a.source === "ai" ? "ИИ" : "по правилам"}`}</Txt>
            </View>
          </View>
        ))}
      </View>
      <Txt v="tiny" color="faint">В истории — только баллы, без записей и текста ответов. Интервью — тренировка: в силу профиля и подбор вузов оно не идёт.</Txt>
    </Card>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: t.fill }]}>
      <Txt v="tiny" color="muted">{label}</Txt>
      <Txt v="title" style={{ fontVariant: ["tabular-nums"] }}>{value}</Txt>
    </View>
  );
}

/** Линия итога по попыткам (равный шаг), шкала 1–5. */
function Chart({ pts }: { pts: { id: string; at: string; v: number }[] }) {
  const { t } = useTheme();
  const [w, setW] = useState(0);
  const H = 150, L = 24, R = 10, T = 10, B = 8;
  const x = (i: number) => L + (i / (pts.length - 1)) * (w - L - R);
  const y = (v: number) => T + ((5 - v) / 4) * (H - T - B);
  return (
    <View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={pts.map((p) => `${shortDate(p.at)} ${fmtNum(p.v)}`).join(", ")}>
        {w > 0 ? (
          <Svg width={w} height={H}>
            {[1, 2, 3, 4, 5].map((v) => <Line key={v} x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={t.line} strokeWidth={1} />)}
            {[1, 2, 3, 4, 5].map((v) => <SvgText key={`l${v}`} x={L - 8} y={y(v) + 4} fontSize={11} textAnchor="end" fill={t.faint} fontFamily={FONT.semi}>{String(v)}</SvgText>)}
            <Polyline points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(" ")} fill="none" stroke={t.blue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            {pts.map((p, i) => <Circle key={p.id} cx={x(i)} cy={y(p.v)} r={i === pts.length - 1 ? 6 : 4} fill={i === pts.length - 1 ? t.acc : t.blue} stroke={t.surface} strokeWidth={2} />)}
          </Svg>
        ) : <View style={{ height: H }} />}
      </View>
      <View style={[styles.axis]}>
        <Txt v="tiny" color="faint">{shortDate(pts[0].at)}</Txt>
        <Txt v="tiny" color="faint">{shortDate(pts[pts.length - 1].at)}</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
  heroLabel: { color: "rgba(255,255,255,0.7)", textTransform: "uppercase", letterSpacing: 1 },
  hero: { color: "#ffffff", fontFamily: FONT.heavy, fontSize: 44, lineHeight: 50, letterSpacing: -1.2 },
  heroNote: { color: "rgba(255,255,255,0.78)" },
  prev: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)", paddingTop: 12 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  trackFill: { height: 8, borderRadius: 4 },
  mark: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 1 },
  quote: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, fontStyle: "italic", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  answer: { borderWidth: 1, borderRadius: 18, padding: 14 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: { width: "48.5%", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tile: { flex: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9, gap: 2 },
  att: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  axis: { flexDirection: "row", justifyContent: "space-between", marginTop: 4, paddingLeft: 24 },
});
