import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppReview } from "@/lib/appReview";
import { Glyph, type GlyphName } from "~/features/activities/glyphs";
import { go, goBack, MiniBtn, Note, RoundBtn } from "~/features/activities/kit";
import { useActivities } from "~/features/activities/store";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { buildReview, changedSince } from "./model";
import { Reading } from "./Reading";
import { Actions, Headline, Points, RulesNote, Views } from "./ReviewView";
import { clearRunnerNote, retrySave, startReview, useRunner } from "./runner";
import { Sections } from "./Sections";

// Разбор всей заявки (как /review на сайте): оценки разделов считает код по данным ученика, ИИ пишет сводку
// как один читатель приёмной комиссии. Последний разбор хранится в аккаунте (appReview). Не шанс поступления.

const LETTER = require("../../../assets/renders/letter.webp");

/** Разбор из аккаунта: недостающие списки — пустые (данные могли сохраниться старой версией). */
function normalize(r: unknown): AppReview | undefined {
  if (!r || typeof r !== "object" || !Array.isArray((r as AppReview).sections)) return undefined;
  const x = r as AppReview;
  return { ...x, strengths: x.strengths ?? [], risks: x.risks ?? [], actions: x.actions ?? [], views: x.views ?? {}, headline: x.headline ?? "", spike: x.spike ?? "", source: x.source ?? "ai" };
}

const WHAT: [GlyphName, string][] = [
  ["eye", "Сводка и главная линия заявки — как её может увидеть один читатель"],
  ["flag", "Что сделать первым — по приоритету"],
  ["check", "Сильные стороны и риски со ссылками на твои данные"],
  ["layers", "Учёба, тесты, активности, эссе и список вузов — вместе"],
];

function Hint({ title, glyph, href }: { title: string; glyph: GlyphName; href: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={() => go(href)} haptic="select" scale={0.95} accessibilityRole="link" style={[styles.hint, { borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface2 }]}>
      <Glyph name={glyph} size={15} color={t.accent} width={2.2} />
      <Txt v="small">{title}</Txt>
      <Glyph name="chevron" size={14} color={t.faint} />
    </Press>
  );
}

export function AppReviewScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { ready, me, content, items, profile } = useActivities();
  const run = useRunner();
  const [pulling, setPulling] = useState(false);
  const review = normalize((me?.data as { appReview?: unknown } | undefined)?.appReview);
  const data = useMemo(
    () => (profile && me && content ? buildReview(profile, me.data as Record<string, unknown>, content.programs, items) : null),
    [profile, me, content, items],
  );
  const running = run.startedAt != null;
  const stale = Boolean(review && data && !running && changedSince(review.sections, data.sections));

  const onRefresh = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };

  const body = () => {
    if (!ready || (profile && !data)) {
      return (
        <>
          <Card enamel="navy" style={{ gap: 14 }}>
            <Skeleton w="30%" h={12} /><Skeleton w="75%" h={20} />
            {[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ gap: 6 }}><Skeleton w="50%" h={14} /><Skeleton h={7} /></View>)}
          </Card>
          <Skeleton h={54} r={16} />
        </>
      );
    }
    if (!profile || !data) {
      return (
        <Card style={{ gap: 12 }}>
          <Txt v="h3">Сначала — анкета</Txt>
          <Txt v="small" color="muted">Разбор строится по анкете: оценки, тесты, цели. Заполни её — и вернись сюда.</Txt>
          <Button title="Открыть анкету" onPress={() => go("/quiz")} />
        </Card>
      );
    }
    const essaysUnchecked = data.counts.essays > 0 && data.sections.find((x) => x.section === "essays")?.score == null;
    const missing = data.counts.items === 0 || data.counts.essays === 0 || data.counts.mine === 0;
    return (
      <>
        <Animated.View entering={FadeInDown.delay(60).duration(460)}>
          <Sections shown={review?.sections ?? data.sections} live={review ? data.sections : undefined} prev={run.prev} />
        </Animated.View>

        {stale && <Note kind="warn" glyph="history">С момента разбора твои данные изменились — оценки разделов сейчас другие. Обнови разбор, чтобы сводка совпадала.</Note>}

        {(essaysUnchecked || missing) && (
          <Animated.View entering={FadeInDown.delay(100).duration(460)}>
            <Card style={{ gap: 12, padding: 16 }}>
              {essaysUnchecked && <Txt v="small" color="muted">Эссе есть, но ещё не проверено — проверь его, и раздел «Эссе» получит оценку.</Txt>}
              {missing && <Txt v="small" color="muted">Разбор точнее, когда заполнено всё:</Txt>}
              <View style={styles.hints}>
                {data.counts.items === 0 && <Hint title="Активности и награды" glyph="target" href="/activities" />}
                {(data.counts.essays === 0 || essaysUnchecked) && <Hint title={essaysUnchecked ? "Проверить эссе" : "Эссе"} glyph="pen" href="/essays" />}
                {data.counts.mine === 0 && <Hint title="Мой список вузов" glyph="grad" href="/programs" />}
              </View>
            </Card>
          </Animated.View>
        )}

        {running ? (
          <Animated.View entering={FadeInDown.duration(300)}><Reading startedAt={run.startedAt as number} /></Animated.View>
        ) : (
          <View style={{ gap: 8 }}>
            <Button title={review ? "Обновить разбор" : "Сделать разбор"} icon={<Glyph name="spark" size={19} color={t.onCta} width={2.2} />} onPress={() => void startReview(data, review)} />
            <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>До 3 разборов в день · обычно 20–40 секунд</Txt>
          </View>
        )}

        {run.error && <Note kind="bad" onClose={clearRunnerNote}>{run.error}</Note>}
        {run.limited && <Note kind="warn" onClose={clearRunnerNote}>Лимит разборов на сегодня исчерпан — показана сводка по оценкам разделов. Завтра можно снова с ИИ.</Note>}
        {run.unsaved && (
          <Note kind="warn" glyph="cloud" action={<MiniBtn title="Сохранить ещё раз" glyph="refresh" onPress={() => void retrySave()} />}>
            Разбор готов, но не сохранился в аккаунте — без сети он пропадёт при следующем обновлении.
          </Note>
        )}

        {review ? (
          <>
            <RulesNote review={review} />
            <Animated.View key={review.at} entering={FadeInDown.duration(480)}><Headline review={review} /></Animated.View>
            <Animated.View entering={FadeInDown.delay(80).duration(480)}><Actions review={review} /></Animated.View>
            <Animated.View entering={FadeInDown.delay(140).duration(480)}><Points kind="strengths" points={review.strengths} data={data} /></Animated.View>
            <Animated.View entering={FadeInDown.delay(200).duration(480)}><Points kind="risks" points={review.risks} data={data} /></Animated.View>
            <Animated.View entering={FadeInDown.delay(260).duration(480)}><Views review={review} /></Animated.View>
          </>
        ) : !running && (
          <Animated.View entering={FadeInDown.delay(140).duration(460)}>
            <Card style={{ gap: 14 }}>
              <Txt v="h3">Что будет в разборе</Txt>
              {WHAT.map(([g, text]) => (
                <View key={text} style={styles.what}>
                  <View style={[styles.whatIco, { backgroundColor: t.infoBg }]}><Glyph name={g} size={17} color={t.accent} /></View>
                  <Txt v="small" style={{ flex: 1 }}>{text}</Txt>
                </View>
              ))}
              <Txt v="tiny" color="faint">ИИ не обещает поступление, не называет шансов и не пишет текст за тебя — он показывает, что видно в заявке и что сделать дальше. Решение — за тобой и семьёй.</Txt>
            </Card>
          </Animated.View>
        )}
      </>
    );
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
        </View>

        <View>
          <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 8, paddingRight: 100 }}>
            <Txt v="eyebrow">Разбор заявки</Txt>
            <Txt v="h1">Заявка глазами <Txt v="h1" serif style={{ color: t.acc, fontSize: 40, lineHeight: 42 }}>читателя</Txt></Txt>
          </Animated.View>
          <Txt v="small" color="muted" style={{ marginTop: 8 }}>Учёба, тесты, активности, эссе и список вузов вместе: что уже сильное, где риски и что сделать первым. Оценки разделов считает код по твоим данным, ИИ пишет сводку как один читатель приёмной комиссии. Это не шанс поступления.</Txt>
          <View style={styles.letter} pointerEvents="none"><Floating source={LETTER} w={104} h={84} amp={7} /></View>
        </View>

        {body()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  letter: { position: "absolute", right: -4, top: 4 },
  hints: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hint: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  what: { flexDirection: "row", alignItems: "center", gap: 12 },
  whatIco: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
});
