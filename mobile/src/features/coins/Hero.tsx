import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Stop } from "react-native-svg";
import { LEVELS, REPEAT, levelBonus, type CoinState } from "@/lib/coins";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { Bar, Glow, Hover, Twinkle, alpha, fmtInt, plural, useCountUp } from "./kit";
import { tr, trf } from "~/i18n";

const COIN = require("../../../assets/renders/coin.webp");
const MILESTONES = Object.keys(REPEAT.streakBonus).map(Number).sort((a, b) => a - b);

/** Первый экран: парящая монета в золотом свечении и баланс, который набирается на глазах. */
export function BalanceHero({ balance }: { balance: number }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const shown = useCountUp(balance);
  const stage = Math.min(320, width - 36);
  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ width: stage, height: 236, alignItems: "center", justifyContent: "center" }}>
        <Glow size={stage} color={t.gold} opacity={t.dark ? 0.55 : 0.5} style={{ left: 0, top: (236 - stage) / 2 }} />
        <Glow size={150} color={t.acc} opacity={0.35} style={{ left: stage / 2 - 20, top: 120 }} />
        <Hover source={COIN} w={156} h={172} tilt={16} />
        <Twinkle x={stage * 0.16} y={46} size={16} color={t.gold} />
        <Twinkle x={stage * 0.8} y={30} size={12} delay={700} color={t.dark ? t.star : t.gold} />
        <Twinkle x={stage * 0.86} y={150} size={18} delay={1300} color={t.gold} />
        <Twinkle x={stage * 0.08} y={164} size={10} delay={1900} color={t.dark ? t.star : t.acc} />
      </View>
      <Txt v="eyebrow" style={{ marginTop: 2 }}>Баланс</Txt>
      <View style={styles.amount} accessible accessibilityLabel={tr(`Баланс: ${balance} UniCoins`)}>
        <Txt style={[styles.big, { color: t.ink }]}>{fmtInt(shown)}</Txt>
        <Txt v="h3" serif style={{ color: t.dark ? t.gold : t.eyebrow, fontSize: 24, lineHeight: 30 }}>UniCoins</Txt>
      </View>
      <Txt v="small" color="muted" style={{ textAlign: "center", maxWidth: 320, marginTop: 6 }}>
        Монеты за активность и помощь проекту. Тратятся на Pro и на действия сверх лимита Free.
      </Txt>
    </View>
  );
}

/** Серия заходов: неделя огоньков, ближайший бонус и кнопка «Отметиться», если сегодня ещё не отмечен. */
export function StreakCard({ s, onCheckin, busy }: { s: CoinState; onCheckin: (at: { x: number; y: number }) => void; busy: boolean }) {
  const { t } = useTheme();
  const next = MILESTONES.find((m) => m > s.streak);
  const lit = Math.min(7, s.streak);
  return (
    <Card enamel="navy" style={{ gap: 16 }}>
      <View style={styles.row}>
        <Flame on={s.checkedInToday} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h3" color="white">{`Серия: ${s.streak} ${plural(s.streak, "день", "дня", "дней")}`}</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.72)" }}>
            {s.checkedInToday ? `Сегодня +${REPEAT.checkinBase} получено.` : `Заходи каждый день: +${REPEAT.checkinBase} за вход.`}
          </Txt>
        </View>
      </View>
      <View style={styles.week} accessible accessibilityLabel={tr(`Последние 7 дней серии: ${lit} из 7`)}>
        {Array.from({ length: 7 }, (_, i) => <Day key={i} on={i < lit} today={!s.checkedInToday && i === lit} />)}
      </View>
      <View style={styles.miles}>
        {MILESTONES.map((m) => {
          const got = s.streak >= m, isNext = m === next;
          return (
            <View key={m} style={[styles.mile, { backgroundColor: got ? alpha(t.gold, 0.2) : "rgba(255,255,255,0.06)", borderColor: isNext ? alpha(t.acc, 0.9) : got ? alpha(t.gold, 0.5) : "rgba(255,255,255,0.1)" }]}>
              <Txt v="tiny" style={{ color: got ? t.gold : "rgba(255,255,255,0.7)" }}>{`${m} ${plural(m, "день", "дня", "дней")}`}</Txt>
              <Txt v="small" style={{ color: got ? t.gold : "#fff" }}>+{REPEAT.streakBonus[m]}</Txt>
            </View>
          );
        })}
      </View>
      {next ? (
        <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>
          {`До бонуса +${REPEAT.streakBonus[next]}: ${next - s.streak} ${plural(next - s.streak, "день", "дня", "дней")}.`}
        </Txt>
      ) : null}
      {!s.checkedInToday && (
        <Press
          haptic="medium"
          disabled={busy}
          onPress={(e) => onCheckin({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
          style={[styles.checkin, busy && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <Glyph name="calendarCheck" size={18} color={t.navy[1]} />
          <Txt v="title" style={{ color: t.navy[1] }}>{`Отметиться · +${REPEAT.checkinBase}`}</Txt>
        </Press>
      )}
    </Card>
  );
}

function Flame({ on }: { on: boolean }) {
  const { t } = useTheme();
  const reduce = useReducedMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    s.value = withRepeat(withSequence(withTiming(1.08, { duration: 900, easing: Easing.inOut(Easing.sin) }), withTiming(0.96, { duration: 900, easing: Easing.inOut(Easing.sin) })), -1, true);
  }, [s, reduce]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <View style={{ width: 54, height: 54, alignItems: "center", justifyContent: "center" }}>
      <Glow size={86} color={t.acc} opacity={on ? 0.7 : 0.35} style={{ left: -16, top: -16 }} />
      <Animated.View style={a}>
        <LinearGradient colors={t.cardOrange} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.flame}>
          <Glyph name="flame" size={26} color="#fff" width={2.2} fill={on ? "rgba(255,255,255,0.25)" : "none"} />
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

function Day({ on, today }: { on: boolean; today: boolean }) {
  const { t } = useTheme();
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!today || reduce) return;
    o.value = withRepeat(withTiming(0.35, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [today, o, reduce]);
  const a = useAnimatedStyle(() => ({ opacity: today ? o.value : 1 }));
  if (on) return <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.day} />;
  return <Animated.View style={[styles.day, { backgroundColor: today ? alpha(t.acc, 0.55) : "rgba(255,255,255,0.16)" }, a]} />;
}

const ACircle = Animated.createAnimatedComponent(Circle);

/** Уровень: кольцо с номером, название, полоска опыта до следующего уровня и бонус за него. */
export function LevelCard({ s }: { s: CoinState }) {
  const { t } = useTheme();
  const l = s.level;
  const next = LEVELS.find((x) => x.level === l.level + 1);
  const size = 92, stroke = 9, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(Math.max(0, Math.min(1, l.progress)), { duration: 1300, easing: Easing.out(Easing.cubic) }); }, [l.progress, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
          <Defs>
            <SvgGradient id="lvl" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={t.gold} />
              <Stop offset="1" stopColor={t.acc} />
            </SvgGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.fill} strokeWidth={stroke} fill="none" />
          <ACircle cx={size / 2} cy={size / 2} r={r} stroke="url(#lvl)" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
        </Svg>
        <Txt v="tiny" color="faint">уровень</Txt>
        <Txt style={styles.lvl}>{l.level}</Txt>
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <Txt v="h3">{l.title}</Txt>
        <Bar value={l.progress} color={t.gold} track={t.fill} delay={200} />
        {next && l.to != null ? (
          <View style={{ gap: 2 }}>
            <Txt v="small" color="muted">{`Опыт: ${fmtInt(l.xp)} из ${fmtInt(l.to)}`}</Txt>
            <Txt v="tiny" color="faint">{trf("Дальше — «#», +# монет за новый уровень", tr(next.title), levelBonus(next.level))}</Txt>
          </View>
        ) : (
          <Txt v="small" color="muted">{`Опыт: ${fmtInt(l.xp)} — максимальный уровень`}</Txt>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  amount: { flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 2 },
  big: { fontFamily: FONT.heavy, fontSize: 64, lineHeight: 70, letterSpacing: -2.5, fontVariant: ["tabular-nums"] },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  flame: { width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row", gap: 6 },
  day: { flex: 1, height: 10, borderRadius: 6 },
  miles: { flexDirection: "row", gap: 6 },
  mile: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 8, alignItems: "center", gap: 1 },
  checkin: { minHeight: 48, borderRadius: 16, backgroundColor: "#ffffff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  lvl: { fontFamily: FONT.heavy, fontSize: 30, lineHeight: 33, letterSpacing: -1 },
});
