import { ScrollView, StyleSheet, Switch, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { InterviewKind, InterviewLang } from "@/lib/interview";
import { INTERVIEW_KINDS, KIND_LABEL, KIND_LANGS, LANG_LABEL } from "@/lib/interviewBank";
import type { InterviewAttempt } from "@/lib/interviewHistory";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "~/features/mocks/glyphs";
import { Fact, RoundButton } from "~/features/mocks/ui";
import { SGlyph } from "~/features/speaking/glyphs";
import { InterviewProgress } from "./Result";

const FOX = require("../../../assets/renders/fox.webp");

const KIND_SUB: Record<InterviewKind, string> = {
  uni: "Разговор с выпускником или приёмной комиссией: о тебе, интересах и выборе вуза.",
  gks: "Мотивация, план учёбы, корейский язык и вклад после учёбы.",
  scholarship: "Комиссия: мотивация, достижения, планы и польза для Узбекистана.",
  local: "Собеседование в вуз Узбекистана — на русском, узбекском или английском.",
};

const RULES: { glyph: GlyphName; text: string }[] = [
  { glyph: "timer", text: "На ответ — до 2 минут. Отвечай как на настоящем собеседовании: прямой ответ, пример из жизни, вывод." },
  { glyph: "lock", text: "Запись уходит только на распознавание речи и нигде не сохраняется. В истории остаются только баллы." },
  { glyph: "spark", text: "ИИ не пишет ответы за тебя: он отмечает, что уже получилось, и даёт план, как построить ответ сильнее." },
];

/** Перед стартом: тип интервью, язык, под что подстроены вопросы, голос интервьюера и динамика прошлых попыток. */
export function InterviewIntro(props: {
  kind: InterviewKind; suggested: InterviewKind; hasList: boolean; onKind: (k: InterviewKind) => void;
  lang: InterviewLang; onLang: (l: InterviewLang) => void; target: string[];
  voiceOn: boolean; voiceOk: boolean; setVoiceOn: (v: boolean) => void;
  micError: string | null; history: InterviewAttempt[];
  onStart: (typed: boolean) => void; onBack: () => void; onList: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { kind } = props;
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: 24, gap: 18 }} showsVerticalScrollIndicator={false}>
        <RoundButton glyph="back" label="Назад" onPress={props.onBack} />
        <View>
          <Animated.View entering={FadeInDown.duration(520)} style={{ gap: 8, maxWidth: 300 }}>
            <Txt v="eyebrow">Голосом или текстом · 15–20 минут</Txt>
            <Txt v="h1">Симулятор{"\n"}<Txt v="h1" serif style={{ color: t.acc, fontSize: 44, lineHeight: 46 }}>интервью</Txt></Txt>
            <Txt color="muted">Тренировка собеседования с вузом или стипендией: 7 вопросов, после ответа интервьюер может задать уточняющий. В конце — оценка по критериям и план, как построить ответы сильнее.</Txt>
          </Animated.View>
          <View style={styles.fox} pointerEvents="none"><Floating source={FOX} w={104} h={104} amp={7} /></View>
        </View>

        <View style={{ gap: 10 }}>
          <Txt v="h3">Какое интервью</Txt>
          {INTERVIEW_KINDS.map((k, i) => {
            const on = k === kind;
            return (
              <Animated.View key={k} entering={FadeInDown.delay(100 + i * 60).duration(420)}>
                <Press onPress={() => props.onKind(k)} haptic="select" scale={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.kind, { borderColor: on ? t.blue : t.line, backgroundColor: on ? t.infoBg : t.surface }]}>
                  <View style={[styles.radio, { borderColor: on ? t.blue : t.line2 }]}>{on ? <View style={[styles.dot, { backgroundColor: t.blue }]} /> : null}</View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Txt v="title">{KIND_LABEL[k]}</Txt>
                      {k === props.suggested && props.hasList ? <Fact text="по твоему списку" tone="accent" /> : null}
                    </View>
                    <Txt v="small" color="muted">{KIND_SUB[k]}</Txt>
                  </View>
                </Press>
              </Animated.View>
            );
          })}
        </View>

        {KIND_LANGS[kind].length > 1 ? (
          <View style={{ gap: 8 }}>
            <Txt v="eyebrow">Язык интервью</Txt>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {KIND_LANGS[kind].map((l) => {
                const on = l === props.lang;
                return (
                  <Press key={l} onPress={() => props.onLang(l)} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.chip, { borderColor: on ? t.blue : t.line2, backgroundColor: on ? t.blue : "transparent" }]}>
                    <Txt v="small" noTranslate style={{ color: on ? "#ffffff" : t.ink }}>{LANG_LABEL[l]}</Txt>
                  </Press>
                );
              })}
            </View>
          </View>
        ) : null}

        {props.target.length ? (
          <View style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Glyph name="target" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>Вопросы подстроены под тебя: <Txt v="small" noTranslate style={{ color: t.ink, fontWeight: "700" }}>{props.target.join(" · ")}</Txt></Txt>
          </View>
        ) : (
          <Press onPress={props.onList} scale={0.98} style={[styles.note, { backgroundColor: t.fill }]}>
            <Glyph name="target" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1 }}>Добавь направление в анкете и вузы в «Мой список» — вопросы будут про твой выбор.</Txt>
            <Icon name="chevron" size={16} color={t.faint} />
          </Press>
        )}

        <View style={{ gap: 10 }}>
          {RULES.map((r) => (
            <View key={r.text} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Glyph name={r.glyph} size={17} color={t.accent} />
              <Txt v="small" color="muted" style={{ flex: 1 }}>{r.text}</Txt>
            </View>
          ))}
        </View>

        <View style={[styles.voice, { backgroundColor: t.surface, borderColor: t.line }]}>
          <SGlyph name="speaker" size={20} color={t.accent} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="title">Интервьюер читает вопросы вслух</Txt>
            {!props.voiceOk ? <Txt v="small" color="faint">В телефоне нет голоса для выбранного языка — вопросы будут только текстом.</Txt> : null}
          </View>
          <Switch value={props.voiceOn && props.voiceOk} disabled={!props.voiceOk} onValueChange={props.setVoiceOn} trackColor={{ true: t.blue, false: t.line2 }} thumbColor="#ffffff" accessibilityLabel="Интервьюер читает вопросы вслух" />
        </View>

        {props.micError ? (
          <View style={[styles.note, { backgroundColor: t.badBg }]}>
            <Glyph name="xCircle" size={18} color={t.bad} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{props.micError}</Txt>
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          <Button title="Начать голосом" onPress={() => props.onStart(false)} icon={<SGlyph name="mic" size={19} color={t.onCta} />} />
          <Button title="Отвечать текстом" kind="ghost" onPress={() => props.onStart(true)} icon={<SGlyph name="keyboard" size={19} color={t.ink} />} />
        </View>

        <InterviewProgress list={props.history} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fox: { position: "absolute", right: -6, top: -4 },
  kind: { flexDirection: "row", gap: 12, alignItems: "flex-start", borderWidth: 1.5, borderRadius: 18, padding: 14 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chip: { minHeight: 40, borderRadius: 999, borderWidth: 1, paddingHorizontal: 16, justifyContent: "center" },
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
  voice: { flexDirection: "row", gap: 12, alignItems: "center", borderRadius: 18, borderWidth: 1, padding: 14 },
});
