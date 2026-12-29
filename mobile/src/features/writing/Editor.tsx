import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Animated, { Easing, FadeIn, LinearTransition, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { countWords, paragraphs } from "@/lib/writingRules";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { fmtTime } from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { BarChart } from "./Chart";
import type { TaskKey, WritingTask } from "./types";

// Экран письма: шапка с мягким таймером, вкладки заданий со счётчиком слов, задание (сворачивается, пока пишешь)
// и большое поле текста без автоисправления — как на экзамене.

/** Шапка: закрыть, название, таймер (нажатие — пауза); полоска — сколько слов из минимума в текущем задании. */
export function TopBar({ title, sub, rem, paused, share, onClose, onTimer }: { title: string; sub: string; rem: number; paused: boolean; share: number; onClose: () => void; onTimer: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const w = useSharedValue(share);
  useEffect(() => { w.value = withTiming(Math.min(1, share), { duration: 380, easing: Easing.out(Easing.cubic) }); }, [share, w]);
  const bar = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  const low = rem < 300;
  const o = useSharedValue(1);
  useEffect(() => {
    if (low && !paused) o.value = withRepeat(withSequence(withTiming(0.55, { duration: 700 }), withTiming(1, { duration: 700 })), -1, false);
    else { cancelAnimation(o); o.value = withTiming(1, { duration: 200 }); }
  }, [low, paused, o]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }));
  const fg = paused ? t.accent : low ? t.warn : t.ink;
  return (
    <View style={{ paddingTop: ins.top + 6, backgroundColor: t.bg }}>
      <View style={styles.top}>
        <Press onPress={onClose} haptic="select" accessibilityLabel="Выйти из мока" style={[styles.round, { backgroundColor: t.fill }]}>
          <Glyph name="close" size={19} color={t.muted} />
        </Press>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Txt v="title" numberOfLines={1}>{title}</Txt>
          <Txt v="tiny" color="faint" numberOfLines={1}>{sub}</Txt>
        </View>
        <Press onPress={onTimer} haptic="select" accessibilityLabel={paused ? "Продолжить" : "Пауза"} style={[styles.timer, { backgroundColor: paused ? t.infoBg : low ? t.warnBg : t.fill, borderColor: paused ? t.accent : "transparent" }]}>
          {paused ? <Glyph name="play" size={13} color={fg} fill={fg} /> : <Icon name="timer" size={16} color={fg} />}
          <Animated.View style={pulse}>
            <Txt style={{ fontFamily: FONT.heavy, fontSize: 15, color: fg, fontVariant: ["tabular-nums"] }}>{fmtTime(rem)}</Txt>
          </Animated.View>
        </Press>
      </View>
      <View style={[styles.track, { backgroundColor: t.line }]}>
        <Animated.View style={[styles.trackFill, { backgroundColor: share >= 1 ? t.good : t.blue }, bar]} />
      </View>
    </View>
  );
}

/** Вкладки Task 1 / Task 2: слова в каждой, галочка — минимум набран. */
export function TaskTabs({ tasks, essays, tab, onTab }: { tasks: Record<TaskKey, WritingTask>; essays: Record<TaskKey, string>; tab: TaskKey; onTab: (k: TaskKey) => void }) {
  const { t } = useTheme();
  return (
    <View style={styles.tabs}>
      {(["task1", "task2"] as const).map((k) => {
        const on = k === tab;
        const n = countWords(essays[k]);
        const done = n >= tasks[k].minWords;
        return (
          <Press key={k} onPress={() => onTab(k)} haptic="select" scale={0.97} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, { backgroundColor: on ? t.blue : t.surface, borderColor: on ? t.blue : t.line }]}>
            <Txt v="title" noTranslate style={{ color: on ? "#ffffff" : t.ink }}>{k === "task1" ? "Task 1" : "Task 2"}</Txt>
            <View style={[styles.tabCount, { backgroundColor: on ? "rgba(255,255,255,0.18)" : done ? t.goodBg : t.fill }]}>
              {done ? <Glyph name="check" size={12} color={on ? "#ffffff" : t.good} width={3} /> : null}
              <Txt v="tiny" style={{ color: on ? "#ffffff" : done ? t.good : t.muted }}>{`${n} слов`}</Txt>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

/** Задание: свёрнуто — две строки и «Показать»; развёрнуто — полностью, у Task 1 — диаграмма. */
export function PromptCard({ task, k, open, onToggle }: { task: WritingTask; k: TaskKey; open: boolean; onToggle: () => void }) {
  const { t } = useTheme();
  return (
    <Animated.View layout={LinearTransition.duration(260)} style={[styles.prompt, { backgroundColor: t.surface, borderColor: t.line }]}>
      <Press onPress={onToggle} haptic="select" scale={0.99} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.promptHead}>
        <View style={[styles.promptBadge, { backgroundColor: t.infoBg }]}>
          <Glyph name={k === "task1" ? "trend" : "doc"} size={16} color={t.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="small" color="muted">{`Задание · ${task.minutes} мин · от ${task.minWords} слов`}</Txt>
          {!open ? <Txt v="small" numberOfLines={1} noTranslate style={{ marginTop: 1 }}>{task.prompt.split("\n")[0]}</Txt> : null}
        </View>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <Glyph name="down" size={18} color={t.faint} />
        </View>
      </Press>
      {open ? (
        <Animated.View entering={FadeIn.duration(220)} style={{ gap: 12, paddingTop: 4 }}>
          <Txt noTranslate style={{ lineHeight: 23 }}>{task.prompt}</Txt>
          {task.chart ? <BarChart chart={task.chart} /> : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** Поле ответа: без автоисправления и подсказок клавиатуры (на экзамене их нет), лимит — как у сервера. */
export function EssayBox({ value, onChange, maxLength, onFocus, onBlur }: { value: string; onChange: (v: string) => void; maxLength: number; onFocus?: () => void; onBlur?: () => void }) {
  const { t } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.essay, { backgroundColor: t.surface, borderColor: focus ? t.blue : t.line }]}>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        maxLength={maxLength}
        placeholder={tr("Пиши здесь по-английски…")}
        placeholderTextColor={t.faint}
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="sentences"
        textAlignVertical="top"
        scrollEnabled
        onFocus={() => { setFocus(true); onFocus?.(); }}
        onBlur={() => { setFocus(false); onBlur?.(); }}
        accessibilityLabel={tr("Твой ответ")}
        style={[styles.input, { color: t.ink }]}
      />
    </View>
  );
}

/** Низ экрана: кольцо «слов из минимума», абзацы и кнопка сдачи. */
export function WordMeter({ text, min, onSubmit, submitLabel }: { text: string; min: number; onSubmit: () => void; submitLabel: string }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const n = countWords(text);
  const paras = paragraphs(text).length;
  const share = Math.min(1, n / Math.max(1, min));
  const done = n >= min;
  const R = 15, L = 2 * Math.PI * R;
  return (
    <View style={[styles.meter, { borderTopColor: t.line, backgroundColor: t.bg, paddingBottom: Math.max(ins.bottom, 10) + 4 }]}>
      <View style={{ width: 38, height: 38 }}>
        <Svg width={38} height={38}>
          <Circle cx={19} cy={19} r={R} stroke={t.line2} strokeWidth={4} fill="none" />
          <Circle cx={19} cy={19} r={R} stroke={done ? t.good : t.blue} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={`${L * share} ${L}`} transform="rotate(-90 19 19)" />
        </Svg>
        {done ? <View style={StyleSheet.absoluteFill}><View style={styles.ringCheck}><Glyph name="check" size={14} color={t.good} width={3} /></View></View> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="title" style={{ fontVariant: ["tabular-nums"], color: done ? t.good : t.ink }}>{`${n} из ${min} слов`}</Txt>
        <Txt v="tiny" color="faint">{paras ? `Абзацев: ${paras}` : "Раздели текст на абзацы пустой строкой"}</Txt>
      </View>
      <Press onPress={onSubmit} haptic="medium" style={[styles.submit, { backgroundColor: t.cta[1] }]} accessibilityRole="button">
        <Txt v="title" color="onCta">{submitLabel}</Txt>
      </Press>
    </View>
  );
}

/** Пауза: текст скрыт, таймер стоит. */
export function PauseCover({ resumed, rem, words, onResume }: { resumed: boolean; rem: number; words: number; onResume: () => void }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.bg, zIndex: 40, paddingHorizontal: 30, gap: 8 }]}>
      <View style={[styles.big, { backgroundColor: t.infoBg, borderColor: t.accent }]}>
        <Glyph name="pause" size={38} color={t.accent} width={3} />
      </View>
      <Txt v="h2" style={{ marginTop: 10, textAlign: "center" }}>{resumed ? "С возвращением" : "Пауза"}</Txt>
      <Txt color="muted" style={{ textAlign: "center" }}>{resumed ? `Текст сохранён: ${words} слов, осталось ${fmtTime(rem)}.` : "Таймер остановлен, текст скрыт."}</Txt>
      <Press onPress={onResume} haptic="medium" style={[styles.resume, { backgroundColor: t.cta[1] }]}>
        <Glyph name="play" size={16} color={t.onCta} fill={t.onCta} />
        <Txt v="title" color="onCta">Продолжить</Txt>
      </Press>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 10 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  timer: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1.5 },
  track: { height: 3 },
  trackFill: { height: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  tabs: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, minHeight: 46, borderRadius: 16, borderWidth: 1, paddingHorizontal: 12 },
  tabCount: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  prompt: { borderRadius: 20, borderWidth: 1, padding: 12, gap: 6 },
  promptHead: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 },
  promptBadge: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  essay: { flex: 1, marginHorizontal: 16, marginBottom: 10, borderRadius: 20, borderWidth: 1.5, overflow: "hidden" },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 16.5, lineHeight: 26, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
  meter: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
  ringCheck: { flex: 1, alignItems: "center", justifyContent: "center" },
  submit: { minHeight: 44, borderRadius: 14, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center", justifyContent: "center" },
  big: { width: 88, height: 88, borderRadius: 44, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  resume: { marginTop: 18, alignSelf: "stretch", minHeight: 52, borderRadius: 16, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
});
