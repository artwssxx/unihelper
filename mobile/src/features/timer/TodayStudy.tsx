import { router, type Href } from "expo-router";
import { StyleSheet, View } from "react-native";
import { clock, elapsedMs, fmtMinutes, isWaiting, liveMinutes, remainingMs, studyStats } from "@/lib/studyTimer";
import { tr, trf, useLang } from "~/i18n";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { sessionsOf, useStudyTimer } from "./store";

/** Строка на главной (как TodayStudy сайта): сколько сегодня учился по таймеру или идущий таймер — переход на /timer. */
export function TodayStudy() {
  const { t } = useTheme();
  const lang = useLang();
  const { me } = useData();
  const { state, ready, now } = useStudyTimer(undefined, true);
  if (!me || !ready) return null;
  const st = studyStats(sessionsOf(me.data), now, state ? { subject: state.subject, min: liveMinutes(state, now) } : null);
  const running = state && !isWaiting(state);
  const text = running
    ? `${tr(state.phase === "break" ? "Перерыв" : "Таймер идёт", lang)} · ${clock(state.mode === "pomodoro" ? remainingMs(state, now) : elapsedMs(state, now))}${state.runningSince == null ? ` · ${tr("пауза", lang)}` : ""}`
    : st.today
      ? `${trf("Сегодня учёба: #", tr(fmtMinutes(st.today), lang))}${st.streak > 1 ? ` · ${trf("серия # дн.", st.streak)}` : ""}`
      : tr("Засеки, сколько учишься сегодня", lang);
  return (
    <Press onPress={() => router.push("/timer" as Href)} haptic="select" scale={0.97} accessibilityRole="button" style={[styles.pill, { backgroundColor: t.surface, borderColor: t.line2 }]}>
      <View style={[styles.icon, { backgroundColor: running ? t.infoBg : t.fill }]}>
        <Icon name="clock" size={17} color={running ? t.accent : t.muted} />
      </View>
      <Txt v="small" noTranslate numberOfLines={1} style={{ flex: 1, fontVariant: ["tabular-nums"] }}>{text}</Txt>
      <Icon name="chevron" size={16} color={t.faint} />
    </Press>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderRadius: 999, borderWidth: 1, paddingLeft: 7, paddingRight: 14 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
