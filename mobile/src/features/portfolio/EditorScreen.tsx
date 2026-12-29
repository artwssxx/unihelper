import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { majorsLabel } from "@/lib/majorsLabel";
import { tr } from "~/i18n";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { BlockSheet } from "./BlockSheet";
import { Glyph } from "./glyphs";
import { go, goBack, RoundBtn, SyncPill } from "./kit";
import { MiniPage } from "./PageView";
import { PrivacyBlock } from "./Privacy";
import { PublishBlock, StatusPill } from "./Publish";
import { SectionsBlock } from "./Sections";
import { sharePortfolioPdf } from "./pdf";
import { flushPortfolio, reloadServer, retrySync, usePortfolio } from "./store";
import { StyleBlock } from "./Style";
import { TextsBlock } from "./Texts";

// Сайт-портфолио (как /portfolio на сайте) — нативно: предпросмотр, публикация, шаблон и стиль, тексты с ИИ,
// разделы с перетаскиванием, приватность. Данные — из анкеты, «Активностей и наград» и ивентов с подтверждённым участием.

const LETTER = require("../../../assets/renders/letter.webp");

function Loading() {
  return (
    <>
      <Card enamel="navy" style={{ gap: 12 }}><Skeleton w="35%" h={12} /><Skeleton h={150} r={18} /><Skeleton w="60%" h={40} r={14} /></Card>
      {[0, 1, 2].map((i) => (
        <Card key={i} style={{ gap: 12 }}><Skeleton w="45%" h={20} /><Skeleton h={50} r={16} /><Skeleton w="80%" /></Card>
      ))}
    </>
  );
}

function NeedProfile() {
  const { t } = useTheme();
  return (
    <Card style={{ gap: 14 }}>
      <View style={[styles.needIco, { backgroundColor: t.infoBg }]}><Glyph name="user" size={24} color={t.accent} /></View>
      <View style={{ gap: 6 }}>
        <Txt v="h3">Сначала — анкета</Txt>
        <Txt v="small" color="muted">Сайт-портфолио собирается из данных профиля: направления, город, достижения, тесты. Заполни анкету — и страница соберётся сама.</Txt>
      </View>
      <Button title="Заполнить анкету" onPress={() => go("/quiz")} />
    </Card>
  );
}

export function PortfolioEditor() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const st = usePortfolio();
  const [scrollOn, setScrollOn] = useState(true);
  const [editId, setEditId] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  // PDF из того же снимка, что увидят другие; ссылка внизу — только если страница опубликована.
  const makePdf = async () => {
    if (!st.snap || pdfBusy) return;
    setPdfBusy(true);
    try {
      await sharePortfolioPdf(st.snap, st.published?.url ?? null);
    } catch {
      Alert.alert(tr("PDF не получился"), tr("Попробуй ещё раз. Если не выходит — открой портфолио на сайте и нажми «Скачать PDF»."));
    } finally {
      setPdfBusy(false);
    }
  };

  // Ушли с экрана — отправляем то, что ещё не ушло.
  useFocusEffect(useCallback(() => () => { void flushPortfolio(); }, []));

  const onRefresh = async () => {
    setPulling(true);
    await flushPortfolio();
    await Promise.all([refresh(), reloadServer()]);
    setPulling(false);
  };

  const { pf, snap, profile } = st;
  const editBlock = editId ? pf?.blocks?.find((b) => b.id === editId) ?? null : null;

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        scrollEnabled={scrollOn}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.bar}>
          <RoundBtn glyph="back" label="Назад" onPress={goBack} />
          {st.ready && <SyncPill status={st.status} onRetry={retrySync} />}
        </View>

        <View>
          <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 8, paddingRight: 92 }}>
            <Txt v="eyebrow">Сайт-портфолио</Txt>
            <Txt v="h1">Твоя страница для приёмной <Txt v="h1" serif style={{ color: t.acc, fontSize: 40, lineHeight: 42 }}>комиссии</Txt></Txt>
          </Animated.View>
          <Txt v="small" color="muted" style={{ marginTop: 8 }}>Собирается из профиля. Меняй шаблон и цвет, двигай разделы, добавляй свои блоки и публикуй по ссылке.</Txt>
          <View style={styles.letter} pointerEvents="none"><Floating source={LETTER} w={96} h={96} amp={8} /></View>
        </View>

        {!st.me ? (
          <Loading />
        ) : !profile ? (
          <NeedProfile />
        ) : !st.ready || !pf || !snap ? (
          <Loading />
        ) : (
          <>
            <Animated.View entering={FadeInDown.delay(60).duration(460)}>
              <Card enamel="navy" style={{ gap: 14 }}>
                <View style={styles.previewHead}>
                  <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)", flex: 1 }}>Так увидят другие</Txt>
                  <StatusPill published={st.published} />
                </View>
                <Press onPress={() => go("/portfolio/preview")} scale={0.98} accessibilityRole="button" accessibilityLabel="Открыть предпросмотр на весь экран">
                  <MiniPage s={snap} />
                </Press>
                <Press onPress={() => go("/portfolio/preview")} haptic="medium" scale={0.97} accessibilityRole="button" style={styles.previewBtn}>
                  <Glyph name="eye" size={18} color="#fff" width={2.2} />
                  <Txt v="title" color="white" style={{ flex: 1 }}>Предпросмотр на весь экран</Txt>
                  <Glyph name="chevron" size={18} color="rgba(255,255,255,0.7)" width={2.2} />
                </Press>
                <Press onPress={() => void makePdf()} disabled={pdfBusy} haptic="medium" scale={0.97} accessibilityRole="button" accessibilityState={{ busy: pdfBusy }} style={[styles.previewBtn, pdfBusy && { opacity: 0.6 }]}>
                  <Glyph name="share" size={18} color="#fff" width={2.2} />
                  <Txt v="title" color="white" style={{ flex: 1 }}>{pdfBusy ? "Готовим PDF…" : "Скачать PDF"}</Txt>
                </Press>
              </Card>
            </Animated.View>

            <PublishBlock pf={pf} snap={snap} minor={st.minor} published={st.published} changed={st.changed} coins={st.coins} delay={100} />
            <StyleBlock pf={pf} allTemplates={st.access.templates} headlinePlaceholder={`${majorsLabel(profile)} · ${profile.city}`} delay={140} />
            <TextsBlock pf={pf} profile={profile} delay={180} />
            <SectionsBlock pf={pf} snap={snap} onDragging={(on) => setScrollOn(!on)} onEditBlock={setEditId} delay={220} />
            <PrivacyBlock pf={pf} contact={st.contact} profile={profile} canHideBadge={st.access.hideBadge} delay={260} />
          </>
        )}
      </ScrollView>
      <BlockSheet block={editBlock} onClose={() => setEditId(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
  letter: { position: "absolute", right: -4, top: -6 },
  needIco: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  previewHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  previewBtn: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
});
