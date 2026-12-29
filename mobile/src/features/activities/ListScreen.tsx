import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAX_ITEMS, type ActivityItem, type ItemKind } from "@/lib/activities";
import { sectionScores } from "@/lib/appReview";
import { scoreProfile } from "@/lib/scoring/strength";
import { tr, trf } from "~/i18n";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { ExportCard, ScaleCard } from "./Export";
import { Glyph } from "./glyphs";
import { clearGradeNote, gradeAll, gradeItem, useGrading } from "./grading";
import { ItemCard } from "./ItemCard";
import { DashedAdd, go, goBack, Note, RoundBtn, SyncPill } from "./kit";
import { EXAMPLES, KIND_MANY, KINDS, needsGrade } from "./model";
import { clearNotice, deleteItem, flushActivities, moveItem, retrySync, useActivities } from "./store";
import { Summary } from "./Summary";

// Активности и награды как в Common App (как /activities на сайте): список, порядок, оценка A–E, экспорт.

const BALLOON = require("../../../assets/renders/balloon-orange.webp");

const openNew = (kind: ItemKind, category?: string) => go(`/activities/new?kind=${kind}${category ? `&category=${category}` : ""}`);

function Empty({ kind }: { kind: ItemKind }) {
  const { t } = useTheme();
  return (
    <Card style={{ gap: 14 }}>
      <View style={[styles.emptyIco, { backgroundColor: t.infoBg }]}><Glyph name={kind === "activity" ? "target" : "medal"} size={24} color={t.accent} /></View>
      <View style={{ gap: 6 }}>
        <Txt v="h3">{kind === "activity" ? "Активностей пока нет" : "Наград пока нет"}</Txt>
        <Txt v="small" color="muted">
          {kind === "activity"
            ? "Добавь всё, чем занимаешься вне уроков: клубы, проекты, волонтёрство, спорт, работу, помощь семье. Даже «помогаю младшим братьям с уроками» — это активность."
            : "Добавь олимпиады, конкурсы, сертификаты и стипендии — с уровнем: школа, город, область, страна, международный."}
        </Txt>
      </View>
      <View style={styles.examples}>
        {EXAMPLES[kind].map(([label, category]) => (
          <Press key={label} onPress={() => openNew(kind, category)} haptic="select" scale={0.95} accessibilityRole="button" style={[styles.example, { borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface2 }]}>
            <Glyph name="plus" size={14} color={t.accent} width={2.4} />
            <Txt v="small">{label}</Txt>
          </Press>
        ))}
      </View>
      <Button title={kind === "activity" ? "Добавить активность" : "Добавить награду"} icon={<Glyph name="plus" size={18} color={t.onCta} width={2.4} />} onPress={() => openNew(kind)} />
    </Card>
  );
}

export function ActivitiesScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { ready, items, profile, status, notice } = useActivities();
  const grading = useGrading();
  const [tab, setTab] = useState<ItemKind>("activity");
  const [pulling, setPulling] = useState(false);

  // Ушли с экрана — отправляем то, что ещё не ушло.
  useFocusEffect(useCallback(() => () => { void flushActivities(); }, []));

  const list = items.filter((i) => i.kind === tab);
  const count = (k: ItemKind) => items.filter((i) => i.kind === k).length;
  const full = count(tab) >= MAX_ITEMS[tab];
  const section = useMemo(() => {
    if (!profile) return null;
    return sectionScores(profile, scoreProfile(profile), items, [], []).find((s) => s.section === "activities")?.score ?? null;
  }, [profile, items]);
  const locked = Boolean(grading.batch);
  const globalNote = grading.note && grading.note.id == null ? grading.note : null;

  const onRefresh = async () => {
    setPulling(true);
    await flushActivities();
    await refresh();
    setPulling(false);
  };
  const remove = (i: ActivityItem) => {
    Alert.alert(trf("Удалить «#»?", i.title), tr("Запись пропадёт на всех устройствах."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить"), style: "destructive", onPress: () => deleteItem(i.id) },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.bar}>
          <RoundBtn glyph="back" label="Назад" onPress={goBack} />
          {ready && <SyncPill status={status} onRetry={retrySync} />}
        </View>

        <View>
          <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 8, paddingRight: 96 }}>
            <Txt v="eyebrow">Common App</Txt>
            <Txt v="h1">Активности <Txt v="h1" serif style={{ color: t.acc, fontSize: 40, lineHeight: 42 }}>и награды</Txt></Txt>
          </Animated.View>
          <Txt v="small" color="muted" style={{ marginTop: 8 }}>До 10 активностей и 5 наград, самое важное — сверху. ИИ оценивает название и описание от A до E и подсказывает одно улучшение, но не пишет текст за тебя. Список сам обновляет анкету.</Txt>
          <View style={styles.balloon} pointerEvents="none"><Floating source={BALLOON} w={92} h={112} amp={8} /></View>
        </View>

        {notice && <Note kind="good" glyph="check" onClose={clearNotice}>{notice}</Note>}
        {globalNote && <Note kind={globalNote.kind} onClose={clearGradeNote}>{globalNote.text}</Note>}

        {!ready ? (
          <>
            <Card enamel="navy" style={{ gap: 12 }}><Skeleton w="30%" h={12} /><Skeleton w="80%" h={30} /><Skeleton h={64} r={18} /></Card>
            {[0, 1].map((i) => <Card key={i} style={{ gap: 10 }}><Skeleton w="60%" h={18} /><Skeleton w="40%" h={13} /><Skeleton w="92%" /><Skeleton w="75%" /></Card>)}
          </>
        ) : (
          <>
            {items.length > 0 && (
              <Animated.View entering={FadeInDown.delay(60).duration(460)}>
                <Summary
                  items={items}
                  section={section}
                  batch={grading.batch}
                  locked={locked}
                  onGradeAll={() => void gradeAll(items.filter(needsGrade))}
                  onOpenReview={() => go("/app-review")}
                />
              </Animated.View>
            )}

            <Animated.View entering={FadeInDown.delay(110).duration(460)}>
              <Segmented items={KINDS.map((k) => ({ key: k, label: `${KIND_MANY[k]} · ${count(k)}/${MAX_ITEMS[k]}` }))} value={tab} onChange={setTab} />
            </Animated.View>

            {list.length === 0 ? (
              <Animated.View key={`empty-${tab}`} entering={FadeInDown.duration(380)}><Empty kind={tab} /></Animated.View>
            ) : (
              <View style={{ gap: 12 }}>
                {list.map((i, n) => (
                  <Animated.View key={i.id} layout={LinearTransition.springify().damping(18)} entering={FadeInDown.delay(Math.min(n, 6) * 40).duration(380)}>
                    <ItemCard
                      item={i}
                      n={n}
                      count={list.length}
                      busy={grading.busy.includes(i.id)}
                      locked={locked}
                      onOpen={() => go(`/activities/${i.id}`)}
                      onGrade={() => void gradeItem(i)}
                      onUp={() => moveItem(tab, i.id, -1)}
                      onDown={() => moveItem(tab, i.id, 1)}
                      onDelete={() => remove(i)}
                    />
                    {grading.note?.id === i.id && <View style={{ marginTop: 8 }}><Note kind={grading.note.kind} onClose={clearGradeNote}>{grading.note.text}</Note></View>}
                  </Animated.View>
                ))}
                {full ? (
                  <Note kind="plain">{`В Common App помещается ${MAX_ITEMS[tab]} — оставь самые сильные.`}</Note>
                ) : (
                  <DashedAdd title={tab === "activity" ? "Добавить активность" : "Добавить награду"} onPress={() => openNew(tab)} />
                )}
                {list.length > 1 && <Txt v="tiny" color="faint">Самое важное — сверху: стрелки меняют порядок, как в Common App.</Txt>}
              </View>
            )}

            {items.length > 0 && <Animated.View entering={FadeInDown.delay(160).duration(460)}><ExportCard items={items} /></Animated.View>}
            <ScaleCard />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 44 },
  balloon: { position: "absolute", right: -2, top: -6 },
  emptyIco: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  examples: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  example: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
});
