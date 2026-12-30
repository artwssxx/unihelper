import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Switch, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fmtNum } from "@/lib/format";
import {
  FULL_TITLE, STEP_TITLE, breakLeft, currentStep, fullSections, fullSummary, overallLabel,
  type FullKind, type FullSection, type FullStep,
} from "@/lib/mocks/fullMock";
import { limitLock, monthUsage } from "@/lib/mocks/limits";
import { LIMITS } from "@/lib/plans";
import { refreshCoins, useCoins } from "~/lib/coins";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { loadActive, pendingItems } from "~/features/mocks/api";
import { fmtTime, historyOf, shortDate } from "~/features/mocks/catalog";
import { flushFull, goStep, startFull, stepMode, useFullMocks } from "~/features/mocks/full";
import { Glyph, type GlyphName } from "~/features/mocks/glyphs";
import { nav } from "~/features/mocks/nav";
import { Tiles } from "~/features/mocks/result";
import { GlyphBadge, RoundButton, goBack } from "~/features/mocks/ui";
import type { MockHistoryItem } from "~/features/mocks/types";
import { loadWritingActive } from "~/features/writing/api";
import { goSpeaking, goWritingResult } from "~/features/writing/nav";
import { fmtDate } from "~/i18n/dates";

// Полный мок — как /mocks/full у сайта (components/mock/FullMockView.tsx): SAT (Reading and Writing → перерыв
// 10 минут → Math, итог 400–1600) или IELTS (Listening → Reading → Writing, по желанию Speaking; Overall по правилу
// ielts.org). ?new=sat|ielts — подготовка, ?id=<uuid> — ход, перерыв и итог. У каждой секции своя попытка с ID
// полного мока; ход — store.fullMocks (features/mocks/full.ts), продолжается после перезапуска.

const MINUTES: Record<FullSection, string> = { rw: "2 модуля · 64 мин", math: "2 модуля · 70 мин", listening: "4 части · около 30 мин", reading: "3 текста · 60 мин", writing: "2 задания · 60 мин", speaking: "3 части · около 12 мин" };
const GLYPH: Record<FullSection, GlyphName> = { rw: "text", math: "math", listening: "headphones", reading: "book", writing: "pen", speaking: "mic" };

export default function FullMockScreen() {
  const params = useLocalSearchParams<{ new?: string; id?: string }>();
  const kind = params.new === "sat" || params.new === "ielts" ? params.new : null;
  if (kind) return <Setup kind={kind} />;
  return <Progress id={typeof params.id === "string" ? params.id : null} />;
}

function Shell({ children }: { children: ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: ins.bottom + 32, gap: 16 }} showsVerticalScrollIndicator={false}>
        <RoundButton glyph="back" label="Назад" onPress={() => goBack("/mocks")} />
        {children}
      </ScrollView>
    </View>
  );
}

function stepScore(s: FullStep): string {
  if (s.low && s.high) return `≈ ${s.low}–${s.high}, примерная оценка`;
  if (typeof s.band === "number") return `band ≈ ${fmtNum(s.band)}, примерная оценка`;
  return s.section === "writing" ? "сдано, без оценки ИИ" : "сдано";
}

/** Секции по порядку; у SAT между ними — перерыв 10 минут. action — кнопка у секции (ход мока). */
function StepsList({ steps, kind, cur, action }: { steps: FullStep[]; kind: FullKind; cur: number | null; action?: (i: number) => ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {steps.map((s, i) => {
        const on = cur === i;
        const a = action?.(i);
        return (
          <View key={s.section} style={{ gap: 10 }}>
            {kind === "sat" && i === 1 ? (
              <View style={[styles.break, { borderLeftColor: t.line2 }]}>
                <Glyph name="timer" size={16} color={t.faint} />
                <Txt v="small" color="faint">Перерыв 10 минут</Txt>
              </View>
            ) : null}
            <Animated.View entering={FadeInDown.delay(80 + i * 60).duration(420)} style={[styles.step, { backgroundColor: t.surface, borderColor: on ? t.blue : t.line }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={[styles.stepNum, { backgroundColor: s.status === "done" ? t.goodBg : s.status === "interrupted" ? t.badBg : on ? t.blue : t.fill }]}>
                  {s.status === "done" ? <Glyph name="check" size={18} color={t.good} width={2.6} />
                    : s.status === "interrupted" ? <Glyph name="close" size={18} color={t.bad} width={2.6} />
                    : <Txt v="title" style={{ color: on ? "#ffffff" : t.muted }}>{i + 1}</Txt>}
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <Txt v="title">{STEP_TITLE[s.section]}</Txt>
                  <Txt v="small" color="muted">{s.status === "done" ? stepScore(s) : s.status === "interrupted" ? "прервано — без балла" : MINUTES[s.section]}</Txt>
                </View>
                <GlyphBadge glyph={GLYPH[s.section]} tone={kind === "sat" ? "blue" : "orange"} size={34} />
              </View>
              {a}
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

/** Подготовка: что будет, режим и Speaking; лимит Free. */
function Setup({ kind }: { kind: FullKind }) {
  const { t } = useTheme();
  const { me } = useData();
  const coins = useCoins();
  const [mode, setMode] = useState<"light" | "hard">("light");
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<MockHistoryItem[]>([]);
  useEffect(() => {
    void refreshCoins();
    pendingItems().then(setPending);
  }, []);
  const plan = me?.plan === "pro" ? "pro" : "free";
  // Хард: Pro или открытие за UniCoins (как у сайта; открытие тратится на каждую хард-секцию при старте).
  const hardOk = plan === "pro" || (coins?.unlocks.credits.hard_mock ?? 0) > 0;
  const effMode = hardOk ? mode : "light";
  const lock = limitLock(kind === "sat" ? "full-sat" : "full-ielts", monthUsage(historyOf(me, pending)), LIMITS[plan]);
  const steps: FullStep[] = fullSections(kind, speaking).map((section) => ({ section, status: "todo" }));

  const start = async () => {
    if (busy) return;
    setBusy(true);
    const f = await startFull(kind, effMode, kind === "ielts" && speaking);
    setBusy(false);
    nav.full({ id: f.id }, true);
    goStep(f, 0);
  };

  return (
    <Shell>
      <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
        <Txt v="eyebrow">Полный мок</Txt>
        <Txt v="h1">{FULL_TITLE[kind]}</Txt>
        <Txt color="muted">
          {kind === "sat"
            ? "Как на digital SAT: Reading and Writing, перерыв 10 минут, Math. Итог 400–1600 — сумма секций, примерная оценка."
            : "Как на IELTS: Listening, Reading и Writing подряд, по желанию — Speaking в конце. Overall — среднее по секциям с округлением, как на экзамене."}
        </Txt>
      </Animated.View>

      <Card style={{ gap: 12 }}>
        <Txt v="h3">Секции по порядку</Txt>
        <StepsList steps={steps} kind={kind} cur={0} />
        <Txt v="small" color="muted">Между секциями можно остановиться: прогресс сохранится, продолжишь из раздела «Моки». Каждая секция идёт и в историю попыток.</Txt>
      </Card>

      <Card style={{ gap: 12 }}>
        <Txt v="h3">Режим</Txt>
        {hardOk ? (
          <Segmented<"light" | "hard"> items={[{ key: "light", label: "Лёгкий" }, { key: "hard", label: "Хард" }]} value={effMode} onChange={setMode} />
        ) : (
          <Press onPress={() => router.push("/pro")} scale={0.98} style={[styles.row, { backgroundColor: t.fill }]}>
            <Glyph name="lock" size={18} color={t.warn} />
            <Txt v="small" style={{ flex: 1 }}>Хард-режим — в Pro или за UniCoins. Сейчас — лёгкий режим.</Txt>
            <Glyph name="arrow" size={16} color={t.faint} />
          </Press>
        )}
        <Txt v="small" color="muted">
          {effMode === "hard"
            ? `Каждая секция — с жёстким таймером на сервере, без паузы и подсказок. Выход из приложения прерывает секцию — и полный мок заканчивается без итога.${kind === "ielts" ? " Writing и Speaking в приложении — в лёгком режиме." : ""}`
            : "С паузой и подсказками. Итог тренировочный и в силу профиля не идёт."}
        </Txt>
        {kind === "ielts" ? (
          <View style={[styles.row, { borderWidth: 1, borderColor: t.line }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="title">Со Speaking</Txt>
              <Txt v="small" color="muted">Голосом, около 12 минут, в конце. Без Speaking Overall считается по трём секциям — с пометкой «примерно».</Txt>
            </View>
            <Switch value={speaking} onValueChange={setSpeaking} trackColor={{ true: t.blue, false: t.line2 }} thumbColor="#ffffff" accessibilityLabel="Со Speaking" />
          </View>
        ) : null}
        {kind === "ielts" && plan !== "pro" ? (
          <View style={[styles.row, { backgroundColor: t.fill }]}>
            <Glyph name="pen" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1 }}>В Free Writing — тренировка без оценки ИИ: Overall посчитается по остальным секциям.</Txt>
          </View>
        ) : null}
      </Card>

      {lock ? (
        <View style={{ gap: 10 }}>
          <View style={[styles.row, { backgroundColor: t.warnBg }]}>
            <Glyph name="lock" size={18} color={t.warn} />
            <Txt v="small" style={{ flex: 1 }}>{lock}</Txt>
          </View>
          <Button title="Подробнее о Pro" onPress={() => router.push("/pro")} />
        </View>
      ) : (
        <Button title={`Начать: ${STEP_TITLE[kind === "sat" ? "rw" : "listening"]}`} loading={busy} disabled={!me} onPress={start} icon={<Glyph name="play" size={18} color={t.onCta} fill={t.onCta} />} />
      )}
      <Txt v="tiny" color="faint">{`Балл — примерная оценка, не официальный результат. ${kind === "sat" ? "Порядок секций и перерыв — как на digital SAT (College Board)." : "Порядок секций — как в письменной части IELTS."}`}</Txt>
    </Shell>
  );
}

/** Ход и итог полного мока. */
function Progress({ id }: { id: string | null }) {
  const { t } = useTheme();
  const { me } = useData();
  const list = useFullMocks();
  const f = id ? list.find((x) => x.id === id) ?? null : null;
  const [now, setNow] = useState(() => new Date());
  const [resume, setResume] = useState<FullSection | null>(null);
  const left = f ? breakLeft(f, now) : 0;

  // Возвращение на экран: незаконченная секция этого мока (продолжить), отправка хода в аккаунт.
  useFocusEffect(
    useCallback(() => {
      let off = false;
      Promise.all([loadActive(), loadWritingActive()]).then(([m, w]) => {
        if (off) return;
        setResume(m?.full === id ? m.section : w?.full === id ? "writing" : null);
      });
      void flushFull();
      return () => { off = true; };
    }, [id]),
  );
  useEffect(() => {
    if (!left) return;
    const tm = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tm);
  }, [left]);

  if (!f) {
    return (
      <Shell>
        {!me ? (
          <View style={{ gap: 14 }}><Skeleton h={30} w="60%" /><Skeleton h={240} r={24} /></View>
        ) : (
          <Card style={{ alignItems: "center", gap: 10, paddingVertical: 28 }}>
            <Glyph name="layers" size={30} color={t.accent} />
            <Txt v="h3">Полный мок не найден</Txt>
            <Txt color="muted" style={{ textAlign: "center" }}>Начни новый полный SAT или IELTS в разделе «Моки».</Txt>
            <Button title="К мокам" onPress={() => goBack("/mocks")} style={{ alignSelf: "stretch", marginTop: 6 }} />
          </Card>
        )}
      </Shell>
    );
  }

  const cur = currentStep(f);
  const sum = fullSummary(f);
  const hard = f.mode === "hard";
  const tiles = f.steps.filter((s) => s.status === "done").map((s) => ({ label: STEP_TITLE[s.section], value: s.low && s.high ? `${s.low}–${s.high}` : typeof s.band === "number" ? fmtNum(s.band) : "—" }));
  const openDone = (s: FullStep) => {
    if (!s.attemptId) return;
    if (s.section === "speaking") return goSpeaking();
    if (s.section === "writing") return goWritingResult(s.attemptId);
    nav.result(s.attemptId);
  };
  const action = (i: number) => {
    const s = f.steps[i];
    if (s.status === "done" && s.attemptId) {
      return (
        <Press onPress={() => openDone(s)} haptic="select" scale={0.98} style={[styles.small, { borderColor: t.line2 }]}>
          <Txt v="small">{s.section === "speaking" ? "Динамика Speaking" : "Разбор"}</Txt>
          <Glyph name="arrow" size={16} color={t.ink} />
        </Press>
      );
    }
    if (i !== cur) return null;
    const label = resume === s.section ? "Продолжить" : left ? `Начать ${STEP_TITLE[s.section]} сейчас` : `Начать ${STEP_TITLE[s.section]}`;
    return <Button title={label} onPress={() => goStep(f, i)} icon={<Glyph name="play" size={18} color={t.onCta} fill={t.onCta} />} />;
  };

  return (
    <Shell>
      <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
        <Txt v="eyebrow">{`${hard ? "Хард-режим" : "Лёгкий режим"} · начат ${fmtDate(f.startedAt, { day: "numeric", month: "long", timeZone: "Asia/Tashkent" })}`}</Txt>
        <Txt v="h1">{FULL_TITLE[f.kind]}</Txt>
        <Txt color="muted">
          {sum.finished
            ? sum.interrupted ? `Секция ${STEP_TITLE[sum.interrupted]} прервана в хард-режиме — итог полного мока не считается. Пройденные секции — в истории попыток.` : "Все секции пройдены. Итог — примерная оценка, не официальный результат."
            : cur != null ? `Секция ${cur + 1} из ${f.steps.length}. Можно остановиться между секциями — прогресс сохранён.` : ""}
        </Txt>
      </Animated.View>

      {sum.sat ? (
        <Card enamel="navy">
          <View style={{ gap: 14 }}>
            <Txt v="tiny" style={styles.heroLabel}>Примерный итог SAT, 400–1600</Txt>
            <Txt style={styles.hero}><Txt style={styles.approx}>≈ </Txt>{`${sum.sat.low}–${sum.sat.high}`}</Txt>
            <Tiles items={[...tiles, { label: "Режим", value: hard ? "хард" : "лёгкий" }]} />
            <Txt v="small" style={styles.heroNote}>Сумма секций. Примерная оценка, не официальный балл.</Txt>
          </View>
        </Card>
      ) : null}
      {sum.overall ? (
        <Card enamel="navy">
          <View style={{ gap: 14 }}>
            <Txt v="tiny" style={styles.heroLabel}>{overallLabel(sum.overall)}</Txt>
            <Txt style={styles.hero}><Txt style={styles.approx}>≈ </Txt>{fmtNum(sum.overall.band)}</Txt>
            <Tiles items={tiles.slice(0, 3)} />
            {tiles.length > 3 ? <Txt v="small" style={styles.heroNote}>{tiles.slice(3).map((x) => `${x.label}: ${x.value}`).join(" · ")}</Txt> : null}
            <Txt v="small" style={styles.heroNote}>
              {sum.overall.full
                ? "Среднее четырёх секций с округлением, как на экзамене (.25 — вверх до .5, .75 — до целого)."
                : f.speaking ? "Не у всех секций есть балл — Overall по остальным, это примерно." : "Без Speaking: среднее по секциям с округлением, как на экзамене. Настоящий Overall — по четырём секциям."}
            </Txt>
          </View>
        </Card>
      ) : null}

      {left > 0 && cur != null ? (
        <Card style={{ flexDirection: "row", gap: 14, alignItems: "center", borderColor: t.blue }}>
          <View style={[styles.breakIcon, { backgroundColor: t.infoBg }]}><Glyph name="timer" size={26} color={t.accent} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="h3">{`Перерыв: ${fmtTime(left)}`}</Txt>
            <Txt v="small" color="muted">Как на digital SAT — 10 минут между Reading and Writing и Math. Встань, попей воды. Начать Math можно и раньше.</Txt>
          </View>
        </Card>
      ) : null}

      <Card style={{ gap: 12 }}>
        <Txt v="h3">Секции</Txt>
        <StepsList steps={f.steps} kind={f.kind} cur={cur} action={action} />
        {hard && cur != null ? (
          <Txt v="small" color="muted">{`Хард-режим: выход из приложения прерывает секцию и заканчивает полный мок без итога.${f.steps.some((s) => s.status === "todo" && stepMode(f, s.section) === "light") ? " Writing и Speaking в приложении — в лёгком режиме." : ""}`}</Txt>
        ) : null}
      </Card>

      {sum.finished ? (
        <View style={{ gap: 10 }}>
          <Button title="Новый полный мок" onPress={() => nav.full({ new: f.kind }, true)} icon={<Glyph name="retry" size={18} color={t.onCta} />} />
          <Button title="История попыток" kind="ghost" onPress={() => nav.history()} />
        </View>
      ) : null}
      <Txt v="tiny" color="faint">{`Начат ${shortDate(f.startedAt)}. Балл — примерная оценка, не официальный результат.`}</Txt>
    </Shell>
  );
}

const styles = StyleSheet.create({
  step: { borderWidth: 1.5, borderRadius: 20, padding: 14, gap: 12 },
  stepNum: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  break: { flexDirection: "row", alignItems: "center", gap: 8, borderLeftWidth: 2, borderStyle: "dashed", marginLeft: 18, paddingLeft: 14, paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, padding: 12 },
  small: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: 14, minHeight: 44 },
  breakIcon: { width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  heroLabel: { color: "rgba(255,255,255,0.7)", textTransform: "uppercase", letterSpacing: 1 },
  hero: { color: "#ffffff", fontFamily: FONT.heavy, fontSize: 44, lineHeight: 50, letterSpacing: -1.2 },
  approx: { color: "rgba(255,255,255,0.6)", fontFamily: FONT.heavy, fontSize: 28 },
  heroNote: { color: "rgba(255,255,255,0.78)" },
});
