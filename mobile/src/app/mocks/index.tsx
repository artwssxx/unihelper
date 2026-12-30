import * as WebBrowser from "expo-web-browser";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fmtNum } from "@/lib/format";
import { refreshCoins, useCoins } from "~/lib/coins";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { DAY, FONT, NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Floating, Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { flushPending, loadActive, pendingItems, storedResultIds } from "~/features/mocks/api";
import {
  FULL_DEFS, SECTION_TITLE, SECTIONS, activeFullOf, fmtTime, fullMockLock, sitePath, glyphFor, historyOf, isPartial, runParams, scopeLabel, scoreText, sectionDef,
  shortDate, speakingOf, toneFor, type SectionKey,
} from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { nav } from "~/features/mocks/nav";
import { PartSheet, Ticket } from "~/features/mocks/hub";
import { GlyphBadge, RoundButton, SectionHead, goBack } from "~/features/mocks/ui";
import type { Active, MockHistoryItem, MockScope } from "~/features/mocks/types";
import { goReport, goSpeaking, goWriting, goWritingResult } from "~/features/writing/nav";
import { writingParams } from "~/features/writing/api";
import { openCalculator } from "~/features/calc";

const PLANE = require("../../../assets/renders/plane.webp");


export default function MocksHub() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me, loading } = useData();
  const coins = useCoins();
  const [pending, setPending] = useState<MockHistoryItem[]>([]);
  const [active, setActive] = useState<Active | null | undefined>(undefined);
  const [stored, setStored] = useState<Set<string>>(() => new Set());
  const [sheet, setSheet] = useState<{ key: SectionKey; n: number; open: boolean } | null>(null);

  // Каждый раз при возвращении на экран: незаконченный мок, разборы на телефоне, неотправленная история.
  useFocusEffect(
    useCallback(() => {
      let off = false;
      loadActive().then((a) => !off && setActive(a));
      storedResultIds().then((s) => !off && setStored(s));
      pendingItems().then((p) => !off && setPending(p));
      flushPending().then(() => pendingItems()).then((p) => !off && setPending(p));
      return () => { off = true; };
    }, []),
  );
  useEffect(() => { refreshCoins(); }, []);

  const history = historyOf(me, pending);
  const fullGoing = activeFullOf(me);
  const speaking = speakingOf(me);
  const plan = me?.plan;
  const writingOk = plan === "pro" || (coins?.unlocks.credits.writing_ai ?? 0) > 0;
  const def = sheet ? sectionDef(sheet.key) : null;
  const lock = def ? fullMockLock(def.key, plan, history) : null;

  const lastFor = (k: SectionKey): string | null => {
    if (k === "speaking") return speaking[0] ? `band ≈ ${fmtNum(speaking[0].overall)}` : null;
    const h = history.find((x) => x.section === k);
    return h ? scoreText(h).main : null;
  };
  const badgeFor = (k: SectionKey) => {
    if (k === "writing" && !writingOk) return { text: "без ИИ", tone: "warn" as const };
    if (fullMockLock(k, plan, history)) return { text: "части", tone: "warn" as const };
    return null;
  };

  const openSection = (k: SectionKey) => {
    if (k === "speaking") return goSpeaking();
    setSheet((s) => ({ key: k, n: (s?.n ?? 0) + 1, open: true }));
  };
  const closeSheet = () => setSheet((s) => (s ? { ...s, open: false } : s));
  const start = (scope: MockScope) => {
    if (!def) return;
    closeSheet();
    if (def.key === "writing") return goWriting(writingParams(scope));
    // Listening — сайт внутри приложения (лёгкий режим): запись и вопросы как на компьютерном IELTS.
    if (def.key === "listening") return nav.web(sitePath("ielts", "listening", scope), "IELTS Listening");
    nav.run(runParams(def.exam, def.key as "math" | "rw" | "reading", scope));
  };
  const openResult = (h: MockHistoryItem) => {
    if (stored.has(h.attemptId)) nav.result(h.attemptId);
    else if (h.section === "writing") goWritingResult(h.attemptId);
    // Listening проходится на сайте внутри приложения — разбор там же (хранится во встроенном браузере).
    else if (h.section === "listening") nav.web(`/mocks/result/${h.attemptId}`, "IELTS Listening");
  };

  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = history.filter((h) => h.finishedAt.startsWith(month) && !h.part);
  // Полный SAT (RW + Math одной попыткой) — один мок, как на сайте (lib/mocks/limits).
  const usedSat = new Set(thisMonth.filter((h) => h.exam === "sat").map((h) => h.fullId ?? h.attemptId)).size;
  const usedReading = thisMonth.filter((h) => h.section === "reading").length;
  const usedListening = thisMonth.filter((h) => h.section === "listening").length;

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, gap: 18 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !!me} onRefresh={() => { refresh(); refreshCoins(); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.pad}>
          <View style={styles.bar}>
            <RoundButton glyph="back" label="Назад" onPress={() => goBack("/")} />
            <RoundButton glyph="history" label="История попыток" onPress={() => nav.history()} />
          </View>
          <Animated.View entering={FadeInDown.duration(520)} style={{ marginTop: 18, gap: 8 }}>
            <Txt v="eyebrow">Моки SAT и IELTS</Txt>
            <Txt v="h1">
              Тренируйся{"\n"}как на <Txt v="h1" serif style={{ color: t.acc, fontSize: 42, lineHeight: 42 }}>экзамене</Txt>
            </Txt>
            <Txt color="muted" style={{ maxWidth: 330 }}>Лёгкий режим — с паузой и подсказками. Хард — как на экзамене: жёсткий таймер и без выхода из приложения. Балл — примерная оценка, не официальный результат.</Txt>
          </Animated.View>
          <View style={[styles.plane, { top: 50 }]} pointerEvents="none">
            <Floating source={PLANE} w={104} h={68} amp={8} />
          </View>
        </View>

        {active ? <ContinueCard a={active} /> : null}

        {fullGoing ? <ContinueFull f={fullGoing} /> : null}

        {/* Две категории, как на сайте: SAT и IELTS — полный мок одной попыткой и секции по отдельности. */}
        {(["SAT", "IELTS"] as const).map((family, fi) => (
          <View key={family} style={[styles.pad, { gap: 12 }]}>
            <SectionHead title={family} />
            {FULL_DEFS.filter((d) => d.family === family).map((d) => (
              <Ticket key={d.kind} def={d} index={fi * 5} badge={{ text: "одной попыткой", tone: "accent" }} onPress={() => nav.web(d.path, d.title)} />
            ))}
            {SECTIONS.filter((s) => s.family === family).map((s, i) => (
              <Ticket key={s.key} def={s} index={fi * 5 + i + 1} last={lastFor(s.key)} badge={badgeFor(s.key)} onPress={() => openSection(s.key)} />
            ))}
          </View>
        ))}

        <View style={{ gap: 10 }}>
          <View style={styles.pad}>
            <SectionHead title="Последние результаты" action={history.length ? "Вся история" : undefined} onAction={() => nav.history()} />
          </View>
          {!me ? (
            <View style={[styles.pad, { flexDirection: "row", gap: 12 }]}>
              <Skeleton w={176} h={132} r={22} /><Skeleton w={176} h={132} r={22} />
            </View>
          ) : history.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 18 }}>
              {history.slice(0, 8).map((h, i) => (
                <RecentCard key={h.attemptId} h={h} i={i} open={stored.has(h.attemptId) || h.section === "writing" || h.section === "listening"} onPress={() => openResult(h)} />
              ))}
            </ScrollView>
          ) : (
            <View style={styles.pad}>
              <Card style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                <View style={[styles.emptyIcon, { backgroundColor: t.infoBg }]}><Glyph name="history" size={22} color={t.accent} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="title">Пока пусто</Txt>
                  <Txt v="small" color="muted">Пройди первый мок — балл и разбор появятся здесь. Одна тема SAT — около 16 минут.</Txt>
                </View>
              </Card>
            </View>
          )}
        </View>

        <View style={[styles.pad, { gap: 10 }]}>
          <SectionHead title="Ещё" />
          <Card style={{ padding: 0, overflow: "hidden" }}>
            <LinkRow glyph="calc" title="Графический калькулятор" sub="Как Desmos на SAT — потренируйся заранее" onPress={openCalculator} />
            <LinkRow glyph="doc" title="Разобрать мой результат" sub="Отчёт IELTS или SAT — по секциям и с планом" onPress={goReport} />
            <LinkRow glyph="spark" title="Официальный пробник SAT" sub="Bluebook от College Board" external onPress={() => WebBrowser.openBrowserAsync("https://bluebook.collegeboard.org").catch(() => {})} />
            <LinkRow glyph="spark" title="Официальный сайт IELTS" sub="Форматы и примеры заданий" external last onPress={() => WebBrowser.openBrowserAsync("https://ielts.org").catch(() => {})} />
          </Card>
          <Txt v="small" color="faint" style={{ paddingHorizontal: 4 }}>Наши моки — оригинальные вопросы в формате экзамена, а не задания из официальных материалов. Перед экзаменом пройди и официальные пробники.</Txt>
        </View>

        {me && plan !== "pro" ? (
          <View style={styles.pad}>
            <Card enamel="navy">
              <View style={{ gap: 12 }}>
                <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)" }}>Тариф Free</Txt>
                <Txt v="h3" color="white">1 полный SAT-мок, 1 IELTS Listening и 1 Reading в месяц</Txt>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  <Usage label="SAT" used={usedSat} />
                  <Usage label="Listening" used={usedListening} />
                  <Usage label="Reading" used={usedReading} />
                </View>
                <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>Модуль, тема или один текст — без лимита. В Pro — без лимита и IELTS Writing с оценкой ИИ.</Txt>
                <Press onPress={() => router.push("/pro")} style={styles.white} haptic="medium">
                  <Txt v="title" style={{ color: DAY.onCta }}>Подробнее о Pro</Txt>
                </Press>
              </View>
            </Card>
          </View>
        ) : null}
      </ScrollView>

      {sheet ? (
        <PartSheet
          key={sheet.n}
          def={def}
          open={sheet.open}
          onClose={closeSheet}
          lock={lock}
          writingNote={def?.key === "writing" && !writingOk ? "Тренировка бесплатна: таймер, подсчёт слов и разбор по правилам. Band по 4 критериям от ИИ — в Pro или за UniCoins." : null}
          onStart={start}
          onCalculator={def?.key === "math" ? () => { closeSheet(); openCalculator(); } : undefined}
          onPro={() => { closeSheet(); router.push("/pro"); }}
        />
      ) : null}
    </View>
  );
}

/** Незаконченный мок: где остановился и сколько осталось. */
function ContinueCard({ a }: { a: Active }) {
  const total = a.att.questions.length;
  const answered = a.att.questions.filter((q) => (a.answers[q.id] ?? "") !== "").length;
  const share = total ? answered / total : 0;
  const title = `${SECTION_TITLE[a.section]}${isPartial(a.scope) ? ` · ${scopeLabel(a.scope)}` : ""}`;
  return (
    <Animated.View entering={FadeInDown.delay(80).duration(520)} style={styles.pad}>
      <Card enamel="blue">
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={styles.pauseDot}><Glyph name="pause" size={18} color="#ffffff" width={2.6} /></View>
            <View style={{ flex: 1 }}>
              <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.75)" }}>Мок на паузе</Txt>
              <Txt v="title" color="white" numberOfLines={1}>{title}</Txt>
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} /></View>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.8)" }}>
              {`${a.att.totalModules > 1 ? `Модуль ${a.att.module} из ${a.att.totalModules} · ` : ""}отвечено ${answered} из ${total} · осталось ${fmtTime(a.remaining)}`}
            </Txt>
          </View>
          <Press onPress={() => nav.run(runParams(a.exam, a.section, a.scope))} style={styles.white} haptic="medium">
            <Glyph name="play" size={16} color={DAY.onCta} fill={DAY.onCta} />
            <Txt v="title" style={{ color: DAY.onCta }}>Продолжить</Txt>
          </Press>
        </View>
      </Card>
    </Animated.View>
  );
}

/** Незаконченный полный мок (проходится на сайте внутри приложения). */
function ContinueFull({ f }: { f: NonNullable<ReturnType<typeof activeFullOf>> }) {
  return (
    <Animated.View entering={FadeInDown.delay(80).duration(520)} style={styles.pad}>
      <Card enamel="navy">
        <View style={{ gap: 12 }}>
          <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.75)" }}>Полный мок не закончен</Txt>
          <Txt v="title" color="white">{`${f.kind === "sat" ? "Полный SAT" : "Полный IELTS"} · секция ${f.step + 1} из ${f.total}`}</Txt>
          <Press onPress={() => nav.web(`/mocks/full?id=${f.id}`, f.kind === "sat" ? "Полный SAT" : "Полный IELTS")} style={styles.white} haptic="medium">
            <Glyph name="play" size={16} color={DAY.onCta} fill={DAY.onCta} />
            <Txt v="title" style={{ color: DAY.onCta }}>Продолжить</Txt>
          </Press>
        </View>
      </Card>
    </Animated.View>
  );
}

function RecentCard({ h, i, open, onPress }: { h: MockHistoryItem; i: number; open: boolean; onPress: () => void }) {
  const { t } = useTheme();
  const sc = scoreText(h);
  return (
    <Animated.View entering={FadeInRight.delay(120 + i * 60).duration(420)}>
      <Press onPress={onPress} disabled={!open} scale={0.97} style={[styles.recent, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <GlyphBadge glyph={glyphFor(h.section)} tone={toneFor(h.section)} size={30} />
          <Txt v="tiny" color="faint" style={{ flex: 1 }}>{shortDate(h.finishedAt)}</Txt>
          {open ? <Icon name="chevron" size={16} color={t.faint} /> : null}
        </View>
        <Txt v="small" numberOfLines={1}>{SECTION_TITLE[h.section]}</Txt>
        <Txt style={{ fontFamily: FONT.heavy, fontSize: 22, lineHeight: 27, letterSpacing: -0.5, color: sc.bad ? t.bad : t.ink }} numberOfLines={1} adjustsFontSizeToFit>{sc.main}</Txt>
        <Txt v="tiny" color="faint" numberOfLines={1}>{h.part ?? sc.sub ?? (h.mode === "hard" ? "хард-режим" : "лёгкий режим")}</Txt>
      </Press>
    </Animated.View>
  );
}

function LinkRow({ glyph, title, sub, onPress, external, last }: { glyph: "calc" | "doc" | "spark"; title: string; sub: string; onPress: () => void; external?: boolean; last?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} scale={0.985} style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <View style={[styles.rowIcon, { backgroundColor: t.infoBg }]}><Glyph name={glyph} size={19} color={t.accent} /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt v="title">{title}</Txt>
        <Txt v="small" color="faint">{sub}</Txt>
      </View>
      <Icon name={external ? "external" : "chevron"} size={18} color={t.faint} />
    </Press>
  );
}

function Usage({ label, used }: { label: string; used: number }) {
  const left = Math.max(0, 1 - used);
  return (
    <View style={styles.usage}>
      <View style={[styles.usageDot, { backgroundColor: left ? NIGHT.good : NIGHT.warn }]} />
      <Txt v="tiny" color="white">{`${label}: ${left ? "доступен" : "пройден в этом месяце"}`}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 18 },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  plane: { position: "absolute", right: 14 },
  emptyIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  recent: { width: 176, borderRadius: 22, borderWidth: 1, padding: 14, gap: 6 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 64 },
  rowIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  pauseDot: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.18)", overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: "#ffffff" },
  white: { minHeight: 50, borderRadius: 16, backgroundColor: "#ffffff", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  usage: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  usageDot: { width: 7, height: 7, borderRadius: 4 },
});
