import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import type { Diary } from "@/lib/diary";
import { applySchoolImport, draftFromImport, type ImportResult, type SchoolSystem } from "@/lib/gradesEdit";
import type { Profile } from "@/lib/types";
import { saveData, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/profile/glyphs";
import { Notice, Page, Rise, Title, TopBar, back } from "~/features/profile/kit";
import { putDraft, type ConnectAfter, type ConnectMode } from "./ConnectSheet";
import { FileImport, TextImport } from "./FileImport";
import { SchoolLogin } from "./SchoolLogin";

// Загрузить оценки: eMaktab, EMIS (с запасным вариантом — скриншот или таблица), фото/PDF табеля, вставленная таблица.
// after=save — дневник: сразу в аккаунт и назад; after=review — профиль: в редактор оценок для проверки.

const TABS: { key: ConnectMode; label: string }[] = [
  { key: "emaktab", label: "eMaktab" },
  { key: "emis", label: "EMIS (лицеи)" },
  { key: "file", label: "Фото или PDF" },
  { key: "text", label: "Таблица" },
];
const isMode = (x: unknown): x is ConnectMode => x === "emaktab" || x === "emis" || x === "file" || x === "text";

export function ConnectScreen() {
  const { t } = useTheme();
  const params = useLocalSearchParams<{ source?: string; after?: string }>();
  const after: ConnectAfter = params.after === "save" ? "save" : "review";
  const tabs = after === "save" ? TABS.slice(0, 2) : TABS;
  const [mode, setMode] = useState<ConnectMode>(() => (isMode(params.source) && tabs.some((x) => x.key === params.source) ? params.source : "emaktab"));
  const [emisAlt, setEmisAlt] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { me } = useData();
  const profile = (me?.data.profile ?? null) as Profile | null;

  async function onResult(r: ImportResult) {
    if (after === "review") {
      putDraft(draftFromImport(r, profile?.grades));
      router.replace("/profile/grades");
      return;
    }
    // Дневник: как applySchoolImport сайта — класс из системы не трогаем.
    setSaving(true);
    setErr(null);
    const ok = await saveData((d) => applySchoolImport(d, r, { updateGrade: false }));
    setSaving(false);
    if (!ok) {
      setErr("Оценки загрузились, но не сохранились в аккаунт — проверь интернет и войди ещё раз.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    const days = (r.diary as Diary | undefined)?.days.length ?? 0;
    setDone(`${r.items.length} предметов с оценками${days ? `, расписание на ${days} дней` : ""}.`);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setTimeout(() => back("/diary"), 1400);
  }

  if (done) {
    return (
      <Page>
        <Animated.View entering={FadeIn.duration(300)} style={styles.done}>
          <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.doneIcon, { backgroundColor: t.goodBg }]}>
            <Glyph name="check" size={40} color={t.good} width={2.6} />
          </Animated.View>
          <Txt v="h2" style={{ textAlign: "center" }}>Дневник обновлён</Txt>
          <Txt color="muted" style={{ textAlign: "center" }}>{done}</Txt>
          <Button title="Готово" onPress={() => back("/diary")} style={{ alignSelf: "stretch", marginTop: 8 }} />
        </Animated.View>
      </Page>
    );
  }

  return (
    <Page>
      <TopBar label="Закрыть" />
      <Title
        eyebrow={after === "save" ? "Дневник" : "Оценки по предметам"}
        a={after === "save" ? "Подключи " : "Загрузить "}
        em={after === "save" ? "дневник" : "оценки"}
        lead={after === "save"
          ? "Войди через eMaktab (школы) или EMIS (лицеи): покажем GPA, оценки, расписание, домашку и пропуски."
          : "Предметы и средние баллы подтянутся в профиль, а GPA посчитается сам. Перед сохранением всё можно проверить."}
      />

      <Rise i={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="tablist">
          {tabs.map((x) => {
            const on = x.key === mode;
            return (
              <Press key={x.key} onPress={() => { setMode(x.key); setErr(null); }} haptic="select" scale={0.95} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={x.label}
                style={[styles.tab, { borderColor: on ? t.accent : t.line2, backgroundColor: on ? t.infoBg : t.surface }]}>
                <Txt v="small" color={on ? "accent" : "muted"}>{x.label}</Txt>
              </Press>
            );
          })}
        </ScrollView>
      </Rise>

      <Rise i={2}>
        <Card style={{ gap: 16 }}>
          {mode === "emaktab" || mode === "emis" ? (
            <SchoolLogin key={mode} system={mode as SchoolSystem} onResult={(r) => void onResult(r)} />
          ) : mode === "file" ? (
            <View style={{ gap: 12 }}>
              <Txt v="h3">Фото или PDF табеля</Txt>
              <Txt v="small" color="muted">Фото табеля, скриншот дневника или PDF-выписка. ИИ распознает предметы и оценки — проверь их перед сохранением.</Txt>
              <FileImport source="photo" onResult={(r) => void onResult(r)} />
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <Txt v="h3">Вставить таблицу</Txt>
              <TextImport source="text" onResult={(r) => void onResult(r)} intro />
            </View>
          )}
        </Card>
      </Rise>

      {mode === "emis" && after === "review" && (
        <Rise i={3}>
          <Card style={{ gap: 12 }}>
            <Press onPress={() => setEmisAlt((x) => !x)} haptic="select" accessibilityRole="button" accessibilityState={{ expanded: emisAlt }} style={styles.alt}>
              <Txt v="title" style={{ flex: 1, fontSize: 15 }}>Нет пароля от EMIS? Загрузи скриншот или таблицу</Txt>
              <Glyph name={emisAlt ? "minus" : "plus"} size={18} color={t.accent} />
            </Press>
            {emisAlt && (
              <Animated.View entering={FadeInDown.duration(260)} style={{ gap: 16 }}>
                <Txt v="small" color="muted">Открой в EMIS раздел с оценками и сделай скриншот или скопируй таблицу.</Txt>
                <FileImport source="emis" onResult={(r) => void onResult(r)} />
                <TextImport source="emis" onResult={(r) => void onResult(r)} />
              </Animated.View>
            )}
          </Card>
        </Rise>
      )}

      {saving ? <Notice tone="info" icon="refresh" text="Сохраняем в аккаунт…" /> : null}
      {err ? <Notice tone="bad" text={err} /> : null}

      <Rise i={4}>
        <View style={[styles.privacy, { borderColor: t.line }]}>
          <Glyph name="shield" size={18} color={t.good} />
          <Txt v="tiny" color="faint" style={{ flex: 1 }}>
            {after === "save"
              ? "Пароль не сохраняется. Берём оценки, расписание, домашние задания и пропуски. Учителей, адрес, ПИНФЛ и документы не берём."
              : "Файлы и пароли не сохраняются. Берём только названия предметов и оценки — без имени и других личных данных."}
          </Txt>
        </View>
      </Rise>
    </Page>
  );
}

const styles = StyleSheet.create({
  tab: { minHeight: 44, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  alt: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  privacy: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderTopWidth: 1, paddingTop: 14 },
  done: { alignItems: "center", gap: 10, paddingTop: 80, paddingHorizontal: 8 },
  doneIcon: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", marginBottom: 8 },
});
