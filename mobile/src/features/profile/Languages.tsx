import * as Haptics from "expo-haptics";
import { router, usePreventRemove } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { skillLabel, type LangSkill } from "@/lib/languages";
import type { Profile } from "@/lib/types";
import { tr } from "~/i18n";
import { saveData, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Txt } from "~/ui/Txt";
import { LanguagesStep } from "~/features/quiz/LanguagesStep";
import { Glyph } from "./glyphs";
import { Notice, Page, Section, Small, TopBar, back } from "./kit";

// Другие языки (profile.languages) — тот же редактор, что в анкете (LanguagesStep: язык, уровень A1–C2 или «родной»,
// сертификат задаёт уровень). Английский — через IELTS. Уровень открывает программы на языке страны и поднимает их в подборе.

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Сводка в профиле. */
export function LanguagesCard({ profile }: { profile: Profile }) {
  const { t } = useTheme();
  const list = profile.languages ?? [];
  return (
    <Section icon="lang" title="Другие языки" sub="Английский — через IELTS. Уровень других языков открывает программы на языке страны и поднимает их в подборе."
      right={<Small title={list.length ? "Изменить" : "Добавить"} glyph={list.length ? "pen" : "plus"} onPress={() => router.push("/profile/languages")} />}>
      {list.length ? (
        <View style={styles.chips}>
          {list.map((s) => (
            <View key={s.lang} style={[styles.chip, { backgroundColor: s.cert ? t.goodBg : t.fill }]}>
              {s.cert ? <Glyph name="checkCircle" size={14} color={t.good} /> : null}
              <Txt v="small">{cap(skillLabel(s))}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </Section>
  );
}

/** Экран /profile/languages: правка и сохранение в аккаунт. */
export function LanguagesScreen() {
  const { me } = useData();
  const profile = (me?.data.profile ?? null) as Profile | null;
  if (!profile) {
    return (
      <Page>
        <TopBar />
        <Notice tone="info" title="Сначала анкета" text="Языки — часть анкеты. Заполни её, это пара минут." />
        <Button title="Заполнить анкету" onPress={() => router.replace("/quiz")} />
      </Page>
    );
  }
  return <Editor profile={profile} />;
}

const same = (a: LangSkill[], b: LangSkill[]) => JSON.stringify(a) === JSON.stringify(b);

function Editor({ profile }: { profile: Profile }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const start = profile.languages ?? [];
  const [p, setP] = useState<Profile>(() => ({ ...profile, languages: start }));
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const langs = p.languages ?? [];
  const dirty = !same(langs, start);

  usePreventRemove(dirty && !leaving, ({ repeat }) => {
    Alert.alert(tr("Выйти без сохранения?"), tr("Изменения в языках пропадут."), [
      { text: tr("Остаться"), style: "cancel" },
      { text: tr("Выйти"), style: "destructive", onPress: () => { setLeaving(true); repeat(); } },
    ]);
  });

  async function save() {
    setBusy(true);
    setErr(null);
    const ok = await saveData((d) => (d.profile ? { ...d, profile: { ...(d.profile as Profile), languages: langs } } : d));
    setBusy(false);
    if (!ok) { setErr("Не сохранилось — проверь интернет и попробуй ещё раз."); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setLeaving(true);
    setTimeout(() => back("/profile"), 0);
  }

  return (
    <View style={{ flex: 1 }}>
      <Page bottom={24}>
        <TopBar />
        <LanguagesStep p={p} set={(patch) => setP((x) => ({ ...x, ...patch }))} showError={false} ctx={{ next: () => {}, openProfile: () => {}, lockScroll: () => {} }} />
        {err ? <Notice tone="bad" text={err} /> : null}
      </Page>
      <View style={[styles.bar, { paddingBottom: ins.bottom + 12, borderTopColor: t.line, backgroundColor: t.bg }]}>
        <Button title={busy ? "Сохраняем…" : "Сохранить языки"} onPress={() => void save()} loading={busy} disabled={!dirty} icon={<Glyph name="check" size={18} color={t.onCta} />} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  bar: { paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1 },
});
