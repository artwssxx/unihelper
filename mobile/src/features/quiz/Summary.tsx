import { useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { ru } from "@/lib/i18n/ru";
import { LANG_NAME, levelName, skillLevel } from "@/lib/languages";
import { scoreProfile } from "@/lib/scoring/strength";
import type { Profile } from "@/lib/types";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Ring } from "~/ui/Ring";
import { Floating } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { cname } from "./countryNames";
import { QIcon } from "./icons";
import { Ask, Rise } from "./kit";
import { LEVELS, STEPS, budgetText, comma, gradeLabel, mergeAnswers, profileMajors, stepError, type Contact, type StepKey } from "./model";

// Последний экран: лис парит среди звёздочек, предварительная сила профиля и все ответы — каждый можно поправить.

const at = (k: StepKey) => STEPS.findIndex((s) => s.key === k);
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

export function Summary({ p, c, consent, base, onEdit }: { p: Profile; c: Contact; consent: boolean; base: Profile | undefined; onEdit: (k: number) => void }) {
  const strength = useMemo(() => {
    try { return scoreProfile(mergeAnswers(p, base)); } catch { return null; }
  }, [p, base]);
  const rows = useMemo(() => {
    const langs = p.languages ?? [];
    const level = LEVELS.find((l) => l.v === p.bestAchievementLevel)?.label ?? "";
    const text = p.achievementsText.trim();
    const majors = profileMajors(p).map((m) => ru.majors[m]).join(", ");
    const extra = [p.majorOther?.trim() ? `своё: ${p.majorOther.trim()}` : "", p.minor?.trim() ? `минор: ${p.minor.trim()}` : ""].filter(Boolean).join("; ");
    const list: { k: StepKey; label: string; value: string }[] = [
      { k: "grade", label: "Класс", value: gradeLabel(p.grade) },
      { k: "city", label: "Город", value: p.city.trim() || "—" },
      { k: "gpa", label: "Средний балл", value: p.gpa == null ? "—" : `${comma(p.gpa)} из ${p.gpaScale}` },
      { k: "ielts", label: "IELTS", value: p.ielts == null ? "ещё не сдавал(а)" : comma(p.ielts) },
      { k: "langs", label: "Другие языки", value: langs.length ? langs.map((s) => `${LANG_NAME[s.lang]} ${levelName(skillLevel(s))}`).join(", ") : "не указаны" },
      { k: "sat", label: "SAT", value: p.sat == null ? "ещё не сдавал(а)" : String(p.sat) },
      { k: "achievements", label: "Достижения", value: text ? `${level} · ${short(text, 70)}` : level },
      { k: "activities", label: "Активности", value: `${p.activitiesCount}${p.ledSomething ? " · вёл(а) проект или команду" : ""}` },
      { k: "countries", label: "Страны", value: p.targetCountries.map(cname).join(", ") || "—" },
      { k: "majors", label: "Направления", value: extra ? `${majors}; ${extra}` : majors },
      { k: "budget", label: "Бюджет в год", value: budgetText(p.budgetUsd) },
      { k: "contact", label: "Контакты", value: [c.fullName.trim(), c.phone.trim(), c.email.trim()].filter(Boolean).join(" · ") || "—" },
    ];
    return list.map((r) => ({ ...r, bad: stepError(r.k, p, c, consent) != null }));
  }, [p, c, consent]);

  return (
    <View style={{ gap: 22 }}>
      <Hero />
      <Ask section="Проверка" a="Всё " em="готово" b="!" hint="Проверь ответы — любой можно поправить. После сохранения посчитаем силу профиля, подбор вузов и план." />
      {strength && (
        <Rise i={3}>
          <Card enamel="navy" style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Ring value={strength.score} size={104} stroke={9} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.badge}><Txt v="tiny" color="white">Сила профиля</Txt></View>
              <Txt v="title" color="white">Предварительно, по этим ответам</Txt>
              <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }}>Это сила профиля, а не шанс поступления.</Txt>
            </View>
          </Card>
        </Rise>
      )}
      <Rise i={4}>
        <Card style={{ paddingVertical: 4, paddingHorizontal: 0 }}>
          {rows.map((r, idx) => (
            <Animated.View key={r.k} entering={FadeInDown.delay(320 + idx * 40).duration(360)}>
              <Row label={r.label} value={r.value} bad={r.bad} last={idx === rows.length - 1} onPress={() => onEdit(at(r.k))} />
            </Animated.View>
          ))}
        </Card>
      </Rise>
    </View>
  );
}

function Row({ label, value, bad, last, onPress }: { label: string; value: string; bad: boolean; last: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress}
      scale={0.98}
      haptic="select"
      accessibilityRole="button"
      accessibilityLabel={`Изменить: ${label}. Сейчас: ${value}`}
      style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="tiny" style={{ color: bad ? t.bad : t.faint }}>{bad ? `${label} · нужно поправить` : label}</Txt>
        <Txt v="title" style={{ fontSize: 15 }} numberOfLines={3}>{value}</Txt>
      </View>
      <View style={[styles.edit, { backgroundColor: t.fill }]}>
        <QIcon name="pencil" size={16} color={bad ? t.bad : t.accent} />
      </View>
    </Press>
  );
}

/** Лис над облачком в россыпи мерцающих звёздочек. */
function Hero() {
  const { t } = useTheme();
  const stars = [
    { x: 16, y: 26, s: 18, c: t.gold, d: 0 },
    { x: 58, y: 118, s: 12, c: t.accent, d: 500 },
    { x: 232, y: 20, s: 14, c: t.acc, d: 250 },
    { x: 262, y: 104, s: 20, c: t.gold, d: 800 },
    { x: 196, y: 160, s: 10, c: t.accent, d: 1100 },
    { x: 34, y: 176, s: 9, c: t.acc, d: 1400 },
  ];
  return (
    <View style={styles.hero} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.heroBox}>
        <View style={[styles.glow, { backgroundColor: t.glow }]} />
        {stars.map((s, i) => <Twinkle key={i} {...s} />)}
        <Animated.View entering={ZoomIn.springify().damping(12).delay(120)} style={styles.fox}>
          <Floating source={require("../../../assets/renders/fox.webp")} w={150} h={174} amp={8} />
        </Animated.View>
      </View>
    </View>
  );
}

function Twinkle({ x, y, s, c, d }: { x: number; y: number; s: number; c: string; d: number }) {
  const o = useSharedValue(0);
  useEffect(() => {
    o.value = withDelay(d, withRepeat(withSequence(withTiming(1, { duration: 650 }), withTiming(0.25, { duration: 950 })), -1, false));
  }, [o, d]);
  const a = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: 0.6 + o.value * 0.5 }, { rotate: `${o.value * 25}deg` }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: x, top: y }, a]}>
      <QIcon name="star" size={s} color={c} fill={c} width={0.5} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", marginTop: -4, marginBottom: -10 },
  heroBox: { width: 300, height: 200, alignItems: "center", justifyContent: "center" },
  glow: { position: "absolute", width: 170, height: 170, borderRadius: 85, opacity: 0.45 },
  fox: { alignItems: "center" },
  badge: { alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.16)", borderRadius: 9, paddingHorizontal: 9, paddingVertical: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 18, paddingVertical: 10 },
  edit: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
