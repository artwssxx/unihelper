import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { REPEAT } from "@/lib/coins";
import { fmtNum, fmtOf } from "@/lib/format";
import { refreshCoins, useCoins } from "~/lib/coins";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Floating, Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { loadResult, pendingItems } from "~/features/mocks/api";
import { SECTION_TITLE, fmtTime, historyOf, isPartial, runParams, scopeLabel, scoreText, shortDate } from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { nav } from "~/features/mocks/nav";
import { PartsBreakdown, Transcripts } from "~/features/mocks/listenResult";
import { Burst, DomainBars, Gauge, ReviewList, SatContextCard, Tips, Tiles, useCountUp } from "~/features/mocks/result";
import { RoundButton, goBack } from "~/features/mocks/ui";
import type { MockHistoryItem, MockResult, ReviewItem, StoredResult } from "~/features/mocks/types";

const COIN = require("../../../assets/renders/coin.webp");

// Результат мока: балл «набирается» на дуге-шкале (диапазон и «примерная оценка»), разбор по темам и ответам.
// Разбор хранится на телефоне, где проходил мок (как у сайта — в браузере); балл есть в истории аккаунта.

export default function ResultScreen() {
  const ins = useSafeAreaInsets();
  const { id = "", fresh } = useLocalSearchParams<{ id?: string; fresh?: string }>();
  const { me } = useData();
  const [r, setR] = useState<StoredResult | null | undefined>(undefined);
  const [pending, setPending] = useState<MockHistoryItem[]>([]);
  const isFresh = fresh === "1";

  useEffect(() => {
    let off = false;
    loadResult(id).then((x) => !off && setR(x));
    pendingItems().then((p) => !off && setPending(p));
    return () => { off = true; };
  }, [id]);
  useEffect(() => {
    if (!isFresh) return;
    const a = setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 700);
    // Монеты начисляет сервер при сдаче; уточняем баланс ещё раз, когда история дойдёт до аккаунта.
    const b = setTimeout(() => refreshCoins(), 3500);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [isFresh]);

  const history = historyOf(me, pending);
  const close = () => goBack("/mocks");
  // Ссылка на результат Writing (из уведомления или сайта) — у Writing свой экран результата.
  const item = history.find((h) => h.attemptId === id) ?? null;
  useEffect(() => {
    if (r === null && item?.section === "writing") router.replace({ pathname: "/mocks/writing", params: { id } } as never);
  }, [r, item?.section, id]);

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: ins.bottom + 32, gap: 16 }} showsVerticalScrollIndicator={false}>
        <View style={styles.bar}>
          <RoundButton glyph="close" label="Закрыть" onPress={close} />
          <RoundButton glyph="history" label="История попыток" onPress={() => nav.history()} />
        </View>
        {r === undefined ? (
          <View style={{ gap: 14 }}>
            <Skeleton h={18} w="40%" />
            <Skeleton h={30} w="70%" />
            <Skeleton h={300} r={26} />
            <Skeleton h={160} r={24} />
          </View>
        ) : r ? (
          <Full r={r} fresh={isFresh} history={history} />
        ) : (
          <NotHere item={item} />
        )}
      </ScrollView>
    </View>
  );
}

function Full({ r, fresh, history }: { r: StoredResult; fresh: boolean; history: MockHistoryItem[] }) {
  const { t } = useTheme();
  const res = r.result;
  const partial = isPartial(res.scope);
  const prev = previousAttempt(history, res, r.finishedAt);
  const tiles = [
    { label: "Верно", value: fmtOf(res.raw.correct, res.raw.total) },
    { label: "На вопрос", value: fmtTime(res.avgTimeSec) },
    res.exam === "sat" && !partial ? { label: "Модуль 2", value: res.module2Path === "hard" ? "сложный" : "лёгкий" } : { label: "Режим", value: res.mode === "hard" ? "хард" : "лёгкий" },
  ];
  const retry = () => nav.run(runParams(res.exam, res.section, res.scope ?? { kind: "full" }), true);
  const listening = res.section === "listening";
  return (
    <>
      <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 4 }}>
        <Txt v="eyebrow">{partial ? `Результат · ${scopeLabel(res.scope)}` : "Результат мока"}</Txt>
        <Txt v="h1">{SECTION_TITLE[res.section]}</Txt>
        <Txt v="small" color="faint">{shortDate(r.finishedAt)}</Txt>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(560)}>
        <Card enamel="navy">
          <View style={{ gap: 16 }}>
            <Score res={res} partial={partial} />
            <Tiles items={tiles} />
            {prev ? (
              <View style={styles.prev}>
                <Glyph name="trend" size={16} color="rgba(255,255,255,0.7)" />
                <Txt v="small" style={{ flex: 1, color: "rgba(255,255,255,0.82)" }}>{prev}</Txt>
              </View>
            ) : null}
          </View>
          {fresh ? <Burst /> : null}
        </Card>
      </Animated.View>

      <Txt v="small" color="muted" style={{ paddingHorizontal: 4 }}>
        {partial
          ? "Часть мока: уровень 1–9 по этой части — ориентир, а не балл экзамена. В профиль и графики не идёт."
          : res.mode === "hard"
            ? "Хард-режим: балл добавлен в силу профиля с пометкой «по моку». Для требований вузов он не используется."
            : "Лёгкий режим: балл тренировочный и в силу профиля не идёт."}
      </Txt>

      {res.exam === "sat" && !partial && res.scoreLow != null && res.scoreHigh != null && (res.section === "math" || res.section === "rw") ? (
        <Animated.View entering={FadeInDown.delay(120).duration(500)}>
          <SatContextCard low={res.scoreLow} high={res.scoreHigh} section={res.section} />
        </Animated.View>
      ) : null}

      {fresh ? <CoinsCard finishedAt={r.finishedAt} /> : null}

      {res.domains.length ? (
        <Animated.View entering={FadeInDown.delay(160).duration(500)}><DomainBars domains={res.domains} /></Animated.View>
      ) : null}
      <Animated.View entering={FadeInDown.delay(220).duration(500)}><Tips tips={res.tips} /></Animated.View>
      {listening ? (
        <Animated.View entering={FadeInDown.delay(200).duration(500)}><PartsBreakdown review={res.review} /></Animated.View>
      ) : null}
      {res.review.length ? (
        <Animated.View entering={FadeInDown.delay(280).duration(500)}><ReviewList items={res.review} nums={listening ? listeningNums(res.review) : undefined} /></Animated.View>
      ) : null}
      {listening && res.transcripts?.length ? (
        <Animated.View entering={FadeInDown.delay(320).duration(500)}><Transcripts parts={res.transcripts} review={res.review} /></Animated.View>
      ) : null}

      <View style={{ gap: 10, marginTop: 4 }}>
        <Button title="Пройти ещё раз" onPress={retry} icon={<Glyph name="retry" size={18} color={t.onCta} />} />
        <Button title={fresh ? "К мокам" : "Назад"} kind="ghost" onPress={() => goBack("/mocks")} />
      </View>
    </>
  );
}

/** Главный балл: SAT — диапазон 200–800, IELTS — band, часть — уровень 1–9. Всегда «примерная оценка». */
function Score({ res, partial }: { res: MockResult; partial: boolean }) {
  const sat = res.exam === "sat" && !partial && res.scoreLow != null && res.scoreHigh != null;
  const single = partial ? res.level ?? 1 : res.band ?? 0;
  const lowN = useCountUp(sat ? res.scoreLow! : single, { from: sat ? 200 : 0, step: sat ? 10 : 0.5 });
  const highN = useCountUp(sat ? res.scoreHigh! : single, { from: sat ? 200 : 0, step: sat ? 10 : 0.5 });
  const label = partial ? "Уровень по части, 1–9" : sat ? "Примерный балл секции" : "Примерный band";
  const value = sat ? `${lowN}–${highN}` : fmtNum(lowN);
  return (
    <View>
      <Gauge min={sat ? 200 : partial ? 1 : 0} max={sat ? 800 : 9} low={sat ? res.scoreLow! : single} high={sat ? res.scoreHigh! : single}>
        <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>{label}</Txt>
        <Txt style={[styles.score, { fontSize: sat ? 38 : 52, lineHeight: sat ? 44 : 58 }]} accessibilityLabel={`примерно ${value}`}>
          <Txt style={[styles.approx]}>≈ </Txt>{value}
        </Txt>
        <Animated.View entering={ZoomIn.delay(1500).springify().damping(13)} style={[styles.badge, { backgroundColor: "rgba(255,255,255,0.14)" }]}>
          <Txt v="tiny" color="white">примерная оценка</Txt>
        </Animated.View>
      </Gauge>
      <Txt v="tiny" style={{ color: "rgba(255,255,255,0.55)", textAlign: "center", marginTop: 6 }}>
        {partial ? "Ориентир по части, не балл экзамена." : "Не официальный балл."}
      </Txt>
    </View>
  );
}

/** Монеты за мок: начисляет сервер (до 2 раз в день); показываем то, что пришло после сдачи, и баланс. */
function CoinsCard({ finishedAt }: { finishedAt: string }) {
  const { t } = useTheme();
  const coins = useCoins();
  const since = Date.parse(finishedAt) - 120_000;
  const earned = (coins?.history ?? []).filter((h) => h.delta > 0 && Date.parse(h.at) >= since).reduce((s, h) => s + h.delta, 0);
  return (
    <Animated.View entering={FadeInDown.delay(600).duration(520)}>
      <Press onPress={() => router.push("/coins")} scale={0.98}>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Floating source={COIN} w={54} h={60} amp={5} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="title">{earned > 0 ? `+${earned} UniCoins` : `+${REPEAT.mock} UniCoins за мок`}</Txt>
            <Txt v="small" color="muted">
              {earned > 0 ? "Начислено за этот мок" : `Начисляются до ${REPEAT.mockPerDay} раз в день`}
              {coins ? ` · баланс ${coins.balance}` : ""}
            </Txt>
          </View>
          <Icon name="chevron" size={18} color={t.faint} />
        </Card>
      </Press>
    </Animated.View>
  );
}

/** Разбора на этом телефоне нет — показываем балл из истории аккаунта. */
function NotHere({ item }: { item: MockHistoryItem | null }) {
  const { t } = useTheme();
  const sc = item ? scoreText(item) : null;
  return (
    <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <Txt v="eyebrow">Результат мока</Txt>
        <Txt v="h1">{item ? SECTION_TITLE[item.section] : "Результат не найден"}</Txt>
        {item ? <Txt v="small" color="faint">{shortDate(item.finishedAt)}</Txt> : null}
      </View>
      {item && sc ? (
        <Card enamel="navy">
          <View style={{ gap: 6, alignItems: "center", paddingVertical: 10 }}>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>{item.part ?? "Примерная оценка"}</Txt>
            <Txt style={[styles.score, { fontSize: 38, lineHeight: 44 }]}>{sc.main}</Txt>
            {sc.sub ? <Txt v="small" style={{ color: "rgba(255,255,255,0.75)" }}>{sc.sub}</Txt> : null}
          </View>
        </Card>
      ) : null}
      <Card style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <Glyph name="doc" size={22} color={t.accent} />
        <Txt color="muted" style={{ flex: 1 }}>Разбор ответов хранится на устройстве, где ты проходил мок. Балл есть в истории попыток.</Txt>
      </Card>
      <Button title="История попыток" onPress={() => nav.history(true)} />
    </Animated.View>
  );
}

/** Номера вопросов Listening как на экзамене: в каждой части по 10 (Part 3 — вопросы 21–30). */
function listeningNums(review: ReviewItem[]): Record<string, number> {
  const seen: Record<string, number> = {};
  const out: Record<string, number> = {};
  for (const it of review) {
    const n = Number(/^Part (\d)/.exec(it.domain)?.[1] ?? 0);
    seen[it.domain] = (seen[it.domain] ?? 0) + 1;
    out[it.id] = n ? (n - 1) * 10 + seen[it.domain] : Object.keys(out).length + 1;
  }
  return out;
}

/** Прошлая попытка той же секции и части — одной фразой (как у сайта). */
function previousAttempt(history: MockHistoryItem[], res: MockResult, finishedAt: string): string | null {
  const part = isPartial(res.scope) ? scopeLabel(res.scope) : undefined;
  const prev = history
    .filter((h) => h.attemptId !== res.attemptId && h.section === res.section && h.status === "completed" && (h.part ?? undefined) === part && h.finishedAt < finishedAt)
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0];
  if (!prev) return null;
  const date = shortDate(prev.finishedAt);
  if (part) {
    if (prev.level == null || res.level == null) return null;
    const d = res.level - prev.level;
    return `Прошлая попытка (${date}): уровень ≈ ${fmtNum(prev.level)}${d ? `, сейчас ${d > 0 ? "выше" : "ниже"} на ${fmtNum(Math.abs(d))}` : ", столько же"}.`;
  }
  if (res.exam === "sat") {
    if (!prev.scoreLow || !prev.scoreHigh || !res.scoreLow || !res.scoreHigh) return null;
    const d = Math.round((res.scoreLow + res.scoreHigh) / 2 - (prev.scoreLow + prev.scoreHigh) / 2);
    return `Прошлая попытка (${date}): ≈ ${prev.scoreLow}–${prev.scoreHigh}${d ? `, сейчас ${d > 0 ? "выше" : "ниже"} примерно на ${Math.abs(d)}` : ", примерно столько же"}.`;
  }
  if (prev.band == null || res.band == null) return null;
  const d = res.band - prev.band;
  return `Прошлая попытка (${date}): band ≈ ${fmtNum(prev.band)}${d ? `, сейчас ${d > 0 ? "выше" : "ниже"} на ${fmtNum(Math.abs(d))}` : ", столько же"}.`;
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  prev: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)", paddingTop: 12 },
  score: { color: "#ffffff", fontFamily: FONT.heavy, letterSpacing: -1.2, marginTop: 2 },
  approx: { color: "rgba(255,255,255,0.6)", fontFamily: FONT.heavy, fontSize: 26 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 4 },
});
