import { useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SpeakingQuestion } from "@/lib/mocks/bank/ieltsSpeaking";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import { SGlyph } from "./glyphs";
import { fmtSec } from "./kit";

// «Твои ответы»: распознанный текст каждого ответа. Не распознался — вписать текстом (как у сайта). Потом — оценка.

export type Ans = { status: "processing" | "done" | "error"; transcript: string; durationSec: number; confidence: number | null; longPauses: number | null; typed: boolean };
export type ReadAns = { status: "processing" | "done" | "error" | "skipped"; transcript: string; flagged: { word: string; heard?: string | null; note?: string | null }[] };

export function ReviewStep({ steps, answers, read, busy, error, onFix, onEvaluate, onExit }: {
  steps: SpeakingQuestion[]; answers: Record<string, Ans>; read: ReadAns | null; busy: boolean; error: string | null;
  onFix: (qid: string, text: string) => void; onEvaluate: () => void; onExit: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const pending = steps.filter((x) => answers[x.id]?.status === "processing").length + (read?.status === "processing" ? 1 : 0);
  const failed = steps.filter((x) => answers[x.id]?.status === "error").length;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 10, paddingHorizontal: 18, paddingBottom: 20, gap: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Press onPress={onExit} haptic="select" accessibilityLabel="Выйти из мока" style={[styles.round, { backgroundColor: t.fill }]}>
          <Glyph name="close" size={19} color={t.muted} />
        </Press>
        <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 4, marginTop: 6 }}>
          <Txt v="eyebrow">IELTS Speaking</Txt>
          <Txt v="h1">Твои ответы</Txt>
          <Txt color="muted">{pending ? `Распознаём речь: осталось ${pending}.` : "Проверь, что ответы распознаны, и получи оценку."}</Txt>
        </Animated.View>
        {steps.map((x, i) => (
          <Animated.View key={x.id} entering={FadeInDown.delay(60 + i * 30).duration(360)}>
            <Item q={x} a={answers[x.id]} onFix={(text) => onFix(x.id, text)} />
          </Animated.View>
        ))}
        {read && read.status !== "skipped" ? (
          <View style={[styles.item, { backgroundColor: t.surface, borderColor: t.line }]}>
            <View style={styles.itemHead}>
              <SGlyph name="read" size={16} color={t.accent} />
              <Txt v="eyebrow" style={{ flex: 1 }}>Чтение вслух</Txt>
            </View>
            {read.status === "processing" ? <Processing /> : read.status === "error" ? (
              <Txt v="small" color="muted">Не удалось распознать — произношение оценим по записи Part 2.</Txt>
            ) : <Txt v="small" noTranslate>{read.transcript || tr("(тишина)")}</Txt>}
          </View>
        ) : null}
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

function Item({ q, a, onFix }: { q: SpeakingQuestion; a: Ans | undefined; onFix: (text: string) => void }) {
  const { t } = useTheme();
  return (
    <View style={[styles.item, { backgroundColor: t.surface, borderColor: a?.status === "error" ? t.warn : t.line }]}>
      <View style={styles.itemHead}>
        <Txt v="eyebrow" noTranslate style={{ flex: 1 }}>{`Part ${q.part}`}</Txt>
        {a?.status === "done" && !a.typed && a.durationSec ? <Txt v="tiny" color="faint">{fmtSec(a.durationSec)}</Txt> : null}
        {a?.status === "done" && a.typed ? <SGlyph name="keyboard" size={15} color={t.faint} /> : null}
      </View>
      <Txt v="title" noTranslate>{q.text}</Txt>
      {!a ? <Txt v="small" color="muted">Нет ответа</Txt>
        : a.status === "processing" ? <Processing />
        : a.status === "error" ? <TypeInstead onSave={onFix} />
        : <Txt v="small" color="muted" noTranslate>{a.transcript || tr("(тишина)")}</Txt>}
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

function TypeInstead({ onSave }: { onSave: (t: string) => void }) {
  const { t } = useTheme();
  const [v, setV] = useState("");
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small" style={{ color: t.warn }}>Не удалось распознать запись.</Txt>
      <TextInput
        value={v}
        onChangeText={setV}
        multiline
        placeholder={tr("Впиши, что ты ответил")}
        placeholderTextColor={t.faint}
        autoCorrect={false}
        maxLength={4000}
        style={[styles.input, { color: t.ink, borderColor: t.line2, backgroundColor: t.fill }]}
        accessibilityLabel={tr("Ответ текстом")}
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
  itemHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  err: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
  input: { minHeight: 70, borderRadius: 14, borderWidth: 1, padding: 12, fontFamily: FONT.regular, fontSize: 15, lineHeight: 21, textAlignVertical: "top" },
  save: { alignSelf: "flex-start", minHeight: 38, borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, justifyContent: "center" },
});
