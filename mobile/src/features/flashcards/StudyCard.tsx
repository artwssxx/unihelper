import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Easing, FadeIn, interpolate, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { checkTyped, choicesFor, type Deck, type Flashcard, type StudyMode } from "@/lib/flashcards";
import { AGAIN, EASY, GOOD, HARD, type Rating } from "@/lib/fsrs";
import { tr, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "./glyphs";
import { Field, alpha } from "./kit";
import Svg, { Circle } from "react-native-svg";

// Карточка занятия. «Перевернуть» и «Обратная сторона» — переворот в 3D по нажатию, оценка — свайпом
// (влево — снова, вниз — трудно, вправо — хорошо, вверх — легко) или кнопками снизу. «Выбор из четырёх»
// и «Впиши слово» оцениваются сами, как на сайте: верно — «хорошо», опечатка — «трудно», ошибка — «снова».

export type Kind = Exclude<StudyMode, "mix">;
export type Intervals = Record<"again" | "hard" | "good" | "easy", string>;

/** Направление свайпа: 1 — влево, 2 — вправо, 3 — вниз, 4 — вверх. */
export const DIR_OF: Record<Rating, number> = { [AGAIN]: 1, [HARD]: 3, [GOOD]: 2, [EASY]: 4 };
const RATING_OF: Record<number, Rating> = { 1: AGAIN, 2: GOOD, 3: HARD, 4: EASY };

export const GRADES: { r: Rating; label: string; key: keyof Intervals; glyph: GlyphName }[] = [
  { r: AGAIN, label: "Снова", key: "again", glyph: "left" },
  { r: HARD, label: "Трудно", key: "hard", glyph: "down" },
  { r: GOOD, label: "Хорошо", key: "good", glyph: "right" },
  { r: EASY, label: "Легко", key: "easy", glyph: "up" },
];

export function gradeColor(r: Rating, t: ReturnType<typeof useTheme>["t"]) {
  return r === AGAIN ? t.bad : r === HARD ? t.warn : r === GOOD ? t.good : t.accent;
}

/** Размер шрифта по длине текста — длинное определение помещается без прокрутки. */
const sizeFor = (s: string) => (s.length <= 16 ? 34 : s.length <= 36 ? 28 : s.length <= 80 ? 23 : s.length <= 180 ? 19 : 16);

/** Подсказка-перевод на языке интерфейса (как на сайте: на английском не показываем). */
export function useHint(card: Flashcard) {
  const lang = useLang();
  return lang !== "en" ? card.tr?.[lang] : undefined;
}

const THRESH = 96;

/** Переворачиваемая карточка со свайпом оценок. fly — запрос «улететь» от кнопок оценки (номер направления). */
export function FlipCard({ card, kind, isNew, shown, onToggle, fly, onRate, iv }: {
  card: Flashcard; kind: "flip" | "reverse"; isNew: boolean; shown: boolean; onToggle: () => void;
  fly: SharedValue<number>; onRate: (r: Rating) => void; iv: Intervals;
}) {
  const { t } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const hint = useHint(card);
  const q = kind === "reverse" ? card.back : card.front;
  const a = kind === "reverse" ? card.front : card.back;

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const flip = useSharedValue(0);
  const enter = useSharedValue(reduce ? 1 : 0);
  const armed = useSharedValue(0);
  const gone = useSharedValue(0);
  const canSwipe = useSharedValue(0);

  useEffect(() => { enter.set(withSpring(1, { damping: 16, stiffness: 170 })); }, [enter]);
  useEffect(() => {
    canSwipe.set(shown ? 1 : 0);
    flip.set(reduce ? (shown ? 1 : 0) : withTiming(shown ? 1 : 0, { duration: 460, easing: Easing.out(Easing.cubic) }));
  }, [shown, flip, canSwipe, reduce]);

  const tick = () => Haptics.selectionAsync().catch(() => {});
  const finish = (d: number) => onRate(RATING_OF[d]);

  const dirOf = (dx: number, dy: number, vx: number, vy: number) => {
    "worklet";
    const fx = dx + vx * 0.12, fy = dy + vy * 0.12;
    if (Math.abs(fx) >= Math.abs(fy)) return fx > THRESH ? 2 : fx < -THRESH ? 1 : 0;
    return fy < -THRESH ? 4 : fy > THRESH ? 3 : 0;
  };
  const away = (d: number) => {
    "worklet";
    if (gone.get()) return;
    gone.set(1);
    const dur = reduce ? 90 : 260;
    const tx = d === 1 ? -width * 1.4 : d === 2 ? width * 1.4 : x.get();
    const ty = d === 4 ? -height : d === 3 ? height : y.get() + 30;
    x.set(withTiming(tx, { duration: dur, easing: Easing.in(Easing.quad) }));
    y.set(withTiming(ty, { duration: dur, easing: Easing.in(Easing.quad) }, (ok) => { if (ok) scheduleOnRN(finish, d); }));
  };

  // Кнопки оценки снизу «отправляют» карточку в ту же сторону, что и свайп.
  useAnimatedReaction(() => fly.get(), (v, prev) => {
    if (v && v !== prev) {
      fly.set(0);
      away(v);
    }
  });

  const pan = usePanGesture({
    minDistance: 8,
    onUpdate: (e) => {
      "worklet";
      if (!canSwipe.get() || gone.get()) return;
      x.set(e.translationX);
      y.set(e.translationY);
      const d = dirOf(e.translationX, e.translationY, 0, 0);
      if (d !== armed.get()) {
        armed.set(d);
        if (d) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      "worklet";
      if (!canSwipe.get() || gone.get()) return;
      const d = dirOf(e.translationX, e.translationY, e.velocityX, e.velocityY);
      armed.set(0);
      if (d) away(d);
      else {
        x.set(withSpring(0, { damping: 15, stiffness: 180 }));
        y.set(withSpring(0, { damping: 15, stiffness: 180 }));
      }
    },
  });

  const wrap = useAnimatedStyle(() => ({
    opacity: interpolate(enter.get(), [0, 1], [0, 1]),
    transform: [
      { translateX: x.get() },
      { translateY: y.get() + interpolate(enter.get(), [0, 1], [26, 0]) },
      { rotate: `${x.get() / 22}deg` },
      { scale: interpolate(enter.get(), [0, 1], [0.92, 1]) },
    ],
  }));
  const front = useAnimatedStyle(() => ({
    opacity: flip.get() < 0.5 ? 1 : 0,
    transform: [{ perspective: 1400 }, { rotateY: `${flip.get() * 180}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    opacity: flip.get() >= 0.5 ? 1 : 0,
    transform: [{ perspective: 1400 }, { rotateY: `${flip.get() * 180 - 180}deg` }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[StyleSheet.absoluteFill, wrap]}>
        <Pressable onPress={onToggle} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={tr(shown ? "Показать вопрос" : "Показать ответ")} accessibilityHint={tr("Нажми, чтобы перевернуть")}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.face, styles.shadow, front]}>
            <LinearGradient colors={t.navy} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 30 }]} />
            <LinearGradient colors={["rgba(238,127,79,0.32)", "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.55, y: 0.32 }} style={[StyleSheet.absoluteFill, { borderRadius: 30 }]} />
            <CardStars seed={card.id} />
            <View style={styles.rim} />
            <View style={styles.halo} />
            <View style={styles.faceHead}>
              <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.66)" }}>{kind === "reverse" ? "Вспомни термин" : "Вспомни ответ"}</Txt>
              {isNew ? <View style={styles.newPill}><Txt v="tiny" style={{ color: "#fff" }}>новая</Txt></View> : null}
            </View>
            <View style={styles.center}>
              <Txt noTranslate style={[styles.big, { color: "#ffffff", fontSize: sizeFor(q), lineHeight: sizeFor(q) * 1.18 }]}>{q}</Txt>
            </View>
            <View style={styles.footHint}>
              <Glyph name="flip" size={16} color="rgba(255,255,255,0.6)" />
              <Txt v="small" style={{ color: "rgba(255,255,255,0.6)" }}>Нажми, чтобы перевернуть</Txt>
            </View>
          </Animated.View>

          <Animated.View style={[StyleSheet.absoluteFill, styles.face, styles.shadow, { backgroundColor: t.surface, borderWidth: 1, borderColor: t.line2 }, back]}>
            <LinearGradient colors={[alpha(t.blue, t.dark ? 0.2 : 0.1), "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 0.4 }} style={[StyleSheet.absoluteFill, { borderRadius: 30 }]} />
            <View style={[styles.backRim, { backgroundColor: t.acc }]} />
            <View style={styles.faceHead}>
              <Txt v="eyebrow" color="faint" numberOfLines={1} noTranslate style={{ flex: 1 }}>{q}</Txt>
            </View>
            <View style={styles.center}>
              <Txt noTranslate style={[styles.big, { color: t.ink, fontSize: sizeFor(a), lineHeight: sizeFor(a) * 1.22 }]}>{a}</Txt>
              {card.example ? <Txt noTranslate serif style={{ color: t.muted, fontSize: 19, lineHeight: 25, textAlign: "center", marginTop: 14 }}>{card.example}</Txt> : null}
              {hint ? (
                <View style={[styles.hint, { backgroundColor: t.fill }]}>
                  <Txt v="small" color="muted" noTranslate style={{ textAlign: "center" }}>{hint}</Txt>
                </View>
              ) : null}
            </View>
            <SwipeLegend />
          </Animated.View>
        </Pressable>

        {/* Штампы оценок: проявляются по мере свайпа. */}
        {GRADES.map((g) => <Stamp key={g.r} d={DIR_OF[g.r]} label={g.label} sub={iv[g.key]} color={gradeColor(g.r, t)} x={x} y={y} />)}
      </Animated.View>
    </GestureDetector>
  );
}

/** Насколько близко к оценке в сторону d (0…1). */
function amount(d: number, dx: number, dy: number) {
  "worklet";
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (d === 1 || d === 2) return ax >= ay && (d === 1 ? dx < 0 : dx > 0) ? Math.min(1, ax / THRESH) : 0;
  return ay > ax && (d === 4 ? dy < 0 : dy > 0) ? Math.min(1, ay / THRESH) : 0;
}

/** Штамп оценки и цветная рамка — проявляются по мере свайпа. */
function Stamp({ d, label, sub, color, x, y }: { d: number; label: string; sub: string; color: string; x: SharedValue<number>; y: SharedValue<number> }) {
  const s = useAnimatedStyle(() => {
    const k = amount(d, x.get(), y.get());
    return { opacity: k, transform: [{ scale: 0.8 + k * 0.25 }, { rotate: `${d === 1 ? 10 : d === 2 ? -10 : 0}deg` }] };
  });
  const border = useAnimatedStyle(() => ({ opacity: amount(d, x.get(), y.get()) * 0.9 }));
  const pos = d === 1 ? { right: 22, top: 62 } : d === 2 ? { left: 22, top: 62 } : d === 4 ? { alignSelf: "center" as const, bottom: 70 } : { alignSelf: "center" as const, top: 62 };
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 30, borderWidth: 3, borderColor: color }, border]} />
      <Animated.View pointerEvents="none" style={[styles.stamp, pos, { borderColor: color, backgroundColor: alpha(color, 0.14) }, s]}>
        <Txt v="h3" style={{ color, letterSpacing: 1, textTransform: "uppercase" }}>{label}</Txt>
        <Txt v="tiny" style={{ color }}>{sub}</Txt>
      </Animated.View>
    </>
  );
}

/** Звёзды на эмали карточки — как ночное небо приложения; узор свой у каждой карточки, статичный (дёшево). */
function starsFor(seed: string) {
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  h = (h % 2147483646) + 1;
  const rnd = () => ((h = (h * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 16 }, () => ({ x: rnd() * 100, y: rnd() * 140, r: rnd() ** 3 * 0.9 + 0.25, o: 0.2 + rnd() * 0.5 }));
}

function CardStars({ seed }: { seed: string }) {
  const dots = useMemo(() => starsFor(seed), [seed]);
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      {dots.map((d, i) => <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#dfe7ff" opacity={d.o} />)}
    </Svg>
  );
}

/** Подсказка по жестам на обороте. */
function SwipeLegend() {
  const { t } = useTheme();
  return (
    <View style={styles.legend}>
      {GRADES.map((g) => (
        <View key={g.r} style={styles.legendItem}>
          <Glyph name={g.glyph} size={13} color={gradeColor(g.r, t)} width={2.6} />
          <Txt v="tiny" color="faint">{g.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Четыре оценки снизу — в зоне большого пальца; под каждой — через сколько карточка вернётся. */
export function RateButtons({ iv, onPick }: { iv: Intervals; onPick: (r: Rating) => void }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.rates}>
      {GRADES.map((g) => {
        const c = gradeColor(g.r, t);
        return (
          <Press
            key={g.r}
            onPress={() => onPick(g.r)}
            haptic={g.r === AGAIN ? "medium" : "light"}
            accessibilityRole="button"
            accessibilityLabel={`${tr(g.label)}, ${iv[g.key]}`}
            style={[styles.rate, { borderColor: alpha(c, 0.55), backgroundColor: alpha(c, t.dark ? 0.12 : 0.08) }]}
          >
            <Txt v="title" style={{ color: c }}>{g.label}</Txt>
            <Txt v="tiny" color="faint">{iv[g.key]}</Txt>
          </Press>
        );
      })}
    </Animated.View>
  );
}

/** Карточка-вопрос для выбора и ввода (без переворота). */
function QuestionCard({ eyebrow, text, isNew, sub }: { eyebrow: string; text: string; isNew: boolean; sub?: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.qcard, styles.shadow]}>
      <LinearGradient colors={t.navy} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 28 }]} />
      <LinearGradient colors={["rgba(238,127,79,0.3)", "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.55, y: 0.45 }} style={[StyleSheet.absoluteFill, { borderRadius: 28 }]} />
      <CardStars seed={text} />
      <View style={styles.rim} />
      <View style={[styles.faceHead, { paddingHorizontal: 0, paddingTop: 0 }]}>
        <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.66)" }}>{eyebrow}</Txt>
        {isNew ? <View style={styles.newPill}><Txt v="tiny" style={{ color: "#fff" }}>новая</Txt></View> : null}
      </View>
      <Txt noTranslate style={[styles.big, { color: "#fff", textAlign: "left", fontSize: Math.min(30, sizeFor(text)), lineHeight: Math.min(30, sizeFor(text)) * 1.22, marginTop: 14 }]}>{text}</Txt>
      {sub ? <Txt noTranslate serif style={{ color: "rgba(255,255,255,0.75)", fontSize: 18, lineHeight: 24, marginTop: 10 }}>{sub}</Txt> : null}
    </View>
  );
}

/** «Выбор из четырёх»: верный и три других из колоды; оценка ставится сама. */
export function ChoiceQuestion({ deck, card, isNew, onAnswered }: { deck: Deck; card: Flashcard; isNew: boolean; onAnswered: (r: Rating) => void }) {
  const { t } = useTheme();
  const hint = useHint(card);
  const choices = useMemo(() => choicesFor(deck, card), [deck, card]);
  const [picked, setPicked] = useState<string | null>(null);
  const pick = (c: string) => {
    if (picked) return;
    setPicked(c);
    const ok = c === card.back;
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    onAnswered(ok ? GOOD : AGAIN);
  };
  return (
    <View style={{ gap: 12 }}>
      <QuestionCard eyebrow="Выбери верное" text={card.front} isNew={isNew} sub={hint} />
      {choices.map((c, i) => {
        const state = picked ? (c === card.back ? "right" : c === picked ? "wrong" : "dim") : null;
        const border = state === "right" ? t.good : state === "wrong" ? t.bad : t.line2;
        const bg = state === "right" ? t.goodBg : state === "wrong" ? t.badBg : t.surface;
        return (
          <Press key={c} onPress={() => pick(c)} disabled={Boolean(picked)} haptic="select" scale={0.985} accessibilityRole="radio" accessibilityState={{ selected: picked === c }}
            style={[styles.opt, { borderColor: border, backgroundColor: bg, opacity: state === "dim" ? 0.55 : 1 }]}>
            <View style={[styles.letter, { borderColor: state === "right" ? t.good : state === "wrong" ? t.bad : t.line2, backgroundColor: state === "right" ? t.good : state === "wrong" ? t.bad : "transparent" }]}>
              <Txt v="title" style={{ color: state === "right" || state === "wrong" ? "#fff" : t.muted }}>{"ABCD"[i]}</Txt>
            </View>
            <Txt noTranslate style={{ flex: 1, color: t.ink, fontFamily: FONT.semi, fontSize: 15.5, lineHeight: 21 }}>{c}</Txt>
            {state === "right" ? <Glyph name="check" size={20} color={t.good} width={2.6} /> : state === "wrong" ? <Glyph name="close" size={20} color={t.bad} width={2.6} /> : null}
          </Press>
        );
      })}
      {picked && card.example ? <Txt noTranslate serif style={{ color: t.muted, fontSize: 18, lineHeight: 24, paddingHorizontal: 4 }}>{card.example}</Txt> : null}
    </View>
  );
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** «Впиши слово»: по определению и примеру с пропуском; одна опечатка в длинном слове — «почти» (оценка «трудно»). */
export function TypeQuestion({ card, isNew, onAnswered }: { card: Flashcard; isNew: boolean; onAnswered: (r: Rating) => void }) {
  const { t } = useTheme();
  const hint = useHint(card);
  const [typed, setTyped] = useState("");
  const [verdict, setVerdict] = useState<"right" | "close" | "wrong" | null>(null);
  const masked = card.example?.replace(new RegExp(escapeRe(card.front), "gi"), "_____");
  const decide = (v: "right" | "close" | "wrong") => {
    if (verdict) return;
    setVerdict(v);
    Haptics.notificationAsync(v === "wrong" ? Haptics.NotificationFeedbackType.Error : v === "close" ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
    onAnswered(v === "right" ? GOOD : v === "close" ? HARD : AGAIN);
  };
  return (
    <View style={{ gap: 12 }}>
      <QuestionCard eyebrow="Впиши слово" text={card.back} isNew={isNew} sub={masked && masked !== card.example ? masked : undefined} />
      {hint ? <Txt v="small" color="muted" noTranslate style={{ paddingHorizontal: 4 }}>{hint}</Txt> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Field
          value={typed}
          onChangeText={setTyped}
          editable={!verdict}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="done"
          onSubmitEditing={() => typed.trim() && decide(checkTyped(card.front, typed))}
          placeholder={tr("Слово")}
          accessibilityLabel={tr("Слово")}
          style={{ flex: 1, fontSize: 18, borderColor: verdict ? (verdict === "wrong" ? t.bad : verdict === "close" ? t.warn : t.good) : t.line2 }}
        />
        {!verdict ? (
          <Press onPress={() => typed.trim() && decide(checkTyped(card.front, typed))} disabled={!typed.trim()} haptic="medium" accessibilityLabel={tr("Проверить")}
            style={[styles.check, { backgroundColor: typed.trim() ? t.blue : t.fill }]}>
            <Glyph name="check" size={22} color={typed.trim() ? "#fff" : t.faint} width={2.6} />
          </Press>
        ) : null}
      </View>
      {!verdict ? (
        <Press onPress={() => decide("wrong")} haptic="select" style={{ alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 4 }}>
          <Txt v="small" color="accent">Не знаю</Txt>
        </Press>
      ) : (
        <Animated.View entering={FadeIn.duration(200)} style={[styles.verdict, { backgroundColor: verdict === "wrong" ? t.badBg : t.goodBg }]}>
          <Txt v="title" style={{ color: verdict === "wrong" ? t.bad : t.good }}>
            {verdict === "right" ? "Верно" : verdict === "close" ? "Почти: одна опечатка" : "Неверно"}
          </Txt>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "baseline" }}>
            <Txt v="small" color="muted">Ответ:</Txt>
            <Txt v="title" noTranslate>{card.front}</Txt>
          </View>
          {card.example ? <Txt noTranslate serif style={{ color: t.muted, fontSize: 17, lineHeight: 23 }}>{card.example}</Txt> : null}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { borderRadius: 30, overflow: "hidden", backfaceVisibility: "hidden" },
  shadow: { shadowColor: "#0a1238", shadowOpacity: 0.4, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.18)" },
  backRim: { position: "absolute", left: 28, right: 28, top: 0, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, opacity: 0.85 },
  halo: { position: "absolute", alignSelf: "center", top: "50%", width: 260, height: 260, marginTop: -130, borderRadius: 130, backgroundColor: "rgba(143,168,255,0.05)" },
  faceHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 22, paddingTop: 20 },
  newPill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: "rgba(238,127,79,0.85)" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 24 },
  big: { fontFamily: FONT.heavy, textAlign: "center", letterSpacing: -0.4 },
  footHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingBottom: 22 },
  hint: { marginTop: 16, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8 },
  legend: { flexDirection: "row", justifyContent: "center", gap: 14, paddingBottom: 18, paddingHorizontal: 10, flexWrap: "wrap" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  stamp: { position: "absolute", borderWidth: 2.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, alignItems: "center" },
  rates: { flexDirection: "row", gap: 8 },
  rate: { flex: 1, minHeight: 62, borderRadius: 18, borderWidth: 1.5, alignItems: "center", justifyContent: "center", gap: 1, paddingHorizontal: 2 },
  qcard: { borderRadius: 28, padding: 22, overflow: "hidden", minHeight: 170 },
  opt: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 12, minHeight: 58 },
  letter: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  check: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  verdict: { borderRadius: 18, padding: 14, gap: 6 },
});
