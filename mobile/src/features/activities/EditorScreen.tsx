import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, usePreventRemove, type Href } from "expo-router";
import { useState } from "react";
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  DESC_MAX, DESC_WARN, emptyItem, GRADE_RU, LEVELS, MAX_ITEMS, TITLE_MAX, TITLE_WARN,
  type ActivityItem, type ItemKind, type Level,
} from "@/lib/activities";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { clearGradeNote, gradeItem, useGrading } from "./grading";
import { GradeTips } from "./ItemCard";
import { Box, Choice, Counter, FieldHead, goBack, LetterBadge, MiniBtn, Note, RoundBtn, Stepper, SyncPill } from "./kit";
import { canSave, categoriesOf, defaultCategory, isFull, isStale, KIND_ONE, KINDS } from "./model";
import { deleteItem, retrySync, saveItem, useActivities } from "./store";

// Форма активности или награды — поля как в Common App (lib/activities.ts): категория, уровень, роль и название
// (совет — до 50 символов, максимум 60), организация, описание (совет — до 150, максимум 600), классы, часы и недели.

const CLASSES = [9, 10, 11, 12];
const trimmed = (x: ActivityItem): ActivityItem => ({ ...x, title: x.title.trim(), organization: x.organization.trim(), description: x.description.trim() });
const sameForm = (a: ActivityItem, b: ActivityItem) => {
  const k = (x: ActivityItem) => JSON.stringify([x.kind, x.category, x.title, x.organization, x.description, [...x.grades].sort(), x.hoursPerWeek, x.weeksPerYear, x.level]);
  return k(a) === k(b);
};

/** Уровень — лесенка от школы до международного: чем выше уровень, тем выше ступенька. */
function LevelLadder({ value, onChange, kind }: { value: Level | null; onChange: (l: Level | null) => void; kind: ItemKind }) {
  const { t } = useTheme();
  const idx = LEVELS.findIndex(([k]) => k === value);
  return (
    <View style={{ gap: 10 }}>
      <FieldHead
        label="Уровень"
        right={value ? (
          <Press onPress={() => onChange(null)} haptic="select" hitSlop={8} accessibilityRole="button"><Txt v="tiny" color="accent">Не указывать</Txt></Press>
        ) : <Txt v="tiny" color="faint">{kind === "honor" ? "выбери уровень" : "не указан"}</Txt>}
      />
      <View style={styles.ladder}>
        {LEVELS.map(([k, label], i) => {
          const on = value === k;
          const under = idx >= 0 && i <= idx;
          return (
            <Press key={k} onPress={() => onChange(on ? null : k)} haptic="select" scale={0.94} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} style={styles.step}>
              <View style={styles.stepTrack}>
                {under ? (
                  <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.stepBar, { height: 16 + i * 9, opacity: on ? 1 : 0.55 }]} />
                ) : (
                  <View style={[styles.stepBar, { height: 16 + i * 9, backgroundColor: t.fill, borderWidth: 1, borderColor: t.line2 }]} />
                )}
              </View>
              <Txt v="tiny" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={{ textAlign: "center", color: on ? t.ink : t.faint, fontFamily: on ? FONT.heavy : FONT.semi }}>{label}</Txt>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

export function EditorScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; kind?: string; category?: string }>();
  const isNew = params.id === "new";
  const { ready, items, status } = useActivities();
  const grading = useGrading();
  const existing = isNew ? undefined : items.find((i) => i.id === params.id);
  const [fresh] = useState<ActivityItem>(() => {
    const kind: ItemKind = params.kind === "honor" ? "honor" : "activity";
    const base = emptyItem(kind);
    return params.category && categoriesOf(kind).some(([k]) => k === params.category) ? { ...base, category: params.category } : base;
  });
  const [form, setForm] = useState<ActivityItem | null>(null);
  const [leaving, setLeaving] = useState(false);
  const x = form ?? (isNew ? fresh : existing ?? null);
  const base = isNew ? fresh : existing;
  const dirty = Boolean(x && base && !sameForm(x, base));
  const set = (p: Partial<ActivityItem>) => { if (x) setForm({ ...x, ...p }); };

  const disable = usePreventRemove(dirty && !leaving, ({ repeat }) => {
    Alert.alert(tr("Выйти без сохранения?"), tr("Изменения в этой записи пропадут."), [
      { text: tr("Остаться"), style: "cancel" },
      { text: tr("Выйти"), style: "destructive", onPress: () => { setLeaving(true); repeat(); } },
    ]);
  });

  if (!ready || (!x && !isNew)) {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 18, gap: 16 }}>
          <RoundBtn glyph="close" label="Закрыть" onPress={goBack} />
          {ready ? (
            <Card style={{ gap: 12, alignItems: "flex-start" }}>
              <View style={[styles.emptyIco, { backgroundColor: t.fill }]}><Glyph name="history" size={22} color={t.ink} /></View>
              <Txt v="h3">Этой записи больше нет</Txt>
              <Txt v="small" color="muted">Похоже, её удалили на другом устройстве или на сайте.</Txt>
              <MiniBtn title="К списку" glyph="back" onPress={() => router.replace("/activities" as Href)} />
            </Card>
          ) : (
            <Card style={{ gap: 14 }}><Skeleton w="40%" h={14} /><Skeleton h={54} r={16} /><Skeleton h={54} r={16} /><Skeleton h={120} r={16} /></Card>
          )}
        </View>
      </View>
    );
  }
  const item = x as ActivityItem;
  const full = isNew && isFull(items, item.kind);
  const ok = canSave(item) && !full;
  const busy = !isNew && grading.busy.includes(item.id);
  const stale = existing ? isStale(existing) : false;
  const gNote = grading.note && (grading.note.id == null || grading.note.id === item.id) ? grading.note : null;
  const titleLen = item.title.length;
  const descLen = item.description.length;

  const save = (andGrade: boolean) => {
    if (!ok) return;
    const out = { ...trimmed(item), updatedAt: new Date().toISOString() };
    saveItem(out);
    if (andGrade) void gradeItem(out);
    if (isNew || !andGrade) {
      setLeaving(true);
      disable();
      goBack();
    } else setForm(null); // остаёмся: форма снова показывает сохранённую запись, рядом идёт оценка
  };
  const remove = () => {
    if (!existing) return;
    Alert.alert(trf("Удалить «#»?", existing.title), tr("Запись пропадёт на всех устройствах."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить"), style: "destructive", onPress: () => { deleteItem(existing.id); setLeaving(true); disable(); goBack(); } },
    ]);
  };
  const switchKind = (k: ItemKind) => setForm({ ...item, kind: k, category: categoriesOf(k).some(([c]) => c === item.category) ? item.category : defaultCategory(k), hoursPerWeek: k === "honor" ? null : item.hoursPerWeek, weeksPerYear: k === "honor" ? null : item.weeksPerYear });
  const heading = isNew ? (item.kind === "activity" ? "Новая активность" : "Новая награда") : KIND_ONE[item.kind];

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <View style={[styles.top, { paddingTop: ins.top + 8 }]}>
        <RoundBtn glyph="close" label="Закрыть" onPress={goBack} />
        <View style={{ flex: 1 }}>
          <Txt v="eyebrow">{isNew ? "Common App" : "Изменить"}</Txt>
          <Txt v="h3" numberOfLines={1}>{heading}</Txt>
        </View>
        {!isNew && <SyncPill status={status} onRetry={retrySync} />}
      </View>

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 28, gap: 14 }}>
        <Animated.View entering={FadeInDown.duration(380)}>
          <Card style={{ gap: 14 }}>
            {isNew && <Segmented items={KINDS.map((k) => ({ key: k, label: KIND_ONE[k] }))} value={item.kind} onChange={switchKind} />}
            {full && <Note kind="warn">{`В Common App помещается ${MAX_ITEMS[item.kind]} — оставь самые сильные или удали одну из записей.`}</Note>}
            <FieldHead label="Категория" />
            <View style={styles.wrap}>
              {categoriesOf(item.kind).map(([k, label]) => <Choice key={k} label={label} on={item.category === k} onPress={() => set({ category: k })} />)}
            </View>
          </Card>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(60).duration(380)}>
          <Card style={{ gap: 16 }}>
            <View style={{ gap: 8 }}>
              <FieldHead label={item.kind === "activity" ? "Роль и название" : "Название награды"} right={<Counter n={titleLen} warn={TITLE_WARN} max={TITLE_MAX} />} />
              <Box
                value={item.title}
                onChangeText={(v) => set({ title: v })}
                maxLength={TITLE_MAX}
                placeholder={item.kind === "activity" ? "Например: Основатель школьного клуба робототехники" : "Например: Призёр республиканской олимпиады по физике"}
                returnKeyType="next"
                autoCapitalize="sentences"
              />
              <Txt v="tiny" color="faint">{item.kind === "activity" ? "Назови свою роль и что это: капитан, основатель, волонтёр, редактор…" : "Как называется награда и какое место."}</Txt>
            </View>
            <View style={{ gap: 8 }}>
              <FieldHead label="Организация" />
              <Box value={item.organization} onChangeText={(v) => set({ organization: v })} maxLength={120} placeholder={tr("Школа, клуб, НКО, компания")} autoCapitalize="sentences" />
            </View>
            <View style={{ gap: 8 }}>
              <FieldHead label="Описание" right={<Counter n={descLen} warn={DESC_WARN} max={DESC_MAX} />} />
              <Box
                value={item.description}
                onChangeText={(v) => set({ description: v })}
                maxLength={DESC_MAX}
                multiline
                placeholder={tr("Что ты сделал и каков результат: глаголы действия и цифры. В Common App — до 150 символов.")}
                autoCapitalize="sentences"
              />
              <View style={[styles.track, { backgroundColor: t.line }]}>
                <View style={{ width: `${Math.min(1, descLen / DESC_WARN) * 100}%`, height: 5, borderRadius: 3, backgroundColor: descLen > DESC_WARN ? t.warn : t.accent }} />
              </View>
              <Txt v="tiny" color="faint">{descLen > DESC_WARN ? "Длиннее лимита Common App — сократи до 150 символов перед подачей." : "Глагол действия + цифры + результат: «Организовал 3 турнира для 120 школьников»."}</Txt>
            </View>
          </Card>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(380)}>
          <Card style={{ gap: 18 }}>
            <LevelLadder value={item.level} onChange={(l) => set({ level: l })} kind={item.kind} />
            <View style={{ gap: 10 }}>
              <FieldHead label="Классы" right={<Txt v="tiny" color="faint">когда занимался</Txt>} />
              <View style={styles.classes}>
                {CLASSES.map((g) => {
                  const on = item.grades.includes(g);
                  return (
                    <Choice key={g} label={String(g)} on={on} noTranslate style={{ flex: 1 }} onPress={() => set({ grades: on ? item.grades.filter((v) => v !== g) : [...item.grades, g].sort((a, b) => a - b) })} />
                  );
                })}
              </View>
            </View>
            {item.kind === "activity" && (
              <View style={styles.steppers}>
                <Stepper label="Часов в неделю" value={item.hoursPerWeek} max={80} onChange={(v) => set({ hoursPerWeek: v })} />
                <Stepper label="Недель в году" value={item.weeksPerYear} max={52} onChange={(v) => set({ weeksPerYear: v })} />
              </View>
            )}
          </Card>
        </Animated.View>

        {!isNew && existing && (
          <Animated.View entering={FadeInDown.delay(180).duration(380)}>
            <Card style={{ gap: 14 }}>
              <View style={styles.gradeHead}>
                <LetterBadge letter={existing.grade?.overall ?? null} size={60} stale={stale} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="eyebrow">Оценка</Txt>
                  <Txt v="title">{existing.grade ? `Итог ${existing.grade.overall}` : "Ещё не оценено"}</Txt>
                  <Txt v="small" color="muted">{existing.grade ? GRADE_RU[existing.grade.overall] : "ИИ оценит название и описание от A до E и подскажет одно улучшение. Текст за тебя он не напишет."}</Txt>
                </View>
              </View>
              <GradeTips item={existing} />
              {gNote && <Note kind={gNote.kind} onClose={clearGradeNote}>{gNote.text}</Note>}
              <MiniBtn
                title={busy ? "Оцениваем…" : dirty ? "Сохранить и оценить" : existing.grade ? (stale ? "Оценить заново" : "Оценить ещё раз") : "Оценить"}
                glyph="spark"
                loading={busy}
                filled={!existing.grade || stale || dirty}
                disabled={!ok || Boolean(grading.batch)}
                onPress={() => (dirty ? save(true) : void gradeItem(existing))}
              />
            </Card>
          </Animated.View>
        )}

        {!isNew && existing && (
          <Press onPress={remove} haptic="select" scale={0.97} accessibilityRole="button" style={[styles.delete, { borderColor: t.badBg }]}>
            <Glyph name="trash" size={18} color={t.bad} />
            <Txt v="title" style={{ color: t.bad }}>Удалить запись</Txt>
          </Press>
        )}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: ins.bottom + 10, borderTopColor: t.line, backgroundColor: t.bg }]}>
        {!ok && item.title.trim().length < 2 && <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>{item.kind === "activity" ? "Напиши роль и название — хотя бы 2 символа." : "Напиши название награды — хотя бы 2 символа."}</Txt>}
        <View style={styles.barRow}>
          {isNew || dirty ? (
            <>
              <Button kind="ghost" title="Оценить" icon={<Glyph name="spark" size={18} color={t.ink} />} disabled={!ok || Boolean(grading.batch)} onPress={() => save(true)} style={{ flex: 1, opacity: ok ? 1 : 0.5 }} />
              <Button title="Сохранить" disabled={!ok} onPress={() => save(false)} style={{ flex: 1.5 }} />
            </>
          ) : (
            <Button kind="ghost" title="Готово" onPress={goBack} style={{ flex: 1 }} />
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingBottom: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  track: { height: 5, borderRadius: 3, overflow: "hidden" },
  ladder: { flexDirection: "row", gap: 6 },
  step: { flex: 1, alignItems: "center", gap: 6 },
  stepTrack: { height: 54, width: "100%", justifyContent: "flex-end", alignItems: "center" },
  stepBar: { width: "78%", borderRadius: 8 },
  classes: { flexDirection: "row", gap: 8 },
  steppers: { flexDirection: "row", gap: 12 },
  gradeHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  delete: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 52, borderRadius: 16, borderWidth: 1.5 },
  bar: { paddingHorizontal: 18, paddingTop: 10, gap: 6, borderTopWidth: 1 },
  barRow: { flexDirection: "row", gap: 10 },
  emptyIco: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
