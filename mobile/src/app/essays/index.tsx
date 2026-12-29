import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ESSAY_TEMPLATES, MAX_ESSAYS, dayIso } from "@/lib/essayKit";
import { EssayCard, PracticeTeaser, TemplateList } from "~/features/essays/List";
import { createDoc, flushEssays, removeDoc, useEssays } from "~/features/essays/store";
import { BottomSheet, Panel, RoundBtn, SyncLine, go, goBack } from "~/features/essays/ui";
import { Glyph } from "~/features/essays/glyphs";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Floating, Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";

// Эссе: несколько черновиков с версиями и разборами + практика письма на каждый день (как /essays на сайте).

const LETTER = require("../../../assets/renders/letter.webp");

export default function Essays() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { ready, docs, entries, status } = useEssays();
  const [picking, setPicking] = useState(false);
  const [pulling, setPulling] = useState(false);
  const today = dayIso();

  // Вернулись из редактора — досылаем, что не ушло.
  useFocusEffect(useCallback(() => { void flushEssays(); }, []));

  const create = (tplId: string) => {
    const tpl = ESSAY_TEMPLATES.find((x) => x.id === tplId) ?? ESSAY_TEMPLATES[ESSAY_TEMPLATES.length - 1];
    const id = createDoc({ title: tpl.title, prompt: tpl.prompt, wordLimit: tpl.wordLimit });
    setPicking(false);
    setTimeout(() => go(`/essays/${id}`), 120);
  };
  const onRefresh = async () => {
    setPulling(true);
    await flushEssays();
    await refresh();
    setPulling(false);
  };
  const full = docs.length >= MAX_ESSAYS;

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
          {ready && <SyncLine status={status} />}
        </View>

        <View>
          <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 8, paddingRight: 88 }}>
            <Txt v="eyebrow">Эссе</Txt>
            <Txt v="h1">Эссе, которые звучат <Txt v="h1" serif style={{ color: t.acc, fontSize: 40, lineHeight: 40 }}>как ты</Txt></Txt>
          </Animated.View>
          <Txt v="small" color="muted" style={{ marginTop: 8 }}>Проверка по 6 критериям с цитатами из текста, чтение по абзацам глазами приёмной комиссии, сверка с тем, что ждёт программа, версии и ежедневная практика. ИИ не пишет текст за тебя.</Txt>
          <View style={styles.letter} pointerEvents="none"><Floating source={LETTER} w={96} h={84} amp={7} /></View>
        </View>

        {!ready ? (
          <>
            <Card enamel="navy" style={{ gap: 12 }}><Skeleton w="35%" h={12} /><Skeleton w="85%" h={22} /><Skeleton w="60%" h={14} /></Card>
            {[0, 1].map((i) => <Card key={i} style={{ gap: 10 }}><Skeleton w="55%" h={18} /><Skeleton w="90%" h={14} /><Skeleton h={6} /></Card>)}
          </>
        ) : (
          <>
            <Animated.View entering={FadeInDown.delay(80).duration(480)}>
              <PracticeTeaser entries={entries} today={today} onOpen={() => go("/essays/practice")} />
            </Animated.View>

            {docs.length === 0 ? (
              <Panel delay={140}>
                <View style={{ gap: 4 }}>
                  <Txt v="h3">Начни первое эссе</Txt>
                  <Txt v="small" color="muted">Выбери тему — лимит слов подставится из требований, если он есть. Тему можно поменять в редакторе.</Txt>
                </View>
                <TemplateList onPick={create} />
              </Panel>
            ) : (
              <Animated.View entering={FadeInDown.delay(140).duration(480)} style={{ gap: 12 }}>
                <View style={styles.head}>
                  <Txt v="h3" style={{ flex: 1 }}>{`Мои эссе: ${docs.length}`}</Txt>
                  {!full && (
                    <Press onPress={() => setPicking(true)} haptic="select" accessibilityRole="button" style={[styles.add, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2 }]}>
                      <Glyph name="plus" size={18} color={t.ink} width={2.3} />
                      <Txt v="small">Новое эссе</Txt>
                    </Press>
                  )}
                </View>
                {docs.map((d) => (
                  <Animated.View key={d.id} layout={LinearTransition.springify().damping(18)}>
                    <EssayCard doc={d} onOpen={() => go(`/essays/${d.id}`)} onDelete={() => removeDoc(d.id)} />
                  </Animated.View>
                ))}
                <Txt v="tiny" color="faint">{full ? `Это максимум — ${MAX_ESSAYS} эссе. Удали ненужное, чтобы начать новое.` : `До ${MAX_ESSAYS} эссе. Удалённое эссе пропадает на всех устройствах. Долгое нажатие на карточку — удалить.`}</Txt>
              </Animated.View>
            )}
          </>
        )}
      </ScrollView>

      <BottomSheet open={picking} onClose={() => setPicking(false)} title="Новое эссе">
        <Txt v="small" color="muted">Лимит слов подставится из требований программы, если он есть.</Txt>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 8 }}>
          <TemplateList onPick={create} />
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  letter: { position: "absolute", right: -4, top: 4 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  add: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
});
