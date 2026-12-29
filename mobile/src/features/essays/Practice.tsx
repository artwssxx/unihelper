import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  PRACTICE_DIM_RU, PRACTICE_MIN_WORDS, dayIso, practiceStreak, textHash, themeByKey, themeFor, wordCount, type PracticeEntry, type PracticeEval,
} from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { practiceEval } from "./api";
import { Glyph } from "./glyphs";
import { addIdea, flushEssays, getEntry, removeIdea, savePractice, useEssays } from "./store";
import { ActionBtn, Bar5, Bullets, Label, Note, Panel, RoundBtn, SyncLine, UText, fmtDay, goBack, plural, useKeyboardOpen } from "./ui";
import { tr } from "~/i18n";

// Практика дня (как PracticePanel на сайте): 10 минут свободного письма на тему дня, мягкая оценка из 4 критериев
// и «зёрна» для будущих эссе. Тема одна для всех и меняется каждый день; текст видит только ученик.

type Tab = "write" | "eval" | "ideas";
const TIMER_MIN = 10;

export function PracticeScreen() {
  const ins = useSafeAreaInsets();
  const { ready, entries } = useEssays();
  const today = dayIso();
  if (!ready) {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 18, gap: 14 }}>
          <RoundBtn glyph="back" label="Назад" onPress={goBack} />
          <Skeleton w="40%" h={12} />
          <Skeleton w="90%" h={26} />
          <Skeleton h={300} r={22} />
        </View>
      </View>
    );
  }
  const mine = entries.find((e) => e.day === today);
  return <Body key={today} today={today} initial={mine?.text ?? ""} />;
}

function Body({ today, initial }: { today: string; initial: string }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const { entries, ideas, status } = useEssays();
  const theme = themeFor(today);
  const mine = entries.find((e) => e.day === today);
  const [text, setText] = useState(initial);
  const [tab, setTab] = useState<Tab>("write");
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [limited, setLimited] = useState(false);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Автосохранение черновика: на телефон сразу, в аккаунт — пачкой; при уходе и сворачивании — сразу.
  const latest = useRef(text);
  useEffect(() => { latest.current = text; });
  const commit = useCallback(() => {
    if (latest.current !== (getEntry(today)?.text ?? "")) savePractice(today, theme.key, { text: latest.current });
  }, [today, theme.key]);
  useEffect(() => {
    const h = setTimeout(commit, 700);
    return () => clearTimeout(h);
  }, [text, commit]);
  useFocusEffect(useCallback(() => () => { commit(); void flushEssays(); }, [commit]));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active") { commit(); void flushEssays(); } });
    return () => sub.remove();
  }, [commit]);

  // Таймер на 10 минут: по окончании — вибрация и подсказка, текст не блокируется.
  useEffect(() => {
    if (!endAt) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= endAt) {
        clearInterval(id);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 1000);
    return () => clearInterval(id);
  }, [endAt]);
  const left = endAt ? Math.max(0, Math.ceil((endAt - now) / 1000)) : null;
  const timeUp = left === 0;

  const words = wordCount(text);
  const enough = words >= PRACTICE_MIN_WORDS;
  const streak = practiceStreak(entries.filter((e) => wordCount(e.text) >= PRACTICE_MIN_WORDS).map((e) => e.day), today);
  const ev = mine?.eval;
  const stale = Boolean(ev && mine?.textHash && mine.textHash !== textHash(text));
  const history = [...entries].filter((e) => e.day !== today && e.text.trim()).reverse().slice(0, 7);
  const hideChrome = writing && kb && tab === "write";

  async function evaluate() {
    if (busy) return;
    Keyboard.dismiss();
    commit();
    setBusy(true);
    setErr(null);
    const sent = text;
    const r = await practiceEval(theme.key, sent);
    setBusy(false);
    if (!r.ok) {
      setErr(r.error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    setLimited(r.limited);
    // Оценка — к отправленному тексту (отпечаток); сам текст не трогаем — его сохраняет автосохранение.
    savePractice(today, theme.key, { eval: r.data, textHash: textHash(sent) });
    void flushEssays();
    setTab("eval");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <View style={[styles.head, { paddingTop: ins.top + 6 }]}>
        <View style={styles.bar}>
          <RoundBtn glyph="back" label="Назад" onPress={goBack} />
          <SyncLine status={status} />
          <View style={[styles.streak, { backgroundColor: t.warnBg }]}>
            <Glyph name="flame" size={14} color={t.acc} width={2.3} />
            <Txt v="tiny" style={{ color: t.warn }}>{`${streak} ${plural(streak, ["день", "дня", "дней"])} подряд`}</Txt>
          </View>
        </View>
        {!hideChrome && (
          <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} style={{ gap: 12 }}>
            <View style={{ gap: 6 }}>
              <Txt v="eyebrow">{`Тема дня · ${fmtDay(today)}`}</Txt>
              <Txt v="h3" style={{ fontSize: 21, lineHeight: 27 }}>{theme.ru}</Txt>
            </View>
            <Segmented
              items={[{ key: "write", label: "Писать" }, { key: "eval", label: "Оценка" }, { key: "ideas", label: "Идеи" }]}
              value={tab}
              onChange={(k) => { Keyboard.dismiss(); setTab(k); }}
            />
          </Animated.View>
        )}
      </View>

      {tab === "write" ? (
        <View style={{ flex: 1 }}>
          {!(writing && kb) && !text && (
            <Txt v="small" color="muted" style={{ paddingHorizontal: 18, paddingBottom: 10 }}>Пиши 10 минут, не останавливаясь и не исправляя. Это тренировка, а не эссе: никто, кроме тебя, текст не увидит. Из таких набросков часто вырастает тема для настоящего эссе.</Txt>
          )}
          <View style={[styles.paper, { backgroundColor: t.surface, borderColor: writing ? t.line2 : t.line }]}>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              textAlignVertical="top"
              placeholder={tr("Начни с конкретного момента…")}
              placeholderTextColor={t.faint}
              onFocus={() => setWriting(true)}
              onBlur={() => setWriting(false)}
              accessibilityLabel={tr("Текст практики")}
              selectionColor={t.accent}
              cursorColor={t.accent}
              style={[styles.input, { color: t.ink }]}
            />
          </View>
          <View style={[styles.dock, { borderTopColor: t.line, backgroundColor: t.bg, paddingBottom: kb ? 8 : ins.bottom + 10 }]}>
            {timeUp && <Note kind="good" glyph="timer">Десять минут прошли. Можно дописать мысль или сразу оценить.</Note>}
            <View style={styles.dockRow}>
              <View style={{ flex: 1 }}>
                <Txt v="small" style={{ color: enough ? t.good : t.ink }}>{`${words} ${plural(words, ["слово", "слова", "слов"])}`}</Txt>
                <Txt v="tiny" color="faint">{enough ? "Можно оценить" : `Нужно от ${PRACTICE_MIN_WORDS} слов`}</Txt>
              </View>
              <Press onPress={() => { setNow(Date.now()); setEndAt(left && left > 0 ? null : Date.now() + TIMER_MIN * 60_000); }} haptic="select" accessibilityRole="button" accessibilityLabel={left && left > 0 ? "Остановить таймер" : "Таймер на 10 минут"}
                style={[styles.chip, left && left > 0 ? { backgroundColor: t.infoBg, borderColor: t.accent } : { backgroundColor: t.fill, borderColor: t.line2 }]}>
                <Glyph name="timer" size={16} color={left && left > 0 ? t.accent : t.ink} />
                <Txt v="small" style={{ color: left && left > 0 ? t.accent : t.ink, fontVariant: ["tabular-nums"] }}>{left && left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : `${TIMER_MIN} минут`}</Txt>
              </Press>
              {kb && (
                <Press onPress={() => Keyboard.dismiss()} haptic="select" accessibilityRole="button" accessibilityLabel="Скрыть клавиатуру" style={[styles.chip, { backgroundColor: t.fill, borderColor: t.line2 }]}>
                  <Glyph name="keyboard" size={16} color={t.ink} />
                </Press>
              )}
            </View>
            {!kb && <ActionBtn title={busy ? "Читаем…" : ev ? "Оценить заново" : "Оценить"} glyph="spark" loading={busy} disabled={!enough} onPress={evaluate} />}
            {err && <Txt v="small" style={{ color: t.bad }}>{err}</Txt>}
          </View>
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 4, paddingBottom: ins.bottom + 40, gap: 14 }} showsVerticalScrollIndicator={false}>
          {tab === "eval" ? (
            busy ? (
              <Panel>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={34} r={12} />)}</Panel>
            ) : ev ? (
              <EvalView ev={ev} stale={stale} limited={limited} saved={ideas} onRerun={enough ? evaluate : undefined} />
            ) : (
              <Panel>
                <Txt v="title">Пока нечего оценивать</Txt>
                <Txt v="small" color="muted">{`Напиши от ${PRACTICE_MIN_WORDS} слов и нажми «Оценить»: образность, голос, форма и свежесть — каждое из 5, плюс идеи, из которых может вырасти эссе.`}</Txt>
                <ActionBtn title="Писать" kind="ghost" glyph="pen" onPress={() => setTab("write")} style={{ alignSelf: "flex-start" }} />
              </Panel>
            )
          ) : (
            <IdeasView ideas={ideas} history={history} />
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

/** Мягкая оценка практики: 4 критерия из 5, что получилось, что попробовать, зёрна для эссе. */
function EvalView({ ev, stale, limited, saved, onRerun }: { ev: PracticeEval; stale: boolean; limited: boolean; saved: string[]; onRerun?: () => void }) {
  const { t } = useTheme();
  const total = ev.scores.reduce((a, s) => a + s.score, 0);
  return (
    <View style={{ gap: 14 }}>
      {stale && <Note kind="warn" glyph="history">Текст изменился после оценки.</Note>}
      {ev.source === "rules" && <Note kind="plain">{limited ? "Лимит ИИ-оценок практики на сегодня исчерпан — показана быстрая проверка по правилам." : "ИИ сейчас недоступен — показана проверка по правилам, оценки примерные."}</Note>}
      <Panel>
        <Label right={<Txt v="small" color="muted">{`${total} из 20`}</Txt>}>Оценка</Label>
        {ev.summary ? <UText v="body">{ev.summary}</UText> : null}
        {ev.scores.map((s) => (
          <View key={s.key} style={{ gap: 4 }}>
            <View style={styles.dimRow}>
              <View style={{ flex: 1 }}>
                <Txt v="title" style={{ fontSize: 15 }}>{PRACTICE_DIM_RU[s.key].name}</Txt>
                <Txt v="tiny" color="faint">{PRACTICE_DIM_RU[s.key].what}</Txt>
              </View>
              <Bar5 score={s.score} label={PRACTICE_DIM_RU[s.key].name} />
            </View>
            {s.comment ? <UText v="small" color={t.muted}>{s.comment}</UText> : null}
          </View>
        ))}
      </Panel>
      {ev.praise.length > 0 && (
        <Panel>
          <Label>Получилось</Label>
          <Bullets items={ev.praise} color={t.good} />
        </Panel>
      )}
      {ev.tryNext.length > 0 && (
        <Panel>
          <Label>Попробуй в следующий раз</Label>
          <Bullets items={ev.tryNext} color={t.accent} />
        </Panel>
      )}
      {ev.ideaSeeds.length > 0 && (
        <Panel>
          <Label>Зёрна для эссе</Label>
          <Txt v="tiny" color="faint">Сохрани то, из чего может вырасти настоящее эссе, — оно появится во вкладке «Идеи».</Txt>
          <View style={styles.wrap}>
            {ev.ideaSeeds.map((x) => {
              const on = saved.includes(x);
              return (
                <Press key={x} onPress={() => (on ? undefined : addIdea(x))} disabled={on} haptic="medium" scale={0.96} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={[styles.seed, on ? { backgroundColor: t.goodBg, borderColor: t.good } : { backgroundColor: t.fill, borderColor: t.line2 }]}>
                  <Glyph name={on ? "check" : "spark"} size={14} color={on ? t.good : t.accent} width={2.3} />
                  <UText v="small" style={{ flexShrink: 1 }}>{x}</UText>
                </Press>
              );
            })}
          </View>
        </Panel>
      )}
      {onRerun && <ActionBtn title="Оценить заново" kind="ghost" glyph="refresh" onPress={onRerun} />}
    </View>
  );
}

/** Банк идей и прошлые дни: нажатие раскрывает текст. */
function IdeasView({ ideas, history }: { ideas: string[]; history: PracticeEntry[] }) {
  const { t } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={{ gap: 14 }}>
      <Panel>
        <Label>Банк идей для эссе</Label>
        {!ideas.length ? (
          <Txt v="small" color="muted">Здесь копятся «зёрна» из оценок практики — моменты, люди и вещи, из которых может вырасти эссе.</Txt>
        ) : ideas.map((x) => (
          <Animated.View key={x} layout={LinearTransition.springify().damping(18)} exiting={FadeOut.duration(160)} style={styles.idea}>
            <Glyph name="bulb" size={16} color={t.gold} />
            <UText v="small" style={{ flex: 1 }}>{x}</UText>
            <Press onPress={() => removeIdea(x)} haptic="select" hitSlop={8} accessibilityRole="button" accessibilityLabel="Убрать идею" style={[styles.x, { borderColor: t.line }]}>
              <Glyph name="close" size={14} color={t.faint} />
            </Press>
          </Animated.View>
        ))}
      </Panel>

      <Panel>
        <Label>Прошлые дни</Label>
        {!history.length ? <Txt v="small" color="muted">Записи прошлых дней появятся здесь.</Txt> : history.map((e, i) => {
          const on = open === e.day;
          const w = wordCount(e.text);
          return (
            <Animated.View key={e.day} entering={FadeInDown.delay(i * 40).duration(280)} layout={LinearTransition.springify().damping(18)} style={[i > 0 ? { borderTopWidth: 1, borderTopColor: t.line, paddingTop: 10 } : null]}>
              <Press onPress={() => setOpen(on ? null : e.day)} haptic="select" scale={0.99} accessibilityRole="button" accessibilityState={{ expanded: on }} style={{ gap: 3 }}>
                <View style={styles.dayRow}>
                  <Txt v="small" style={{ flex: 1 }}>{fmtDay(e.day)}</Txt>
                  <Txt v="tiny" color="faint">{`${w} слов${e.eval ? ` · ${e.eval.scores.reduce((a, s) => a + s.score, 0)} из 20` : ""}`}</Txt>
                  <Glyph name="chevron" size={15} color={t.faint} />
                </View>
                <Txt v="tiny" color="muted" numberOfLines={on ? undefined : 1}>{themeByKey(e.theme)?.ru ?? e.theme}</Txt>
              </Press>
              {on && (
                <Animated.View entering={FadeIn.duration(200)} style={[styles.past, { backgroundColor: t.fill }]}>
                  <UText v="small">{e.text}</UText>
                </Animated.View>
              )}
            </Animated.View>
          );
        })}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 18, gap: 14, paddingBottom: 12 },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  streak: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 11, minHeight: 32 },
  paper: { flex: 1, marginHorizontal: 12, borderRadius: 22, borderWidth: 1, overflow: "hidden" },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 16.5, lineHeight: 27, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 24 },
  dock: { borderTopWidth: 1, paddingHorizontal: 18, paddingTop: 10, gap: 9, marginTop: 10 },
  dockRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  dimRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  seed: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 38, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, maxWidth: "100%" },
  idea: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 },
  x: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  dayRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  past: { marginTop: 8, borderRadius: 14, padding: 12 },
});
