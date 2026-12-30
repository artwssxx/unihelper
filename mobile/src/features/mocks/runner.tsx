import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  Easing, FadeIn, FadeInDown, FadeInLeft, FadeInRight, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { hardRemaining } from "@/lib/mocks/hardApp";
import { timerTone } from "@/lib/mocks/runnerUi";
import { fmtTime } from "./catalog";
import { Glyph } from "./glyphs";
import type { Active, Check, PublicQuestion } from "./types";

// Экран мока: спокойный, без лишнего — таймер, полоска прогресса, вопрос крупно, варианты — большие карточки.

export const LETTERS = "ABCDEFGH";

const answered = (a: Active) => a.att.questions.filter((q) => (a.answers[q.id] ?? "") !== "").length;

/** Шапка: закрыть, название и модуль, таймер; под ней — полоска «сколько отвечено». */
export function TopBar(props: { a: Active; title: string; sub?: string; running: boolean; paused: boolean; onClose: () => void; onTimer: () => void; onTick: (rem: number) => void; onExpire: () => void; onCalc?: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { a } = props;
  const total = a.att.questions.length;
  const share = total ? answered(a) / total : 0;
  const w = useSharedValue(share);
  useEffect(() => { w.value = withTiming(share, { duration: 420, easing: Easing.out(Easing.cubic) }); }, [share, w]);
  const bar = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ paddingTop: ins.top + 6, backgroundColor: t.bg }}>
      <View style={styles.top}>
        <Press onPress={props.onClose} haptic="select" accessibilityLabel="Выйти из мока" style={[styles.round, { backgroundColor: t.fill }]}>
          <Glyph name="close" size={19} color={t.muted} />
        </Press>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Txt v="title" numberOfLines={1}>{props.title}</Txt>
          {props.sub ? <Txt v="tiny" color="faint" numberOfLines={1}>{props.sub}</Txt> : null}
        </View>
        {props.onCalc ? <Press onPress={props.onCalc} haptic="select" accessibilityLabel="Калькулятор" style={[styles.round, { backgroundColor: t.fill }]}><Glyph name="calc" size={19} color={t.ink} /></Press> : null}
        {a.mode === "hard" ? (
          <HardTimer key={`${a.att.attemptId}-${a.att.module}`} a={a} onTick={props.onTick} onExpire={props.onExpire} />
        ) : (
          <TimerChip key={`${a.att.attemptId}-${a.att.module}`} initial={a.remaining} running={props.running} paused={props.paused} onPress={props.onTimer} onTick={props.onTick} onExpire={props.onExpire} />
        )}
      </View>
      <View style={[styles.track, { backgroundColor: t.line }]}>
        <Animated.View style={[styles.trackFill, { backgroundColor: t.blue }, bar]} />
      </View>
    </View>
  );
}

/** Таймер хард-режима: по сроку сервера (lib/mocks/hardApp.ts), без паузы — идёт, даже если экран не обновлялся. */
function HardTimer({ a, onTick, onExpire }: { a: Active; onTick: (rem: number) => void; onExpire: () => void }) {
  const { t } = useTheme();
  const calc = useCallback(() => Math.ceil(hardRemaining(a.att.deadlineAt, a.att.serverNow, a.receivedAt, Date.now())), [a.att.deadlineAt, a.att.serverNow, a.receivedAt]);
  const [rem, setRem] = useState(calc);
  const fired = useRef(false);
  useEffect(() => {
    const id = setInterval(() => setRem(calc()), 1000);
    return () => clearInterval(id);
  }, [calc]);
  useEffect(() => {
    onTick(rem);
    if (rem <= 0 && !fired.current) {
      fired.current = true;
      onExpire();
    }
  }, [rem, onTick, onExpire]);
  const tone = timerTone(rem);
  const fg = tone === "calm" ? t.ink : tone === "warn" ? t.warn : t.bad;
  return (
    <View accessibilityLabel={`Осталось ${fmtTime(rem)}`} style={[styles.timer, { backgroundColor: tone === "calm" ? t.fill : tone === "warn" ? t.warnBg : t.badBg, borderColor: "transparent" }]}>
      <Glyph name="lock" size={13} color={fg} />
      <Txt style={[styles.time, { color: fg }]}>{fmtTime(rem)}</Txt>
    </View>
  );
}

/** Мягкий таймер лёгкого режима: нажатие — пауза. Меньше 5 минут — тёплый цвет и лёгкое «дыхание». */
function TimerChip({ initial, running, paused, onPress, onTick, onExpire }: { initial: number; running: boolean; paused: boolean; onPress: () => void; onTick: (rem: number) => void; onExpire: () => void }) {
  const { t } = useTheme();
  const [rem, setRem] = useState(initial);
  const fired = useRef(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setRem((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    onTick(rem);
    // Время вышло → модуль сдаётся сам (как у сайта), один раз: при ошибке сети ученик сдаст сам.
    if (rem <= 0 && running && !fired.current) {
      fired.current = true;
      onExpire();
    }
  }, [rem, running, onTick, onExpire]);
  const low = rem < 300;
  const o = useSharedValue(1);
  useEffect(() => {
    if (low && running) o.value = withRepeat(withSequence(withTiming(0.55, { duration: 700 }), withTiming(1, { duration: 700 })), -1, false);
    else { cancelAnimation(o); o.value = withTiming(1, { duration: 200 }); }
  }, [low, running, o]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }));
  const fg = paused ? t.accent : low ? t.warn : t.ink;
  return (
    <Press onPress={onPress} haptic="select" accessibilityLabel={paused ? "Продолжить" : "Пауза"} style={[styles.timer, { backgroundColor: paused ? t.infoBg : low ? t.warnBg : t.fill, borderColor: paused ? t.accent : "transparent" }]}>
      {paused ? <Glyph name="play" size={13} color={fg} fill={fg} /> : <Icon name="timer" size={16} color={fg} />}
      <Animated.View style={pulse}>
        <Txt style={[styles.time, { color: fg }]}>{fmtTime(rem)}</Txt>
      </Animated.View>
    </Press>
  );
}

/** Вариант ответа — большая карточка. Удержание зачёркивает вариант (как «исключить» в Bluebook). */
export function ChoiceCard({ letter, text, selected, crossed, state, disabled, onPress, onLongPress }: {
  letter: string; text: string; selected: boolean; crossed: boolean; state?: "correct" | "wrong"; disabled?: boolean; onPress: () => void; onLongPress: () => void;
}) {
  const { t } = useTheme();
  const s = useSharedValue(1);
  useEffect(() => {
    if (selected) s.value = withSequence(withTiming(1.16, { duration: 110 }), withSpring(1, { damping: 9, stiffness: 260 }));
  }, [selected, s]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const border = state === "correct" ? t.good : state === "wrong" ? t.bad : selected ? t.blue : t.line2;
  const bg = state === "correct" ? t.goodBg : state === "wrong" ? t.badBg : selected ? t.infoBg : t.surface;
  const dot = state === "correct" ? t.good : state === "wrong" ? t.bad : selected ? t.blue : "transparent";
  return (
    <Press
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={380}
      disabled={disabled}
      haptic="select"
      scale={0.985}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      accessibilityHint="Удержи, чтобы зачеркнуть вариант"
      style={[styles.choice, { borderColor: border, backgroundColor: bg, opacity: crossed && !selected && !state ? 0.5 : 1 }]}
    >
      <Animated.View style={[styles.letter, { borderColor: selected || state ? dot : t.line2, backgroundColor: dot }, pop]}>
        <Txt v="title" style={{ color: selected || state ? "#ffffff" : t.muted }}>{letter}</Txt>
      </Animated.View>
      <Txt style={[styles.choiceText, { color: t.ink }, crossed && !selected && { textDecorationLine: "line-through", color: t.faint }]}>{text}</Txt>
      {state ? <Glyph name={state === "correct" ? "check" : "close"} size={20} color={state === "correct" ? t.good : t.bad} width={2.6} /> : null}
    </Press>
  );
}

const KEYS = ["1", "2", "3", "/", "4", "5", "6", ".", "7", "8", "9", "-"];

/** Ответ-число SAT (grid-in): своя клавиатура — экран не прыгает, вопрос остаётся на виду. */
export function GridIn({ value, onChange, locked, check }: { value: string; onChange: (v: string) => void; locked: boolean; check?: Check }) {
  const { t } = useTheme();
  const put = (k: string) => {
    if (locked) return;
    if (k === "del") return onChange(value.slice(0, -1));
    if (k === "-" && value.length) return;
    if ((k === "." || k === "/") && /[./]/.test(value)) return;
    if (value.length >= (value.startsWith("-") ? 6 : 5)) return; // как в Bluebook: 5 символов, с минусом — 6
    onChange(value + k);
  };
  const border = check ? (check.correct ? t.good : t.bad) : value ? t.blue : t.line2;
  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.display, { borderColor: border, backgroundColor: check ? (check.correct ? t.goodBg : t.badBg) : t.surface }]}>
        <Txt style={[styles.displayText, { color: value ? t.ink : t.faint }]}>{value ? value.replace("-", "−") : "Ответ"}</Txt>
        {!locked ? <Caret /> : null}
      </View>
      {check ? (
        <Txt v="small" style={{ color: check.correct ? t.good : t.bad }}>{check.correct ? "Верно" : `Правильный ответ: ${check.answer}${check.accept?.length ? ` (или ${check.accept.join(", ")})` : ""}`}</Txt>
      ) : (
        <>
          <Txt v="tiny" color="faint">Дробь — через «/», десятичная — через точку, до 5 символов (с минусом — 6). Длинную десятичную обрежь или округли на все символы: 2/3 → .6666.</Txt>
          <View style={styles.pad}>
            {KEYS.map((k) => <Key key={k} label={k === "-" ? "−" : k} onPress={() => put(k)} />)}
            <Key label="0" wide onPress={() => put("0")} />
            <Key label="del" wide onPress={() => put("del")} onLongPress={() => onChange("")} />
          </View>
        </>
      )}
    </View>
  );
}

function Caret() {
  const { t } = useTheme();
  const o = useSharedValue(1);
  useEffect(() => { o.value = withRepeat(withSequence(withTiming(0, { duration: 450 }), withTiming(1, { duration: 450 })), -1, false); }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 2, height: 30, borderRadius: 1, backgroundColor: t.blue, marginLeft: 3 }, a]} />;
}

function Key({ label, wide, onPress, onLongPress }: { label: string; wide?: boolean; onPress: () => void; onLongPress?: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} onLongPress={onLongPress} haptic="select" scale={0.92} accessibilityLabel={label === "del" ? "Стереть" : label} style={[styles.key, { width: wide ? "49%" : "23.5%", backgroundColor: label === "del" ? t.fill : t.surface, borderColor: t.line }]}>
      {label === "del" ? <Glyph name="backspace" size={22} color={t.ink} /> : <Txt style={[styles.keyText, { color: t.ink }]}>{label}</Txt>}
    </Press>
  );
}

/** Флажок «вернуться позже». */
export function FlagToggle({ on, onPress, compact }: { on: boolean; onPress: () => void; compact?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Отметить на проверку" style={[styles.flag, compact && styles.flagCompact, { backgroundColor: on ? t.warnBg : t.fill, borderColor: on ? t.acc : "transparent" }]}>
      <Glyph name="flag" size={15} color={on ? t.acc : t.faint} fill={on ? t.acc : "none"} />
      {!compact ? <Txt v="tiny" style={{ color: on ? t.acc : t.muted }}>{on ? "Отмечено" : "Отметить"}</Txt> : null}
    </Press>
  );
}

/** Вопрос SAT целиком: текст (RW), условие, варианты или поле для числа, подсказка и проверка (лёгкий режим). */
export function SatPane(props: {
  a: Active;
  dir: number;
  busy: string | null;
  setAnswer: (qid: string, v: string) => void;
  toggleFlag: (qid: string) => void;
  toggleCross: (qid: string, letter: string) => void;
  onCheck: (q: PublicQuestion) => void;
  onHint: (q: PublicQuestion) => void;
}) {
  const { t } = useTheme();
  const { a } = props;
  const q = a.att.questions[a.cur];
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [q?.id]);
  if (!q) return null;
  const given = a.answers[q.id] ?? "";
  const check = a.checks[q.id];
  const hint = a.hints[q.id];
  const crossed = a.crossed[q.id] ?? [];
  const busy = props.busy === q.id;
  return (
    <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 28 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Animated.View key={q.id} entering={(props.dir > 0 ? FadeInRight : FadeInLeft).duration(280)} style={{ gap: 16 }}>
        <View style={styles.qHead}>
          <Txt v="eyebrow" color="faint">{`Вопрос ${a.cur + 1} из ${a.att.questions.length}`}</Txt>
          <FlagToggle on={a.flags.includes(q.id)} onPress={() => props.toggleFlag(q.id)} />
        </View>
        {q.passage ? (
          <View style={[styles.passage, { backgroundColor: t.surface2, borderLeftColor: t.acc }]}>
            <Txt style={[styles.passageText, { color: t.ink }]} selectable>{q.passage}</Txt>
          </View>
        ) : null}
        <Txt style={[styles.stem, { color: t.ink }]} selectable>{q.stem}</Txt>
        {q.answerType === "mcq" && q.choices ? (
          <View style={{ gap: 10 }} accessibilityRole="radiogroup">
            {q.choices.map((c, i) => {
              const L = LETTERS[i];
              const state = check ? (L === check.answer ? "correct" : L === given ? "wrong" : undefined) : undefined;
              return (
                <ChoiceCard
                  key={L}
                  letter={L}
                  text={c}
                  selected={given === L}
                  crossed={crossed.includes(L)}
                  state={state}
                  disabled={Boolean(check)}
                  onPress={() => props.setAnswer(q.id, given === L ? "" : L)}
                  onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); props.toggleCross(q.id, L); }}
                />
              );
            })}
            {!check && !crossed.length ? <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Удержи вариант, чтобы зачеркнуть его</Txt> : null}
          </View>
        ) : (
          <GridIn value={given} onChange={(v) => props.setAnswer(q.id, v)} locked={Boolean(check)} check={check} />
        )}

        {!check && a.mode !== "hard" ? (
          <View style={styles.tools}>
            <ToolButton glyph="bulb" label={hint ? "Подсказка открыта" : "Подсказка"} disabled={busy || Boolean(hint)} onPress={() => props.onHint(q)} />
            <ToolButton glyph="checkCircle" label="Проверить" strong disabled={busy || !given} loading={busy} onPress={() => props.onCheck(q)} />
          </View>
        ) : null}
        {hint && !check ? (
          <Animated.View entering={FadeInDown.duration(260)} style={[styles.box, { backgroundColor: t.infoBg }]}>
            <Glyph name="bulb" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{hint}</Txt>
          </Animated.View>
        ) : null}
        {check ? (
          <Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.box, { backgroundColor: check.correct ? t.goodBg : t.badBg, flexDirection: "column", gap: 6 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Glyph name={check.correct ? "checkCircle" : "xCircle"} size={20} color={check.correct ? t.good : t.bad} />
              <Txt v="title" style={{ color: check.correct ? t.good : t.bad }}>{check.correct ? "Верно" : q.answerType === "mcq" ? `Неверно · правильный ответ ${check.answer}` : "Неверно"}</Txt>
            </View>
            <Txt v="small" style={{ color: t.ink }}>{check.explanation}</Txt>
            {check.strategy ? (
              <Txt v="small" style={{ color: t.muted }}>
                <Txt v="small" style={{ color: t.ink, fontFamily: FONT.bold }}>Как решать такие задания. </Txt>
                {check.strategy}
              </Txt>
            ) : null}
          </Animated.View>
        ) : null}
      </Animated.View>
    </ScrollView>
  );
}

function ToolButton({ glyph, label, onPress, disabled, strong, loading }: { glyph: "bulb" | "checkCircle"; label: string; onPress: () => void; disabled?: boolean; strong?: boolean; loading?: boolean }) {
  const { t } = useTheme();
  const fg = strong ? t.accent : t.muted;
  return (
    <Press onPress={onPress} disabled={disabled} haptic="light" style={[styles.tool, { borderColor: strong ? t.accent : t.line2, backgroundColor: strong ? t.infoBg : "transparent", opacity: disabled && !loading ? 0.45 : 1 }]}>
      {loading ? <ActivityIndicator size="small" color={fg} /> : <Glyph name={glyph} size={17} color={fg} />}
      <Txt v="small" style={{ color: fg }}>{label}</Txt>
    </Press>
  );
}

/** Нижняя панель SAT: назад, сетка вопросов, далее / завершить. */
export function SatBottom({ a, onPrev, onNext, onGrid, onFinish, finishLabel }: { a: Active; onPrev: () => void; onNext: () => void; onGrid: () => void; onFinish: () => void; finishLabel: string }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const last = a.cur >= a.att.questions.length - 1;
  const flags = a.flags.length;
  return (
    <View style={[styles.bottom, { paddingBottom: Math.max(ins.bottom, 10) + 4, borderTopColor: t.line, backgroundColor: t.bg }]}>
      <Press onPress={onPrev} disabled={a.cur === 0} haptic="select" accessibilityLabel="Предыдущий вопрос" style={[styles.navBtn, { backgroundColor: t.fill, opacity: a.cur === 0 ? 0.4 : 1 }]}>
        <Icon name="back" size={22} color={t.ink} />
      </Press>
      <Press onPress={onGrid} haptic="select" accessibilityLabel="Все вопросы" style={[styles.gridBtn, { backgroundColor: t.fill }]}>
        <Glyph name="grid" size={17} color={t.ink} />
        <Txt v="title">{`${a.cur + 1}`}<Txt v="small" color="faint">{` / ${a.att.questions.length}`}</Txt></Txt>
        {flags ? <View style={[styles.flagBadge, { backgroundColor: t.acc }]}><Txt v="tiny" color="white">{flags}</Txt></View> : null}
      </Press>
      {last ? (
        <Press onPress={onFinish} haptic="medium" style={[styles.nextBtn, { backgroundColor: t.cta[1] }]}>
          <Txt v="title" style={{ color: t.onCta }}>{finishLabel}</Txt>
        </Press>
      ) : (
        <Press onPress={onNext} haptic="light" style={[styles.nextBtn, { backgroundColor: t.blue }]}>
          <Txt v="title" color="white">Далее</Txt>
          <Icon name="chevron" size={20} color="#ffffff" />
        </Press>
      )}
    </View>
  );
}

/** Сетка вопросов в нижнем листе: отвечено, отмечено, текущий. */
export function NavGrid({ a, groups, onPick, num = (i) => i + 1 }: { a: Active; groups: { label?: string; idx: number[] }[]; onPick: (i: number) => void; num?: (i: number) => number }) {
  const { t } = useTheme();
  const total = a.att.questions.length;
  const done = answered(a);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Stat label="Отвечено" value={`${done} из ${total}`} color={t.blue} />
        <Stat label="Без ответа" value={String(total - done)} color={t.faint} />
        <Stat label="Отмечено" value={String(a.flags.length)} color={t.acc} />
      </View>
      {groups.map((g, gi) => (
        <View key={gi} style={{ gap: 10 }}>
          {g.label ? <Txt v="eyebrow" color="faint">{g.label}</Txt> : null}
          <View style={styles.grid}>
            {g.idx.map((i) => {
              const q = a.att.questions[i];
              const isDone = (a.answers[q.id] ?? "") !== "";
              const cur = i === a.cur;
              const flag = a.flags.includes(q.id);
              return (
                <Animated.View key={q.id} entering={FadeIn.delay(Math.min(i, 30) * 12).duration(200)}>
                  <Press
                    onPress={() => onPick(i)}
                    haptic="select"
                    scale={0.9}
                    accessibilityLabel={`Вопрос ${num(i)}${isDone ? ", отвечено" : ""}${flag ? ", отмечено" : ""}`}
                    style={[styles.cell, { backgroundColor: isDone ? t.blue : t.fill, borderColor: cur ? t.acc : isDone ? t.blue : t.line }, cur && { borderWidth: 2.5 }]}
                  >
                    <Txt v="title" style={{ color: isDone ? "#ffffff" : t.ink }}>{num(i)}</Txt>
                    {flag ? <View style={[styles.cellFlag, { backgroundColor: t.acc, borderColor: t.surface }]} /> : null}
                  </Press>
                </Animated.View>
              );
            })}
          </View>
        </View>
      ))}
      <View style={styles.legend}>
        <Legend color={t.blue} label="Отвечено" />
        <Legend color={t.fill} border={t.line2} label="Без ответа" />
        <Legend color={t.acc} label="Отмечено" dot />
      </View>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: t.fill }]}>
      <View style={[styles.statDot, { backgroundColor: color }]} />
      <Txt v="tiny" color="muted">{label}</Txt>
      <Txt v="small">{value}</Txt>
    </View>
  );
}

function Legend({ color, label, border, dot }: { color: string; label: string; border?: string; dot?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: dot ? 9 : 14, height: dot ? 9 : 14, borderRadius: dot ? 5 : 4, backgroundColor: color, borderWidth: border ? 1 : 0, borderColor: border }} />
      <Txt v="tiny" color="muted">{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 10 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  track: { height: 3 },
  trackFill: { height: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  timer: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, height: 38, minWidth: 92, justifyContent: "center" },
  time: { fontFamily: FONT.heavy, fontSize: 15, lineHeight: 19, fontVariant: ["tabular-nums"] },
  qHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  passage: { borderRadius: 18, borderLeftWidth: 3, padding: 16 },
  passageText: { fontFamily: FONT.regular, fontSize: 16, lineHeight: 26 },
  stem: { fontFamily: FONT.bold, fontSize: 18.5, lineHeight: 28 },
  choice: { flexDirection: "row", alignItems: "center", gap: 14, borderWidth: 1.5, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 14, minHeight: 62 },
  letter: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  choiceText: { flex: 1, fontFamily: FONT.semi, fontSize: 16, lineHeight: 23 },
  display: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: 2, borderRadius: 20, height: 74 },
  displayText: { fontFamily: FONT.heavy, fontSize: 32, lineHeight: 38, letterSpacing: 0.5 },
  pad: { flexDirection: "row", flexWrap: "wrap", rowGap: 8, justifyContent: "space-between" },
  key: { height: 54, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  keyText: { fontFamily: FONT.heavy, fontSize: 22, lineHeight: 26 },
  flag: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, height: 36 },
  flagCompact: { paddingHorizontal: 0, width: 36, justifyContent: "center" },
  tools: { flexDirection: "row", gap: 10 },
  tool: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: 14, minHeight: 46 },
  box: { flexDirection: "row", gap: 10, borderRadius: 18, padding: 14 },
  bottom: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1 },
  navBtn: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  gridBtn: { flexDirection: "row", alignItems: "center", gap: 8, height: 52, borderRadius: 18, paddingHorizontal: 16 },
  flagBadge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  nextBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 52, borderRadius: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { width: 46, height: 46, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  cellFlag: { position: "absolute", top: -3, right: -3, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  legend: { flexDirection: "row", gap: 16, flexWrap: "wrap" },
  stat: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  statDot: { width: 8, height: 8, borderRadius: 4 },
});
