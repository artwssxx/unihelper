import { useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { InterviewItem } from "@/lib/interview";
import { TOPIC_LABEL } from "@/lib/interviewBank";
import { tr, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import { SGlyph } from "~/features/speaking/glyphs";
import { fmtSec } from "~/features/speaking/kit";
import type { Ans } from "./api";

// «Твои ответы»: распознанный текст. Не распознался или в записи тишина — вписать текстом (как у сайта). Потом — оценка.

export function InterviewReview({ items, answers, busy, error, onFix, onEvaluate, onExit }: {
  items: InterviewItem[]; answers: Record<string, Ans>; busy: boolean; error: string | null;
  onFix: (qid: string, text: string) => void; onEvaluate: () => void; onExit: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const pending = items.filter((x) => answers[x.id]?.status === "processing").length;
  const failed = items.filter((x) => answers[x.id]?.status === "error").length;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 10, paddingHorizontal: 18, paddingBottom: 20, gap: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Press onPress={onExit} haptic="select" accessibilityLabel="Выйти из интервью" style={[styles.round, { backgroundColor: t.fill }]}>
          <Glyph name="close" size={19} color={t.muted} />
        </Press>
        <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 4, marginTop: 6 }}>
          <Txt v="eyebrow">Симулятор интервью</Txt>
          <Txt v="h1">Твои ответы</Txt>
          <Txt color="muted">{pending ? `Распознаём речь: осталось ${pending}.` : "Проверь, что ответы распознаны, и получи оценку."}</Txt>
        </Animated.View>
        {items.map((x, i) => {
          const a = answers[x.id];
          return (
            <Animated.View key={x.id} entering={FadeInDown.delay(60 + i * 30).duration(360)} style={[styles.item, { backgroundColor: t.surface, borderColor: a?.status === "error" ? t.warn : t.line }]}>
              <View style={styles.head}>
                <Txt v="eyebrow" style={{ flex: 1 }}>{x.followUp ? "Уточняющий вопрос" : TOPIC_LABEL[x.topic]}</Txt>
                {a?.status === "done" && !a.typed && a.durationSec ? <Txt v="tiny" color="faint">{fmtSec(a.durationSec)}</Txt> : null}
                {a?.status === "done" && a.typed ? <SGlyph name="keyboard" size={15} color={t.faint} /> : null}
              </View>
              <Txt v="title" noTranslate>{x.text}</Txt>
              {!a ? <Txt v="small" color="muted">Нет ответа</Txt>
                : a.status === "processing" ? <Processing />
                : a.status === "error" || !a.transcript.trim() ? <TypeInstead failed={a.status === "error"} onSave={(text) => onFix(x.id, text)} />
                : <Txt v="small" color="muted" noTranslate>{a.transcript}</Txt>}
            </Animated.View>
          );
        })}
        {failed ? <Txt v="small" color="muted">Не все ответы удалось распознать — впиши их текстом или оцени остальные.</Txt> : null}
        {error ? (
          <View style={[styles.err, { backgroundColor: t.badBg }]}>
            <Glyph name="xCircle" size={18} color={t.bad} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{error}</Txt>
          </View>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 18, paddingBottom: Math.max(ins.bottom, 12) + 8, paddingTop: 8 }}>
        <Button title={busy ? "Оцениваем…" : pending ? "Ждём распознавания…" : "Получить оценку"} loading={busy} disabled={pending > 0} onPress={onEvaluate} icon={<SGlyph name="spark" size={18} color={t.onCta} />} />
      </View>
    </View>
  );
}

function Processing() {
  return (
    <View style={{ gap: 6, paddingTop: 2 }}>
      <Skeleton h={12} w="92%" />
      <Skeleton h={12} w="70%" />
      <Txt v="tiny" color="faint">Распознаём…</Txt>
    </View>
  );
}

function TypeInstead({ failed, onSave }: { failed: boolean; onSave: (t: string) => void }) {
  const { t } = useTheme();
  const ui = useLang();
  const [v, setV] = useState("");
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small" style={{ color: failed ? t.warn : t.muted }}>{failed ? "Не удалось распознать запись." : "В записи не слышно речи. Если ты отвечал — впиши ответ текстом."}</Txt>
      <TextInput
        value={v}
        onChangeText={setV}
        multiline
        placeholder={tr("Впиши, что ты ответил", ui)}
        placeholderTextColor={t.faint}
        autoCorrect={false}
        maxLength={5000}
        style={[styles.input, { color: t.ink, borderColor: t.line2, backgroundColor: t.fill }]}
        accessibilityLabel={tr("Ответ текстом", ui)}
      />
      <Press onPress={() => onSave(v.trim())} disabled={!v.trim()} haptic="select" style={[styles.save, { backgroundColor: t.fill, borderColor: t.line2, opacity: v.trim() ? 1 : 0.5 }]}>
        <Txt v="small">Сохранить</Txt>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  item: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 6 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  err: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
  input: { minHeight: 70, borderRadius: 14, borderWidth: 1, padding: 12, fontFamily: FONT.regular, fontSize: 15, lineHeight: 21, textAlignVertical: "top" },
  save: { alignSelf: "flex-start", minHeight: 38, borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, justifyContent: "center" },
});
