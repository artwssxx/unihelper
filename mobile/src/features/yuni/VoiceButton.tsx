import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation } from "react-native-reanimated";
import Svg, { Path, Rect } from "react-native-svg";
import { api } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { tr } from "~/i18n";

const MAX_SEC = 60;

/** Вопрос голосом: нажми — говори — нажми ещё раз. Запись уходит на распознавание (/api/chat/transcribe) и нигде не хранится. */
export function VoiceButton({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
  const { t } = useTheme();
  const rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const st = useAudioRecorderState(rec, 250);
  const [busy, setBusy] = useState(false);
  const pulse = useSharedValue(0);
  const stopping = useRef(false);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.5 }], opacity: 0.5 - pulse.value * 0.5 }));

  useEffect(() => {
    if (st.isRecording) pulse.set(withRepeat(withTiming(1, { duration: 900 }), -1, false));
    else { cancelAnimation(pulse); pulse.set(0); }
  }, [st.isRecording, pulse]);

  const start = async () => {
    const p = await AudioModule.requestRecordingPermissionsAsync();
    if (!p.granted) { Alert.alert(tr("Нужен микрофон"), tr("Разреши UniHelper доступ к микрофону в настройках телефона, чтобы задавать вопросы голосом.")); return; }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await rec.prepareToRecordAsync();
    rec.record();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    try {
      await rec.stop();
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const uri = rec.uri;
      if (!uri) return;
      setBusy(true);
      const buf = await (await fetch(uri)).arrayBuffer();
      const r = await api("/api/chat/transcribe", { method: "POST", headers: { "content-type": "audio/mp4" }, body: buf });
      const j = (await r.json().catch(() => ({}))) as { text?: string; error?: string };
      if (r.status === 429) Alert.alert(tr("Лимит на сегодня"), tr("Голосовых вопросов на сегодня больше нельзя — напиши вопрос текстом."));
      else if (!r.ok) Alert.alert(tr("Не расслышали"), tr("Не получилось распознать запись. Попробуй ещё раз или напиши текстом."));
      else if (j.text?.trim()) onText(j.text.trim());
      else Alert.alert(tr("Тишина"), tr("В записи не слышно речи. Говори чуть громче и ближе к телефону."));
    } catch {
      Alert.alert(tr("Не получилось"), tr("Проверь интернет и попробуй ещё раз."));
    } finally {
      setBusy(false);
      stopping.current = false;
    }
  };

  // Больше минуты не пишем — останавливаем сами.
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- остановка записи по таймеру — внешний процесс
  useEffect(() => { if (st.isRecording && st.durationMillis >= MAX_SEC * 1000) stop(); }, [st.durationMillis]);

  if (busy) return <View style={styles.btn}><ActivityIndicator color={t.accent} /></View>;
  const on = st.isRecording;
  return (
    <View style={styles.wrap}>
      {on && <Txt v="tiny" style={{ color: t.bad, marginRight: 4 }}>{Math.floor(st.durationMillis / 1000)} с</Txt>}
      <Press onPress={on ? stop : start} haptic={false} disabled={disabled && !on} style={styles.btn} accessibilityLabel={on ? "Остановить запись" : "Спросить голосом"}>
        {on && <Animated.View style={[StyleSheet.absoluteFill, styles.ring, { backgroundColor: t.bad }, ring]} />}
        <View style={[styles.core, { backgroundColor: on ? t.bad : t.fill }]}>
          <Svg width={20} height={20} viewBox="0 0 24 24">
            {on ? <Rect x={7} y={7} width={10} height={10} rx={2} fill="#fff" /> : (
              <>
                <Rect x={9} y={3} width={6} height={11} rx={3} stroke={t.ink} strokeWidth={1.9} fill="none" />
                <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" stroke={t.ink} strokeWidth={1.9} fill="none" strokeLinecap="round" />
              </>
            )}
          </Svg>
        </View>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center" },
  btn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  ring: { borderRadius: 20 },
  core: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
