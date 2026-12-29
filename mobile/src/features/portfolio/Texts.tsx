import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import type { PortfolioState } from "@/lib/clientStore";
import { PF_MAX, applyDraft } from "@/lib/portfolioKit";
import type { Profile } from "@/lib/types";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { draftTexts } from "./api";
import { Glyph } from "./glyphs";
import { Block, Box, FieldHead, IconBtn, MiniBtn, Note } from "./kit";
import { updatePortfolio } from "./store";

/** «О себе» и проекты: свой текст или черновик ИИ по фактам анкеты (без ИИ сервер отдаёт шаблон). */
export function TextsBlock({ pf, profile, delay }: { pf: PortfolioState; profile: Profile; delay?: number }) {
  const { t } = useTheme();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "good" | "warn" | "bad"; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setNote(null);
    const r = await draftTexts(profile);
    setBusy(false);
    const patch = r.ok ? applyDraft(pf, r.data) : null;
    if (!patch) {
      setNote({ kind: "bad", text: "ИИ сейчас недоступен. Напиши текст сам." });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    updatePortfolio(patch);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setNote(r.data.source === "rules"
      ? { kind: "warn", text: "ИИ сейчас недоступен или лимит на сегодня исчерпан — черновик собран по анкете. Перепиши своими словами." }
      : { kind: "good", text: "Черновик готов. Проверь факты и перепиши своими словами." });
  }

  // Черновик заменяет «О себе» (и проекты, если ИИ их предложил) — как на сайте; написанное спрашиваем.
  const draft = () => {
    if (!pf.about.trim() && !pf.projects.length) return void run();
    Alert.alert(tr("Заменить текст черновиком?"), tr("«О себе» заменится текстом ИИ, проекты — если ИИ их предложит."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Заменить"), onPress: () => void run() },
    ]);
  };

  const setProject = (i: number, patch: Partial<{ title: string; text: string }>) => updatePortfolio((p) => ({ projects: p.projects.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const removeProject = (i: number) => {
    const title = pf.projects[i]?.title?.trim();
    Alert.alert(title ? trf("Удалить «#»?", title) : tr("Удалить проект?"), undefined, [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить"), style: "destructive", onPress: () => updatePortfolio((p) => ({ projects: p.projects.filter((_, j) => j !== i) })) },
    ]);
  };

  return (
    <Block glyph="pen" title="О себе и проекты" delay={delay} right={<MiniBtn title={busy ? "Пишем…" : "Черновик с ИИ"} glyph="spark" loading={busy} onPress={draft} />}>
      <Txt v="tiny" color="faint">ИИ пишет только по фактам профиля, без новых достижений и цифр. Проверь и перепиши своими словами.</Txt>
      {note && <Note kind={note.kind} onClose={() => setNote(null)}>{note.text}</Note>}

      <View style={{ gap: 8 }}>
        <FieldHead label="О себе" n={pf.about.length} max={PF_MAX.about} />
        <Box multiline minHeight={130} value={pf.about} onChangeText={(v) => updatePortfolio({ about: v })} placeholder={tr("Пара предложений о себе")} maxLength={PF_MAX.about} accessibilityLabel={tr("О себе")} />
      </View>

      <View style={{ gap: 10 }}>
        <FieldHead label={pf.projects.length ? `Проекты · ${pf.projects.length}` : "Проекты"} />
        {pf.projects.map((pr, i) => (
          <Animated.View key={i} entering={FadeInDown.duration(260)} style={[styles.project, { borderColor: t.line2, backgroundColor: t.dark ? "rgba(255,255,255,0.025)" : t.surface2 }]}>
            <View style={styles.projectHead}>
              <View style={[styles.num, { backgroundColor: t.infoBg }]}><Txt v="tiny" color="accent">{String(i + 1)}</Txt></View>
              <View style={{ flex: 1 }}>
                <Box value={pr.title} onChangeText={(v) => setProject(i, { title: v })} placeholder={tr("Название проекта")} maxLength={PF_MAX.projectTitle} accessibilityLabel={tr("Название проекта")} />
              </View>
              <IconBtn glyph="trash" label="Удалить проект" tone={t.bad} onPress={() => removeProject(i)} />
            </View>
            <Box multiline minHeight={88} value={pr.text} onChangeText={(v) => setProject(i, { text: v })} placeholder={tr("Что сделал(а), для кого, какой результат")} maxLength={PF_MAX.projectText} accessibilityLabel={tr("Описание проекта")} />
          </Animated.View>
        ))}
        {pf.projects.length < PF_MAX.projects && (
          <Press
            onPress={() => updatePortfolio((p) => ({ projects: [...p.projects, { title: tr("Новый проект"), text: "" }] }))}
            haptic="medium"
            scale={0.97}
            accessibilityRole="button"
            style={[styles.add, { borderColor: t.line2 }]}
          >
            <Glyph name="plus" size={18} color={t.accent} width={2.4} />
            <Txt v="title" color="accent">Проект</Txt>
          </Press>
        )}
      </View>
    </Block>
  );
}

const styles = StyleSheet.create({
  project: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 10 },
  projectHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed" },
});
