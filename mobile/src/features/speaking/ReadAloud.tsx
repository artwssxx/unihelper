import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { AppState, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { READ_ALOUD_SEC, type ReadAloud } from "@/lib/mocks/bank/ieltsSpeaking";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import type { Take, useRecorder } from "./audio";
import { SGlyph } from "./glyphs";
import { MicButton, Wave, fmtSec } from "./kit";

// Чтение вслух (не часть IELTS): известный текст с трудными звуками — по распознанному видно, какие слова звучат
// непонятно. Так оценка произношения точнее (lib/pronunciation.ts). До 45 секунд, можно пропустить.

export function ReadStep({ r, rec, onDone, onSkip, onExit }: { r: ReadAloud; rec: ReturnType<typeof useRecorder>; onDone: (t: Take | null) => void; onSkip: () => void; onExit: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState(false);
  const t0 = useRef(0);
  const stopping = useRef(false);

  async function start() {
    setErr(false);
    try {
      await rec.start();
      t0.current = Date.now();
      setElapsed(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {
      setErr(true);
    }
  }
  async function stop() {
    if (stopping.current) return;
    stopping.current = true;
    onDone(await rec.stop());
  }

  useEffect(() => {
    if (!rec.recording) return;
    const id = setInterval(() => {
      const s = (Date.now() - t0.current) / 1000;
      setElapsed(s);
      if (s >= READ_ALOUD_SEC) { clearInterval(id); stop(); }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- таймер записи
  }, [rec.recording]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active" && rec.recording) stop(); });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- остановка записи при сворачивании
  }, [rec.recording]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: ins.top + 6, paddingHorizontal: 16 }}>
        <View style={styles.head}>
          <Press onPress={onExit} haptic="select" accessibilityLabel="Выйти из мока" style={[styles.round, { backgroundColor: t.fill }]}>
            <Glyph name="close" size={19} color={t.muted} />
          </Press>
          <View style={{ flex: 1 }}>
            <Txt v="eyebrow">Произношение · чтение вслух</Txt>
            <Txt v="tiny" color="faint">Последний шаг — не часть IELTS</Txt>
          </View>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(420)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={[styles.icon, { backgroundColor: t.infoBg }]}><SGlyph name="read" size={24} color={t.accent} /></View>
          <Txt color="muted" style={{ flex: 1 }}>Прочитай текст вслух в обычном темпе. Мы сравним распознанное с оригиналом и покажем слова, которые звучат непонятно.</Txt>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(100).duration(420)} style={[styles.text, { backgroundColor: t.surface, borderColor: rec.recording ? t.bad : t.line }]}>
          <Txt noTranslate style={styles.read}>{r.text}</Txt>
        </Animated.View>
        {rec.recording ? (
          <Animated.View entering={FadeInUp.duration(300)} style={{ alignItems: "center", gap: 8 }}>
            <Wave levels={rec.levels} color={t.bad} height={44} />
            <Txt style={{ fontFamily: FONT.heavy, fontSize: 20, color: t.ink, fontVariant: ["tabular-nums"] }}>{`${fmtSec(elapsed)} из ${fmtSec(READ_ALOUD_SEC)}`}</Txt>
          </Animated.View>
        ) : null}
        {err ? <Txt v="small" style={{ color: t.warn }}>Не удалось включить микрофон. Можно пропустить этот шаг — произношение оценим по записи Part 2.</Txt> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 18, paddingBottom: Math.max(ins.bottom, 12) + 8, paddingTop: 6, alignItems: "center", gap: 10 }}>
        {rec.recording ? (
          <>
            <MicButton on onPress={stop} label="Закончить чтение" />
            <Txt v="small" color="muted">Закончить чтение</Txt>
          </>
        ) : (
          <View style={{ alignSelf: "stretch", gap: 10 }}>
            <Button title="Начать чтение" onPress={start} icon={<SGlyph name="mic" size={19} color={t.onCta} />} />
            <Button title="Пропустить" kind="ghost" onPress={onSkip} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  text: { borderRadius: 22, borderWidth: 1.5, padding: 18 },
  read: { fontFamily: FONT.semi, fontSize: 19, lineHeight: 30 },
});
