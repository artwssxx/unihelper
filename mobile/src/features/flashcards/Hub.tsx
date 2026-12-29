import { tr, trf } from "~/i18n";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { deckSummary, flashStreak, studyDay, type Deck } from "@/lib/flashcards";
import { dueCards } from "@/lib/reviewCards";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { DAY as DAY_THEME } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Floating, Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Activity } from "./Activity";
import { DeckCard, type Summary } from "./DeckCard";
import { STARTER, useDecks } from "./decks";
import { Glyph } from "./glyphs";
import { RoundBtn, goBack, href, openDeck } from "./kit";
import { NewDeckSheet } from "./NewDeckSheet";
import { flushPractice, useFlushOnLeave, usePractice } from "./practice";

const FOX = require("../../../assets/renders/fox.webp");

/** Флеш-карточки: что повторить сегодня, серия и календарь, колоды (готовые, уроков, свои), новая колода. */
export default function FlashcardsHub() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { view, ready, loading } = usePractice();
  const { builtin, lessons, mine, all } = useDecks(view);
  const [now, setNow] = useState(() => new Date());
  const [creating, setCreating] = useState(false);
  useFlushOnLeave();
  // Вернулись с занятия — пересчитать «сегодня» (и отправить, если что-то ждёт).
  useFocusEffect(useCallback(() => { setNow(new Date()); void flushPractice(); }, []));

  const progress = useMemo(() => view.flash ?? {}, [view.flash]);
  const days = useMemo(() => view.flashDays ?? {}, [view.flashDays]);
  const today = days[studyDay(now)];
  const summaries = useMemo(() => new Map<string, Summary>(all.map((d) => [d.id, deckSummary(d, progress, today, now)])), [all, progress, today, now]);
  const dueTotal = [...summaries.values()].reduce((a, s) => a + s.due, 0);
  const newTotal = [...summaries.values()].reduce((a, s) => a + s.new, 0);
  const streak = flashStreak(days, now);
  const fresh = Object.keys(progress).length === 0;
  const starter = builtin.find((d) => d.id === STARTER) ?? builtin[0];
  const mostDue = [...all].sort((a, b) => summaries.get(b.id)!.due - summaries.get(a.id)!.due)[0];
  const mostNew = [...all].sort((a, b) => summaries.get(b.id)!.new - summaries.get(a.id)!.new)[0];
  const reviewDue = dueCards(view.cards ?? [], now).length;
  const reviewTotal = view.cards?.length ?? 0;

  const doneToday = today?.n ?? 0;
  const target = doneToday + dueTotal + (fresh ? 0 : newTotal);
  const next: { deck: Deck; label: string } | null = fresh && starter
    ? { deck: starter, label: `Начать с IELTS-лексики (${starter.newPerDay} слов)` }
    : dueTotal && mostDue ? { deck: mostDue, label: "Повторить" }
    : newTotal && mostNew ? { deck: mostNew, label: "Учить новые" }
    : null;

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, gap: 18 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && ready} onRefresh={() => { void refresh(); setNow(new Date()); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.pad}>
          <View style={styles.bar}>
            <RoundBtn glyph="back" label="Назад" onPress={() => goBack("/")} />
            <RoundBtn glyph="plus" label="Новая колода" tone="accent" onPress={() => setCreating(true)} />
          </View>
          <Animated.View entering={FadeInDown.duration(520)} style={{ marginTop: 18, gap: 8 }}>
            <Txt v="eyebrow">Флеш-карточки</Txt>
            <Txt v="h1">
              Слова, которые{"\n"}<Txt v="h1" serif style={{ color: t.acc, fontSize: 42, lineHeight: 44 }}>остаются</Txt>
            </Txt>
            <Txt color="muted" style={{ maxWidth: 230 }}>Что знаешь — возвращается реже, что забываешь — чаще. Десять минут в день.</Txt>
          </Animated.View>
          <View style={styles.fox} pointerEvents="none">
            <Floating source={FOX} w={84} h={84} amp={7} />
          </View>
        </View>

        <View style={styles.pad}>
          {!ready ? <Skeleton h={190} r={26} /> : (
            <Animated.View entering={FadeInDown.delay(80).springify().damping(18)}>
              <Card enamel="navy">
                <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)" }}>Сегодня</Txt>
                      {streak > 0 ? (
                        <View style={styles.streak}>
                          <Glyph name="flame" size={13} color={t.gold} fill="rgba(246,196,95,0.3)" />
                          <Txt v="tiny" style={{ color: t.gold }}>{`${streak} ${streak === 1 ? "день" : "дн."} подряд`}</Txt>
                        </View>
                      ) : null}
                    </View>
                    {fresh ? (
                      <>
                        <Txt v="h3" color="white">С чего начать</Txt>
                        <Txt v="small" noTranslate style={{ color: "rgba(255,255,255,0.78)" }}>{trf("«#» — # новых слов: значение, пример и перевод. Дальше карточки сами вернутся, когда их пора повторить.", tr(starter?.title ?? ""), starter?.newPerDay ?? 10)}</Txt>
                      </>
                    ) : dueTotal ? (
                      <>
                        <Txt v="h3" color="white">{`Слова к повторению: ${dueTotal}`}</Txt>
                        <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>{mostDue ? `Больше всего — в колоде «${mostDue.title}».` : ""}</Txt>
                      </>
                    ) : (
                      <>
                        <Txt v="h3" color="white">Слова на сегодня повторены</Txt>
                        <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>{newTotal ? `Можно взять новые: ${newTotal}.` : "Новые карточки и повторения появятся завтра. Регулярность важнее объёма."}</Txt>
                      </>
                    )}
                  </View>
                  <TodayRing done={doneToday} total={Math.max(target, 1)} />
                </View>
                {next ? (
                  <Press onPress={() => openDeck(next.deck.id, true)} haptic="medium" style={styles.cta}>
                    <Glyph name="flip" size={18} color={DAY_THEME.onCta} />
                    <Txt v="title" style={{ color: DAY_THEME.onCta }}>{next.label}</Txt>
                  </Press>
                ) : null}
              </Card>
            </Animated.View>
          )}
        </View>

        {ready && !fresh ? (
          <View style={styles.pad}>
            <Activity days={days} now={now} streak={streak} />
          </View>
        ) : null}

        <Section title="Готовые колоды">
          {builtin.map((d, i) => <DeckCard key={d.id} deck={d} s={summaries.get(d.id)!} index={i} />)}
        </Section>

        {lessons.length ? (
          <Section title="Карточки уроков">
            {lessons.map((d, i) => <DeckCard key={d.id} deck={d} s={summaries.get(d.id)!} index={i} />)}
          </Section>
        ) : null}

        <Section title="Мои колоды" action={mine.length ? "Новая колода" : undefined} onAction={() => setCreating(true)}>
          {mine.length ? mine.map((d, i) => <DeckCard key={d.id} deck={d} s={summaries.get(d.id)!} index={i} />) : (
            <Press onPress={() => setCreating(true)} scale={0.98}>
              <View style={[styles.empty, { borderColor: t.line2 }]}>
                <View style={[styles.emptyIco, { backgroundColor: t.infoBg }]}><Glyph name="plus" size={22} color={t.accent} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="title">Своих колод пока нет</Txt>
                  <Txt v="small" color="muted">Вставь список «термин — значение» или попроси ИИ собрать карточки по теме или по твоему конспекту.</Txt>
                </View>
              </View>
            </Press>
          )}
        </Section>

        <View style={styles.pad}>
          <Press onPress={() => router.push(href("/review"))} scale={0.98}>
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={[styles.emptyIco, { backgroundColor: reviewDue ? t.warnBg : t.infoBg }]}>
                <Glyph name="target" size={22} color={reviewDue ? t.warn : t.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="title">{reviewDue ? `Ошибки к повторению: ${reviewDue}` : "Повторение ошибок"}</Txt>
                <Txt v="small" color="muted">{reviewTotal ? "Вопросы из моков и уроков, где ты ошибся, — по тому же расписанию." : "Вопросы, где ты ошибся в моках и уроках, — отдельные карточки по тому же расписанию."}</Txt>
              </View>
              <Glyph name="right" size={18} color={t.faint} />
            </Card>
          </Press>
        </View>
      </ScrollView>

      <NewDeckSheet open={creating} onClose={() => setCreating(false)} count={mine.length} />
    </View>
  );
}

function Section({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: ReactNode }) {
  return (
    <View style={[styles.pad, { gap: 10 }]}>
      <View style={styles.head}>
        <Txt v="h3">{title}</Txt>
        {action && onAction ? (
          <Press onPress={onAction} haptic="select" style={{ paddingVertical: 6, paddingLeft: 8 }}>
            <Txt v="small" color="accent">{action}</Txt>
          </Press>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const ACircle = Animated.createAnimatedComponent(Circle);

/** Кольцо дня: сколько карточек уже повторено из запланированных на сегодня. */
function TodayRing({ done, total, size = 104 }: { done: number; total: number; size?: number }) {
  const { t } = useTheme();
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => { p.set(withTiming(Math.min(1, done / total), { duration: 1100, easing: Easing.out(Easing.cubic) })); }, [done, total, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.get()) }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }} accessible accessibilityLabel={`Сегодня повторено ${done} из ${total}`}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke={t.acc} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
      </Svg>
      <Txt v="h2" color="white">{done}</Txt>
      <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)", marginTop: -2 }}>{`из ${total}`}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 18 },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  fox: { position: "absolute", right: 12, top: 150 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  streak: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: "rgba(246,196,95,0.14)" },
  cta: { marginTop: 16, minHeight: 50, borderRadius: 16, backgroundColor: "#ffffff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18 },
  empty: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 22, borderWidth: 1.5, borderStyle: "dashed", padding: 16 },
  emptyIco: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center" },
});
