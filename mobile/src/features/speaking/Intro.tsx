import { ScrollView, StyleSheet, Switch, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SpeakingAttempt } from "@/lib/speakingHistory";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { RoundButton } from "~/features/mocks/ui";
import { SGlyph, type SpGlyph } from "./glyphs";
import { SpeakingProgress } from "./Progress";

const FOX = require("../../../assets/renders/fox.webp");

const PARTS: { n: string; title: string; text: string; glyph: SpGlyph }[] = [
  { n: "1", title: "Вопросы о тебе", text: "Дом, учёба, свободное время — 4–5 минут коротких ответов.", glyph: "speaker" },
  { n: "2", title: "Карточка", text: "Минута на подготовку с заметками, потом до двух минут речи.", glyph: "notes" },
  { n: "3", title: "Обсуждение", text: "Вопросы глубже по теме карточки: мнение, причины, примеры.", glyph: "target" },
  { n: "+", title: "Чтение вслух", text: "45 секунд текста с трудными звуками — так оценка произношения точнее.", glyph: "read" },
];

/** Перед стартом: как устроен мок, что происходит с записью, голос экзаменатора, динамика прошлых попыток. */
export function SpeakingIntro({ voiceOn, setVoiceOn, micError, busy, history, onStart, onBack, note }: {
  voiceOn: boolean; setVoiceOn: (v: boolean) => void; micError: string | null; busy: boolean; history: SpeakingAttempt[];
  onStart: (typed: boolean) => void; onBack: () => void;
  /** Последняя секция полного IELTS. */
  note?: string | null;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: 24, gap: 18 }} showsVerticalScrollIndicator={false}>
        <RoundButton glyph="back" label="Назад" onPress={onBack} />
        {note ? (
          <View style={[styles.note, { backgroundColor: t.infoBg }]}>
            <SGlyph name="target" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{note}</Txt>
          </View>
        ) : null}
        <View>
          <Animated.View entering={FadeInDown.duration(520)} style={{ gap: 8, maxWidth: 300 }}>
            <Txt v="eyebrow">Голосом · около 12 минут</Txt>
            <Txt v="h1">IELTS{"\n"}<Txt v="h1" serif style={{ color: t.acc, fontSize: 44, lineHeight: 46 }}>Speaking</Txt></Txt>
            <Txt color="muted">Как на экзамене: экзаменатор задаёт вопросы вслух, ты отвечаешь в микрофон. Оценка по 4 критериям IELTS — примерная.</Txt>
          </Animated.View>
          <View style={styles.fox} pointerEvents="none"><Floating source={FOX} w={118} h={118} amp={7} /></View>
        </View>

        <View style={{ gap: 8 }}>
          {PARTS.map((p, i) => (
            <Animated.View key={p.n} entering={FadeInDown.delay(120 + i * 70).duration(420)} style={[styles.part, { backgroundColor: t.surface, borderColor: t.line }]}>
              <View style={[styles.num, { backgroundColor: p.n === "+" ? t.infoBg : t.fill }]}>
                <Txt v="title" style={{ color: p.n === "+" ? t.accent : t.acc }}>{p.n === "+" ? "+" : `P${p.n}`}</Txt>
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Txt v="title">{p.title}</Txt>
                <Txt v="small" color="muted">{p.text}</Txt>
              </View>
              <SGlyph name={p.glyph} size={18} color={t.faint} />
            </Animated.View>
          ))}
        </View>

        <View style={[styles.note, { backgroundColor: t.infoBg }]}>
          <SGlyph name="shield" size={18} color={t.accent} />
          <Txt v="small" style={{ flex: 1, color: t.ink }}>Запись уходит только на распознавание речи и оценку произношения и сразу удаляется с телефона. В истории остаются только баллы.</Txt>
        </View>

        <Press onPress={() => setVoiceOn(!voiceOn)} haptic="select" scale={0.99} accessibilityRole="switch" accessibilityState={{ checked: voiceOn }} style={[styles.switch, { backgroundColor: t.surface, borderColor: t.line }]}>
          <SGlyph name="speaker" size={20} color={t.accent} />
          <View style={{ flex: 1 }}>
            <Txt v="title">Экзаменатор читает вопросы вслух</Txt>
            <Txt v="tiny" color="faint">Голос телефона, британский английский, если он есть</Txt>
          </View>
          <Switch value={voiceOn} onValueChange={setVoiceOn} trackColor={{ true: t.blue, false: t.line2 }} thumbColor="#ffffff" />
        </Press>

        <Txt v="small" color="faint">Нужен тихий угол. Говори как с экзаменатором: развёрнуто, с примерами. ИИ оценивает до 5 попыток в день, дальше — оценка по правилам.</Txt>

        {micError ? (
          <View style={[styles.note, { backgroundColor: t.badBg }]}>
            <SGlyph name="mic" size={18} color={t.bad} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{micError}</Txt>
          </View>
        ) : null}

        <SpeakingProgress list={history} />
      </ScrollView>
      <View style={{ paddingHorizontal: 18, paddingBottom: Math.max(ins.bottom, 12) + 8, paddingTop: 8, gap: 10 }}>
        <Button title="Начать голосом" loading={busy} onPress={() => onStart(false)} icon={<SGlyph name="mic" size={19} color={t.onCta} />} />
        <Button title="Отвечать текстом" kind="ghost" onPress={() => onStart(true)} icon={<SGlyph name="keyboard" size={19} color={t.ink} />} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fox: { position: "absolute", right: -6, top: 4 },
  part: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, padding: 12 },
  num: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
  switch: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
});
