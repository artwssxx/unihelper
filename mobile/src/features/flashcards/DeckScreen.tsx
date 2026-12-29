import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInUp, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { flashStreak, intervals, modeFor, pkey, planStudy, studyDay, type Deck, type StudyMode } from "@/lib/flashcards";
import { AGAIN, GOOD, HARD, type Rating } from "@/lib/fsrs";
import { fmtDate } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Confetti } from "./Confetti";
import { DeckBadge } from "./DeckCard";
import { isOwn, useDecks } from "./decks";
import { EditDeckSheet } from "./EditDeckSheet";
import { Glyph, type GlyphName } from "./glyphs";
import { Bar, ChipRow, RoundBtn, alpha, goBack, hhmm } from "./kit";
import { flushPractice, rateFlash, useFlushOnLeave, usePractice } from "./practice";
import { ChoiceQuestion, DIR_OF, FlipCard, GRADES, RateButtons, TypeQuestion, gradeColor, type Kind } from "./StudyCard";

const MODES: { key: StudyMode; label: string; glyph: GlyphName }[] = [
  { key: "mix", label: "Смешанно", glyph: "mix" },
  { key: "flip", label: "Перевернуть", glyph: "flip" },
  { key: "reverse", label: "Обратная сторона", glyph: "reverse" },
  { key: "choice", label: "Выбор из четырёх", glyph: "choice" },
  { key: "type", label: "Впиши слово", glyph: "keyboard" },
];

type Phase = "intro" | "study" | "done";
type Tally = Record<Rating, number>;
const ZERO: Tally = { 1: 0, 2: 0, 3: 0, 4: 0 };

/** Колода: что на сегодня, вид вопросов, занятие карточка за карточкой и итог. */
export default function DeckScreen() {
  const { deck: id, start } = useLocalSearchParams<{ deck: string; start?: string }>();
  const { view, ready } = usePractice();
  const { all } = useDecks(view);
  const deck = all.find((d) => d.id === id);
  const [phase, setPhase] = useState<Phase>(start ? "study" : "intro");
  const [mode, setMode] = useState<StudyMode>("mix");
  const [extraNew, setExtraNew] = useState(0);
  const [session, setSession] = useState(0);
  const [tally, setTally] = useState<Tally>(ZERO);
  const [now, setNow] = useState(() => new Date());
  const [editing, setEditing] = useState(false);
  useFlushOnLeave();

  const studyDeck = useMemo(() => (deck && extraNew ? { ...deck, newPerDay: deck.newPerDay + extraNew } : deck), [deck, extraNew]);
  const plan = useMemo(() => (studyDeck ? planStudy(studyDeck, view.flash ?? {}, view.flashDays?.[studyDay(now)], now) : null), [studyDeck, view.flash, view.flashDays, now]);

  // Карточки на сейчас кончились — итог занятия (или снова экран колоды, если ничего не ответили).
  const cur: Phase = phase === "study" && plan && !plan.card ? (session > 0 ? "done" : "intro") : phase;

  const stop = useCallback(() => {
    setPhase(session > 0 ? "done" : "intro");
    void flushPractice();
  }, [session]);

  // «Назад» на Android во время занятия — к итогу, а не прочь с экрана.
  useEffect(() => {
    if (cur !== "study") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { stop(); return true; });
    return () => sub.remove();
  }, [cur, stop]);

  const startStudy = () => { setNow(new Date()); setSession(0); setTally(ZERO); setPhase("study"); };
  const onRate = (r: Rating) => {
    if (!deck || !plan?.card) return;
    const at = new Date();
    rateFlash(deck, plan.card, r, at);
    setTally((x) => ({ ...x, [r]: x[r] + 1 }));
    setSession((n) => n + 1);
    setNow(at);
  };

  if (!ready || !plan) {
    return (
      <Shell>
        {!ready ? <View style={{ gap: 14 }}><Skeleton h={80} r={22} /><Skeleton h={120} r={22} /><Skeleton h={56} r={16} /></View> : <NotFound />}
      </Shell>
    );
  }
  if (!deck || !studyDeck) return <Shell><NotFound /></Shell>;

  if (cur === "study" && plan.card) {
    const kind: Kind = plan.isNew && mode === "mix" ? "flip" : modeFor(mode, deck, plan.card, now);
    return <Study deck={deck} plan={plan} kind={kind} session={session} onRate={onRate} onClose={stop} />;
  }
  if (cur === "done") {
    return (
      <Done
        deck={deck}
        session={session}
        tally={tally}
        streak={flashStreak(view.flashDays ?? {}, now)}
        nextAt={plan.nextAt}
        canMore={deck.cards.some((c) => !view.flash?.[pkey(deck.id, c.id)])}
        onMore={() => { setExtraNew((x) => x + 10); startStudy(); }}
        onAgain={startStudy}
        onBack={() => setPhase("intro")}
      />
    );
  }
  return (
    <>
      <Intro
        deck={deck}
        plan={plan}
        mode={mode}
        setMode={setMode}
        progress={view.flash ?? {}}
        onStart={startStudy}
        onMore={() => { setExtraNew((x) => x + 10); startStudy(); }}
        onCheck={() => setNow(new Date())}
        onEdit={isOwn(deck) ? () => setEditing(true) : undefined}
      />
      {isOwn(deck) ? <EditDeckSheet deck={deck} open={editing} onClose={() => setEditing(false)} onDeleted={() => setTimeout(() => goBack("/flashcards"), 280)} /> : null}
    </>
  );
}

type Plan = ReturnType<typeof planStudy>;

function Shell({ children }: { children: ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 18, gap: 18 }}>
        <RoundBtn glyph="back" label="Назад" onPress={() => goBack("/flashcards")} />
        {children}
      </View>
    </View>
  );
}

function NotFound() {
  return (
    <Card style={{ gap: 10 }}>
      <Txt v="h3">Такой колоды нет</Txt>
      <Txt color="muted">Возможно, её удалили на другом устройстве.</Txt>
      <Button title="Все колоды" onPress={() => goBack("/flashcards")} />
    </Card>
  );
}

// ───── Экран колоды ─────

function Intro({ deck, plan, mode, setMode, progress, onStart, onMore, onCheck, onEdit }: {
  deck: Deck; plan: Plan; mode: StudyMode; setMode: (m: StudyMode) => void; progress: Record<string, { dueAt: string }>;
  onStart: () => void; onMore: () => void; onCheck: () => void; onEdit?: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const own = isOwn(deck);
  const [all, setAll] = useState(false);
  const unseen = deck.cards.some((c) => !progress[pkey(deck.id, c.id)]);
  const seen = deck.cards.filter((c) => progress[pkey(deck.id, c.id)]).length;
  const list = all ? deck.cards : deck.cards.slice(0, 12);
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, gap: 18 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.pad, styles.bar]}>
          <RoundBtn glyph="back" label="Все колоды" onPress={() => goBack("/flashcards")} />
          {onEdit ? <RoundBtn glyph="pen" label="Редактировать колоду" onPress={onEdit} /> : null}
        </View>

        <Animated.View entering={FadeInDown.duration(480)} style={[styles.pad, { gap: 10 }]}>
          <DeckBadge deck={deck} size={58} />
          <Txt v="eyebrow">{`${deck.topic ?? "Карточки"} · карточек: ${deck.cards.length}`}</Txt>
          <Txt v={deck.title.length > 26 ? "h2" : "h1"} noTranslate={own}>{deck.title}</Txt>
          {deck.description ? <Txt color="muted" noTranslate={own}>{deck.description}</Txt> : null}
          {deck.source === "ai" ? (
            <View style={[styles.note, { backgroundColor: alpha(t.acc, 0.14) }]}>
              <Glyph name="wand" size={16} color={t.acc} />
              <Txt v="small" style={{ color: t.acc, flex: 1 }}>Собрано ИИ — проверь карточки перед тем, как учить.</Txt>
            </View>
          ) : null}
          <View style={{ gap: 6, marginTop: 4 }}>
            <Bar share={deck.cards.length ? seen / deck.cards.length : 0} color={t.acc} />
            <Txt v="tiny" color="faint">{`Изучено ${seen} из ${deck.cards.length}`}</Txt>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(80).duration(480)} style={[styles.pad, styles.tiles]}>
          <Tile n={plan.counts.learning} label="Изучаются" color={t.warn} />
          <Tile n={plan.counts.review} label="К повторению" color={t.accent} />
          <Tile n={plan.counts.new} label="Новых" color={t.good} />
        </Animated.View>

        <View style={{ gap: 10 }}>
          <Txt v="small" color="muted" style={styles.pad}>Вид вопросов</Txt>
          <ChipRow items={MODES} value={mode} onChange={setMode} />
        </View>

        <View style={[styles.pad, { gap: 10 }]}>
          {plan.card ? (
            <Button title="Начать занятие" icon={<Glyph name="flip" size={18} color={t.onCta} />} onPress={onStart} />
          ) : (
            <Card style={{ gap: 12, alignItems: "center" }}>
              <View style={[styles.okIco, { backgroundColor: t.goodBg }]}><Glyph name="check" size={26} color={t.good} width={2.6} /></View>
              <Txt v="h3" style={{ textAlign: "center" }}>На сейчас всё повторено</Txt>
              <Txt color="muted" style={{ textAlign: "center" }}>
                {plan.nextAt ? `Следующая карточка — в ${hhmm(plan.nextAt)}: после ошибки она вернётся через 10 минут.` : "Новые карточки и повторения появятся завтра. Регулярность важнее объёма."}
              </Txt>
              <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                {plan.nextAt ? <Button kind="ghost" title="Проверить снова" onPress={onCheck} /> : null}
                {unseen ? <Button title="Ещё 10 новых" onPress={onMore} /> : null}
              </View>
            </Card>
          )}
        </View>

        <View style={[styles.pad, { gap: 10 }]}>
          <Txt v="h3">{`Все карточки: ${deck.cards.length}`}</Txt>
          <Card style={{ padding: 0, overflow: "hidden" }}>
            {list.map((c, i) => {
              const p = progress[pkey(deck.id, c.id)];
              return (
                <View key={c.id} style={[styles.cardRow, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="title" noTranslate>{c.front}</Txt>
                    <Txt v="small" color="muted" noTranslate numberOfLines={2}>{c.back}</Txt>
                  </View>
                  <Txt v="tiny" color={p ? "faint" : "accent"}>{p ? `повтор ${fmtDate(p.dueAt, { day: "numeric", month: "short" })}` : "новая"}</Txt>
                </View>
              );
            })}
            {deck.cards.length > list.length ? (
              <Press onPress={() => setAll(true)} haptic="select" style={[styles.more, { borderTopColor: t.line }]}>
                <Txt v="small" color="accent">{`Показать все: ${deck.cards.length}`}</Txt>
              </Press>
            ) : null}
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}

function Tile({ n, label, color }: { n: number; label: string; color: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: t.surface, borderColor: t.line }]}>
      <Txt v="h2" style={{ color: n ? color : t.faint }}>{n}</Txt>
      <Txt v="tiny" color="faint" numberOfLines={1}>{label}</Txt>
    </View>
  );
}

// ───── Занятие ─────

function Study({ deck, plan, kind, session, onRate, onClose }: { deck: Deck; plan: Plan; kind: Kind; session: number; onRate: (r: Rating) => void; onClose: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { view } = usePractice();
  const card = plan.card!;
  const state = view.flash?.[pkey(deck.id, card.id)]?.state;
  const left = plan.counts.learning + plan.counts.review + plan.counts.new;
  const total = session + left;
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ paddingTop: ins.top + 6, paddingHorizontal: 18, gap: 10 }}>
        <View style={styles.studyTop}>
          <RoundBtn glyph="close" label="Закончить занятие" onPress={onClose} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
              <Txt v="small" color="muted" numberOfLines={1} style={{ flex: 1 }} noTranslate={isOwn(deck)}>{deck.title}</Txt>
              <Txt v="small">{`${session} из ${total}`}</Txt>
            </View>
            <Bar share={total ? session / total : 0} color={t.acc} />
          </View>
        </View>
        <View style={styles.counts}>
          <Count n={plan.counts.new} label="новых" color={t.good} on={plan.isNew} />
          <Count n={plan.counts.review} label="повторить" color={t.accent} on={state === "review"} />
          <Count n={plan.counts.learning} label="изучаются" color={t.warn} on={state === "learning"} />
        </View>
      </View>
      {/* Своё состояние у каждой карточки: новая всегда начинается с лицевой стороны. */}
      <Round key={`${card.id}-${session}`} deck={deck} plan={plan} kind={kind} onRate={onRate} />
    </View>
  );
}

function Round({ deck, plan, kind, onRate }: { deck: Deck; plan: Plan; kind: Kind; onRate: (r: Rating) => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { view } = usePractice();
  const card = plan.card!;
  const [shown, setShown] = useState(false);
  const [auto, setAuto] = useState<Rating | null>(null);
  const fly = useSharedValue(0);
  const iv = useMemo(() => intervals(view.flash?.[pkey(deck.id, card.id)], new Date()), [view.flash, deck.id, card.id]);
  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setShown((s) => !s);
  };

  if (kind === "flip" || kind === "reverse") {
    return (
      <>
        <View style={styles.stage}>
          <View style={styles.cardBox}>
            <View style={[styles.ghost, styles.ghost2, { backgroundColor: t.surface2, borderColor: t.line2 }]} />
            <View style={[styles.ghost, { backgroundColor: t.surface, borderColor: t.line2 }]} />
            <FlipCard card={card} kind={kind} isNew={plan.isNew} shown={shown} onToggle={toggle} fly={fly} onRate={onRate} iv={iv} />
          </View>
        </View>
        <View style={[styles.bottom, { paddingBottom: ins.bottom + 14 }]}>
          {shown ? (
            <RateButtons iv={iv} onPick={(r) => fly.set(DIR_OF[r])} />
          ) : (
            <Animated.View entering={FadeIn.duration(180)}>
              <Button title="Показать ответ" icon={<Glyph name="flip" size={18} color={t.onCta} />} onPress={toggle} />
            </Animated.View>
          )}
        </View>
      </>
    );
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.springify().damping(17)}>
          {kind === "choice" ? (
            <ChoiceQuestion deck={deck} card={card} isNew={plan.isNew} onAnswered={setAuto} />
          ) : (
            <TypeQuestion card={card} isNew={plan.isNew} onAnswered={setAuto} />
          )}
        </Animated.View>
      </ScrollView>
      {auto ? (
        <Animated.View entering={FadeInUp.duration(220)} style={[styles.bottom, { paddingBottom: ins.bottom + 14, gap: 10 }]}>
          <Button title={`Дальше · вернётся через ${auto === GOOD ? iv.good : auto === HARD ? iv.hard : iv.again}`} onPress={() => onRate(auto)} />
          {auto !== AGAIN ? (
            <Press onPress={() => onRate(AGAIN)} haptic="select" style={{ alignSelf: "center", paddingVertical: 6, paddingHorizontal: 10 }}>
              <Txt v="small" color="accent">Угадал — повторить скоро</Txt>
            </Press>
          ) : null}
        </Animated.View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function Count({ n, label, color, on }: { n: number; label: string; color: string; on?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.count, { backgroundColor: on ? alpha(color, 0.16) : t.fill, borderColor: on ? alpha(color, 0.5) : "transparent" }]}>
      <Txt v="small" style={{ color }}>{n}</Txt>
      <Txt v="tiny" color="faint">{label}</Txt>
    </View>
  );
}

// ───── Итог ─────

function Done({ deck, session, tally, streak, nextAt, canMore, onMore, onAgain, onBack }: {
  deck: Deck; session: number; tally: Tally; streak: number; nextAt: string | null; canMore: boolean; onMore: () => void; onAgain: () => void; onBack: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const known = tally[GOOD] + tally[4];
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    void flushPractice();
  }, []);
  const max = Math.max(1, ...Object.values(tally));
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, paddingHorizontal: 18, gap: 18 }} showsVerticalScrollIndicator={false}>
        <View style={styles.bar}>
          <RoundBtn glyph="back" label="К колоде" onPress={onBack} />
        </View>
        <Animated.View entering={FadeInDown.springify().damping(15)} style={{ alignItems: "center", gap: 8, marginTop: 10 }}>
          <View style={[styles.medal, { backgroundColor: alpha(t.acc, 0.16), borderColor: alpha(t.acc, 0.5) }]}>
            <Txt v="num" style={{ color: t.acc }}>{session}</Txt>
          </View>
          <Txt v="eyebrow">{`Карточек за занятие: ${session}`}</Txt>
          <Txt v="h1" style={{ textAlign: "center" }}>
            Занятие{"\n"}<Txt v="h1" serif style={{ color: t.acc, fontSize: 42, lineHeight: 44 }}>закончено</Txt>
          </Txt>
          <Txt color="muted" style={{ textAlign: "center", maxWidth: 320 }}>
            {known === session ? "Всё вспомнил — эти карточки вернутся нескоро." : `Вспомнил: ${known} из ${session}. Остальные вернутся раньше — так и запоминается.`}
          </Txt>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).springify().damping(17)}>
          <Card style={{ gap: 12 }}>
            {GRADES.map((g) => (
              <View key={g.r} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Txt v="small" style={{ width: 70, color: gradeColor(g.r, t) }}>{g.label}</Txt>
                <View style={{ flex: 1 }}><Bar share={tally[g.r] / max} color={gradeColor(g.r, t)} h={8} /></View>
                <Txt v="title" style={{ width: 28, textAlign: "right" }}>{tally[g.r]}</Txt>
              </View>
            ))}
          </Card>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).springify().damping(17)}>
          <Card enamel="navy">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={[styles.flame, { backgroundColor: "rgba(246,196,95,0.16)" }]}>
                <Glyph name="flame" size={26} color={t.gold} fill="rgba(246,196,95,0.3)" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="h3" color="white">{`Серия: ${streak} ${streak === 1 ? "день" : "дн."} подряд`}</Txt>
                <Txt v="small" style={{ color: "rgba(255,255,255,0.75)" }}>
                  {nextAt ? `Следующая карточка — в ${hhmm(nextAt)}: после ошибки она вернётся через 10 минут.` : "Новые карточки и повторения появятся завтра. Регулярность важнее объёма."}
                </Txt>
              </View>
            </View>
          </Card>
        </Animated.View>

        <View style={{ gap: 10 }}>
          {nextAt ? <Button title="Проверить снова" icon={<Glyph name="clock" size={18} color={t.onCta} />} onPress={onAgain} /> : null}
          {canMore ? <Button kind={nextAt ? "ghost" : "primary"} title="Ещё 10 новых" onPress={onMore} /> : null}
          <Button kind="ghost" title="Все колоды" onPress={() => (router.canGoBack() ? router.back() : goBack("/flashcards"))} />
        </View>
        <Txt v="tiny" color="faint" style={{ textAlign: "center" }} noTranslate={isOwn(deck)}>{deck.title}</Txt>
      </ScrollView>
      <Confetti />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 18 },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  note: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  tiles: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, borderRadius: 20, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 12, gap: 2 },
  okIco: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  more: { borderTopWidth: 1, alignItems: "center", paddingVertical: 14 },
  studyTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  counts: { flexDirection: "row", gap: 8 },
  count: { flexDirection: "row", alignItems: "baseline", gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  stage: { flex: 1, marginHorizontal: 18, marginTop: 14, marginBottom: 26, justifyContent: "center" },
  cardBox: { width: "100%", aspectRatio: 0.72, maxHeight: "100%", alignSelf: "center" },
  ghost: { position: "absolute", left: 14, right: 14, top: 14, bottom: -10, borderRadius: 30, borderWidth: 1, opacity: 0.8 },
  ghost2: { left: 30, right: 30, top: 26, bottom: -20, opacity: 0.5 },
  bottom: { paddingHorizontal: 18 },
  medal: { width: 104, height: 104, borderRadius: 52, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  flame: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
