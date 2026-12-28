import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withTiming, Easing } from "react-native-reanimated";
import { buildRoadmap, effectiveStatus, monthLabel } from "@/lib/roadmap";
import { LEVEL_NAMES, scoreProfile } from "@/lib/scoring/strength";
import { evaluateProgram } from "@/lib/scoring/fit";
import { SITE } from "~/lib/config";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { ProgramRow } from "~/ui/ProgramRow";
import { Ring } from "~/ui/Ring";
import { Screen } from "~/ui/Screen";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";

const AXIS: Record<string, string> = { academics: "Учёба", tests: "Тесты", activities: "Активности", leadership: "Лидерство", essays: "Эссе" };

function greeting(d = new Date()) {
  const h = Number(new Intl.DateTimeFormat("ru-RU", { hour: "numeric", hour12: false, timeZone: "Asia/Tashkent" }).format(d));
  return h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
}
const today = () => new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Tashkent" }).format(new Date());

export default function Home() {
  const { t } = useTheme();
  const { me, content, loading } = useData();
  const profile = me?.data.profile;
  const strength = useMemo(() => (profile ? scoreProfile(profile) : null), [profile]);
  const name = (me?.data.contact?.fullName || me?.user.name || "").split(" ")[0];
  const steps = useMemo(() => {
    if (!profile || !content) return [];
    const done = me?.data.roadmap ?? {};
    return buildRoadmap(profile, me?.data.myPrograms ?? [], new Date(), content.programs)
      .map((it) => ({ it, st: effectiveStatus(it, done[it.id]) }))
      .filter((x) => x.st !== "done")
      .slice(0, 3);
  }, [profile, content, me]);
  const mine = useMemo(() => {
    if (!profile || !content) return [];
    const ids = new Set(me?.data.myPrograms ?? []);
    return content.programs.filter((p) => ids.has(p.id)).slice(0, 4).map((p) => ({ program: p, fit: evaluateProgram(profile, p) }));
  }, [profile, content, me]);

  return (
    <Screen onRefresh={refresh} refreshing={loading && !!me}>
      <Animated.View entering={FadeInDown.duration(500)} style={{ gap: 4 }}>
        <Txt v="eyebrow">{today()}</Txt>
        <Txt v="h1">{greeting()}{name ? `, ${name}` : ""}!</Txt>
      </Animated.View>

      {!me ? (
        <Card style={{ gap: 12 }}><Skeleton h={22} w="60%" /><Skeleton h={120} r={20} /><Skeleton h={14} w="80%" /></Card>
      ) : !profile ? (
        <Animated.View entering={FadeInDown.delay(100).duration(500)}>
          <Card enamel="navy" style={{ gap: 12 }}>
            <Txt v="h3" color="white">Заполни анкету — 3 минуты</Txt>
            <Txt style={{ color: "rgba(255,255,255,0.78)" }}>По ней считаются сила профиля, подбор вузов и план. Анкета откроется на сайте, данные сразу появятся здесь.</Txt>
            <Button title="Заполнить анкету" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/quiz`).then(refresh)} />
          </Card>
        </Animated.View>
      ) : (
        <Animated.View entering={FadeInDown.delay(80).duration(550)}>
          <StrengthCard score={strength?.score ?? null} level={strength?.overall ?? 0} axes={strength?.axes ?? []} tip={strength?.tips[0]} />
        </Animated.View>
      )}

      {steps.length > 0 && (
        <Animated.View entering={FadeInDown.delay(180).duration(550)} style={{ gap: 10 }}>
          <Txt v="h3">Следующие шаги</Txt>
          {steps.map(({ it, st }, i) => (
            <Animated.View key={it.id} entering={FadeInDown.delay(240 + i * 70).duration(450)}>
              <Card style={styles.step}>
                <View style={[styles.stepDot, { borderColor: st === "doing" ? t.acc : t.line2, backgroundColor: st === "doing" ? t.warnBg : "transparent" }]} />
                <View style={{ flex: 1 }}>
                  <Txt v="title">{it.title}</Txt>
                  <Txt v="small" color="faint" style={{ marginTop: 2 }}>срок — {monthLabel(it.due)}{it.estimated ? " · ориентировочно" : ""}</Txt>
                </View>
              </Card>
            </Animated.View>
          ))}
        </Animated.View>
      )}

      {profile && (
        <Animated.View entering={FadeInDown.delay(260).duration(550)} style={{ gap: 10 }}>
          <View style={styles.rowHead}>
            <Txt v="h3">Мои программы</Txt>
            <Press onPress={() => router.push("/programs")} haptic="select"><Txt v="small" color="accent">Подобрать ещё</Txt></Press>
          </View>
          {mine.length ? mine.map((m) => <ProgramRow key={m.program.id} program={m.program} fit={m.fit} />) : (
            <Card><Txt color="muted">Пока пусто. Открой «Вузы» и добавь программы, которые тебе интересны.</Txt></Card>
          )}
        </Animated.View>
      )}
    </Screen>
  );
}

function StrengthCard({ score, level, axes, tip }: { score: number | null; level: number; axes: { axis: string; points: number | null; level: number | null }[]; tip?: string }) {
  return (
    <Card enamel="navy" style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
        <Ring value={score} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.badge}><Txt v="tiny" style={{ color: "#14214d" }}>Сила профиля</Txt></View>
          <Txt v="h3" color="white">{LEVEL_NAMES[level] ? LEVEL_NAMES[level][0].toUpperCase() + LEVEL_NAMES[level].slice(1) : ""}</Txt>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>Это сила профиля, а не шанс поступления.</Txt>
        </View>
      </View>
      <View style={{ gap: 9 }}>
        {axes.map((a, i) => <Axis key={a.axis} label={AXIS[a.axis] ?? a.axis} points={a.points} delay={300 + i * 90} />)}
      </View>
      {tip ? <View style={styles.tip}><Icon name="spark" size={16} color="#ffb38a" /><Txt v="small" style={{ color: "rgba(255,255,255,0.86)", flex: 1 }}>{tip}</Txt></View> : null}
    </Card>
  );
}

function Axis({ label, points, delay }: { label: string; points: number | null; delay: number }) {
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(delay, withTiming(points ?? 0, { duration: 900, easing: Easing.out(Easing.cubic) })); }, [points, delay, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Txt v="tiny" style={{ color: "rgba(255,255,255,0.85)" }}>{label}</Txt>
        <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)" }}>{points == null ? "не оценено" : Math.round(points)}</Txt>
      </View>
      <View style={styles.track}><Animated.View style={[styles.fill, a]} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  badge: { alignSelf: "flex-start", backgroundColor: "#ffffff", borderRadius: 9, paddingHorizontal: 9, paddingVertical: 3 },
  tip: { flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, padding: 12 },
  track: { height: 6, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.14)", marginTop: 5, overflow: "hidden" },
  fill: { height: 6, borderRadius: 4, backgroundColor: "#ffffff" },
});
