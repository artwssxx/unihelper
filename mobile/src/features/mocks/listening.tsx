import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { LinearGradient } from "expo-linear-gradient";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { AppState, Keyboard, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { strategyFor } from "@/lib/mocks/hints";
import { questionNumbers } from "@/lib/mocks/listening";
import { tr, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, NIGHT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { fmtTime } from "./catalog";
import { Glyph } from "./glyphs";
import { audioUri, englishVoices, soundCheck, useHardDownloads, useListeningAudioMode, voiceFor } from "./listenAudio";
import { ListeningMapView } from "./listeningMap";
import { FlagToggle, LETTERS } from "./runner";
import type { Active, ListenState, PublicListeningPart, PublicQuestion } from "./types";

// IELTS Listening в приложении — как у сайта (components/mock/ListeningView.tsx): запись идёт частями 1–4, вопросы
// видны во время записи, ответы вводятся сразу. Хард-режим: запись звучит один раз подряд, без паузы и перемотки
// (громкость — кнопками телефона); после последней части — 2 минуты на проверку, потом работа сдаётся сама.
// Лёгкий режим: пауза, ±10 секунд, повтор любой части. Нет записи — реплики читает голос телефона (лёгкий режим).

type SetListen = (fn: (l: ListenState) => ListenState) => void;

export const listenOf = (a: Active): ListenState => a.listen ?? { part: 0, pos: {} };

/** Часть, к которой относится текущий вопрос (её вопросы на экране). */
export function viewPartOf(a: Active): number {
  const parts = a.att.listening?.parts ?? [];
  return Math.max(0, parts.findIndex((p) => p.id === a.att.questions[a.cur]?.passageId));
}

/** Первый вопрос части. */
export const firstOfPart = (a: Active, pi: number) => a.att.questions.findIndex((q) => q.passageId === a.att.listening?.parts[pi]?.id);

/** Вопросы части по блокам (у первого вопроса блока — инструкция). */
function blocks(a: Active, partId: string | undefined): number[][] {
  const out: number[][] = [];
  a.att.questions.forEach((q, i) => {
    if (q.passageId !== partId) return;
    if (q.group || !out.length) out.push([i]);
    else out[out.length - 1].push(i);
  });
  return out;
}

export function ListeningPane(props: {
  a: Active;
  hard: boolean;
  /** Пауза лёгкого режима или приложение не на экране: запись и голос стоят. */
  paused: boolean;
  jump: { qid: string; n: number } | null;
  focusQ: (i: number) => void;
  setAnswer: (qid: string, v: string) => void;
  toggleFlag: (qid: string) => void;
  setListen: SetListen;
  onAutoFinish: () => void;
  onFinish: () => void;
}) {
  const { t } = useTheme();
  const { a, hard } = props;
  const L = a.att.listening!;
  const parts = L.parts;
  const listen = listenOf(a);
  const nums = useMemo(() => questionNumbers(a.att.questions), [a.att.questions]);
  const vi = viewPartOf(a);
  const view = parts[vi];
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Где вопрос в прокрутке: блок (в списке) + лист вопросов (в блоке) + вопрос (в листе).
  const ys = useRef<{ block: Record<string, number>; sheet: Record<string, number>; item: Record<string, number> }>({ block: {}, sheet: {}, item: {} });

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [view?.id]);
  // Пока открыта клавиатура (вписываешь ответ) — плеер одной строкой и без вкладок частей: вопросам нужно место.
  const [kb, setKb] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKb(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKb(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  // Переход из сетки вопросов: прокрутить к вопросу, когда часть отрисуется.
  useEffect(() => {
    if (!props.jump) return;
    const qid = props.jump.qid;
    const id = setTimeout(() => {
      const head = a.att.questions.slice(0, a.att.questions.findIndex((q) => q.id === qid) + 1).reverse().find((q) => q.group)?.id;
      const y = head != null ? (ys.current.block[head] ?? 0) + (ys.current.sheet[head] ?? 0) + (ys.current.item[qid] ?? 0) : null;
      if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 10), animated: true });
    }, 140);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- прокрутка — по нажатию в сетке
  }, [props.jump]);

  const { focusQ, setListen } = props;
  // Часть закончилась — следующая часть и её вопросы (в лёгком режиме запись следующей части — по кнопке).
  // Сначала вопрос (он пишет попытку целиком), потом запись — правка записи ложится поверх.
  const onPartEnded = useCallback((pi: number) => {
    if (pi < parts.length - 1) {
      const i = firstOfPart(a, pi + 1);
      if (i >= 0) focusQ(i);
    }
    setListen((l) => {
      const pos = { ...l.pos, [parts[pi].id]: 0 };
      return pi < parts.length - 1 ? { ...l, pos, part: pi + 1 } : { ...l, pos, doneAt: l.doneAt ?? Date.now() };
    });
  }, [setListen, focusQ, parts, a]);

  // В лёгком режиме вкладка части переключает и вопросы, и запись; в хард-режиме запись идёт сама.
  const choosePart = (pi: number) => {
    const i = firstOfPart(a, pi);
    if (i >= 0) focusQ(i);
    if (!hard) setListen((l) => ({ ...l, part: pi }));
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
        <ListeningPlayer a={a} hard={hard} paused={props.paused} compact={kb} setListen={setListen} onPartEnded={onPartEnded} onAutoFinish={props.onAutoFinish} />
      </View>
      {parts.length > 1 && !kb ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={{ flexGrow: 0 }}>
          {parts.map((p, pi) => {
            const own = a.att.questions.filter((q) => q.passageId === p.id);
            const done = own.filter((q) => (a.answers[q.id] ?? "") !== "").length;
            const on = pi === vi;
            const live = hard && listen.started && !listen.doneAt && pi === listen.part;
            return (
              <Press key={p.id} onPress={() => choosePart(pi)} haptic="select" scale={0.95} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, { backgroundColor: on ? t.blue : t.fill, borderColor: on ? t.blue : t.line }]}>
                <Txt v="small" style={{ color: on ? "#ffffff" : t.ink }}>{`Part ${p.n}`}</Txt>
                <Txt v="tiny" style={{ color: on ? "rgba(255,255,255,0.8)" : t.faint }}>{`${done}/${own.length}`}</Txt>
                {live ? <Glyph name="volume" size={14} color={on ? "#ffffff" : t.acc} /> : null}
              </Press>
            );
          })}
        </ScrollView>
      ) : <View style={{ height: 10 }} />}
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 14, paddingTop: 4, paddingBottom: 32, gap: 14 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {view ? <Txt v="eyebrow" color="faint" noTranslate>{`Part ${view.n} · Questions ${view.from}–${view.to}`}</Txt> : null}
        {blocks(a, view?.id).map((blk) => {
          const head = a.att.questions[blk[0]];
          const compact = head.answerType === "text" || head.skill === "Map labelling" || head.skill === "Matching";
          return (
            <View key={head.id} style={{ gap: 10 }} onLayout={(e) => { ys.current.block[head.id] = e.nativeEvent.layout.y; }}>
              {head.group ? <GroupHeader text={head.group} q={head} light={!hard} /> : null}
              {head.skill === "Map labelling" && view?.map ? <ListeningMapView map={view.map} /> : null}
              <View onLayout={(e) => { ys.current.sheet[head.id] = e.nativeEvent.layout.y; }} style={compact ? [styles.sheet, { borderColor: t.line2, backgroundColor: t.surface }] : { gap: 10 }}>
                {blk.map((i, k) => {
                  const q = a.att.questions[i];
                  return (
                    <View key={q.id} onLayout={(e) => { ys.current.item[q.id] = e.nativeEvent.layout.y; }} style={compact && k > 0 ? { borderTopWidth: 1, borderTopColor: t.line } : undefined}>
                      <LQuestion
                        q={q}
                        num={nums[q.id]}
                        cur={i === a.cur}
                        compact={compact}
                        given={a.answers[q.id] ?? ""}
                        flagged={a.flags.includes(q.id)}
                        onFocus={() => { if (i !== a.cur) focusQ(i); }}
                        onAnswer={(v) => props.setAnswer(q.id, v)}
                        onFlag={() => props.toggleFlag(q.id)}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
        {vi < parts.length - 1 ? (
          <Press onPress={() => choosePart(vi + 1)} scale={0.98} style={[styles.end, { borderColor: t.line2, backgroundColor: t.fill }]}>
            <Txt v="title">{`Дальше: Part ${parts[vi + 1].n}`}</Txt>
            <Glyph name="arrow" size={18} color={t.ink} />
          </Press>
        ) : (
          <Press onPress={props.onFinish} haptic="medium" scale={0.98} style={[styles.end, { backgroundColor: t.cta[1], borderColor: t.cta[1] }]}>
            <Txt v="title" style={{ color: t.onCta }}>Проверить и сдать</Txt>
          </Press>
        )}
      </ScrollView>
    </View>
  );
}

/** Инструкция блока: первая строка — задание, дальше заголовок формы или варианты в рамке («A  …»). */
function GroupHeader({ text, q, light }: { text: string; q: PublicQuestion; light: boolean }) {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  const [head, ...rest] = text.split("\n");
  const box = rest.filter((l) => /^[A-J] {2}/.test(l));
  const title = rest.filter((l) => !/^[A-J] {2}/.test(l)).join(" ");
  const strategy = light ? strategyFor(q) : null;
  return (
    <View style={{ gap: 10 }}>
      <View style={[styles.group, { backgroundColor: t.infoBg }]}>
        <Glyph name="layers" size={16} color={t.accent} />
        <Txt v="small" noTranslate style={{ flex: 1, color: t.ink }}>{head}</Txt>
      </View>
      {strategy ? (
        <Press onPress={() => setOpen(!open)} haptic="select" scale={0.99} accessibilityState={{ expanded: open }} style={[styles.strategy, { borderColor: t.line }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Glyph name="bulb" size={16} color={t.accent} />
            <Txt v="small" style={{ flex: 1 }}>Как решать такие задания</Txt>
            <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Glyph name="down" size={16} color={t.faint} /></View>
          </View>
          {open ? <Txt v="small" color="muted">{strategy}</Txt> : null}
        </Press>
      ) : null}
      {title ? <Txt v="title" noTranslate style={styles.formTitle}>{title}</Txt> : null}
      {box.length ? (
        <View style={[styles.box, { borderColor: t.line2, backgroundColor: t.surface }]}>
          {box.map((l) => (
            <View key={l} style={{ flexDirection: "row", gap: 10 }}>
              <Txt v="title" noTranslate style={{ width: 18 }}>{l[0]}</Txt>
              <Txt v="small" noTranslate style={{ flex: 1, color: t.ink }}>{l.slice(3)}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Вопрос: пропуск формы или заметок — поле; карта и Matching — буквы; выбор — варианты. */
function LQuestion({ q, num, cur, compact, given, flagged, onFocus, onAnswer, onFlag }: {
  q: PublicQuestion; num: number; cur: boolean; compact: boolean; given: string; flagged: boolean; onFocus: () => void; onAnswer: (v: string) => void; onFlag: () => void;
}) {
  const { t } = useTheme();
  const lang = useLang();
  const letters = q.skill === "Map labelling" || q.skill === "Matching";
  const badge = (
    <View style={[styles.num, { backgroundColor: cur ? t.blue : given ? t.infoBg : t.fill }]}>
      <Txt v="small" style={{ color: cur ? "#ffffff" : given ? t.accent : t.muted }}>{num}</Txt>
    </View>
  );
  const shell = compact ? [styles.compact, cur && { backgroundColor: t.infoBg }] : [styles.card, { backgroundColor: t.surface, borderColor: cur ? t.blue : t.line }];
  return (
    <View style={shell}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        {badge}
        <Txt noTranslate style={[styles.stem, { color: t.ink }]}>{q.stem}</Txt>
        <FlagToggle compact on={flagged} onPress={onFlag} />
      </View>
      {q.answerType === "text" ? (
        <TextInput
          value={given}
          onChangeText={(v) => onAnswer(v.slice(0, 60))}
          onFocus={onFocus}
          placeholder={tr("Твой ответ", lang)}
          placeholderTextColor={t.faint}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          returnKeyType="done"
          accessibilityLabel={tr(`Ответ на вопрос ${num}`, lang)}
          style={[styles.input, { color: t.ink, borderColor: given ? t.blue : t.line2, backgroundColor: t.surface2 }]}
        />
      ) : letters ? (
        <View style={styles.letters} accessibilityRole="radiogroup">
          {(q.choices ?? []).map((_, ci) => {
            const L = LETTERS[ci], on = given === L;
            return (
              <Press key={L} onPress={() => { onFocus(); onAnswer(on ? "" : L); }} haptic="select" scale={0.92} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${L}`} style={[styles.letter, { backgroundColor: on ? t.blue : t.surface, borderColor: on ? t.blue : t.line2 }]}>
                <Txt v="title" noTranslate style={{ color: on ? "#ffffff" : t.ink }}>{L}</Txt>
              </Press>
            );
          })}
        </View>
      ) : (
        <View style={{ gap: 8 }} accessibilityRole="radiogroup">
          {(q.choices ?? []).map((c, ci) => {
            const L = LETTERS[ci], on = given === L;
            return (
              <Press key={L} onPress={() => { onFocus(); onAnswer(on ? "" : L); }} haptic="select" scale={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.row, { backgroundColor: on ? t.infoBg : "transparent", borderColor: on ? t.blue : t.line2 }]}>
                <View style={[styles.rowL, { backgroundColor: on ? t.blue : t.fill }]}><Txt v="tiny" noTranslate style={{ color: on ? "#ffffff" : t.muted }}>{L}</Txt></View>
                <Txt v="small" noTranslate style={{ flex: 1, color: t.ink }}>{c}</Txt>
              </Press>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** Нижняя панель Listening: сетка вопросов и «Сдать». */
export function ListeningBottom({ a, onGrid, onFinish }: { a: Active; onGrid: () => void; onFinish: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const total = a.att.questions.length;
  const done = a.att.questions.filter((q) => (a.answers[q.id] ?? "") !== "").length;
  return (
    <View style={[styles.bottom, { paddingBottom: Math.max(ins.bottom, 10) + 4, borderTopColor: t.line, backgroundColor: t.bg }]}>
      <Press onPress={onGrid} haptic="select" accessibilityLabel="Все вопросы" style={[styles.gridBtn, { backgroundColor: t.fill }]}>
        <Glyph name="grid" size={17} color={t.ink} />
        <Txt v="title">{`${done}`}<Txt v="small" color="faint">{` / ${total}`}</Txt></Txt>
        {a.flags.length ? <View style={[styles.badge, { backgroundColor: t.acc }]}><Txt v="tiny" color="white">{a.flags.length}</Txt></View> : null}
      </Press>
      <Press onPress={onFinish} haptic="medium" style={[styles.finish, { backgroundColor: t.cta[1] }]}>
        <Txt v="title" style={{ color: t.onCta }}>Сдать тест</Txt>
      </Press>
    </View>
  );
}

// ───────── Запись ─────────

/** Плеер: запись части (или голос телефона), в хард-режиме — старт после проверки звука и 2 минуты на проверку. */
function ListeningPlayer({ a, hard, paused, compact, setListen, onPartEnded, onAutoFinish }: {
  a: Active; hard: boolean; paused: boolean; compact: boolean; setListen: SetListen; onPartEnded: (pi: number) => void; onAutoFinish: () => void;
}) {
  const L = a.att.listening!;
  const parts = L.parts;
  const listen = listenOf(a);
  const part = parts[listen.part] ?? parts[0];
  useListeningAudioMode();
  const { files, ready } = useHardDownloads(parts, hard && L.voice === "audio");
  if (L.voice === "browser") {
    return <SpeechPart key={part.id} part={part} index={listen.part} total={parts.length} paused={paused} compact={compact} onEnded={() => onPartEnded(listen.part)} />;
  }
  if (hard && !listen.started) return <HardStart ready={ready} total={parts.length} onStart={() => setListen((l) => ({ ...l, started: true }))} />;
  if (hard && listen.doneAt) return <CheckTime doneAt={listen.doneAt} checkSec={L.checkSec} compact={compact} onAutoFinish={onAutoFinish} />;
  const src = hard ? files[part.id] ?? audioUri(part.audio?.url ?? "") : audioUri(part.audio?.url ?? "");
  return (
    <PartAudio
      key={`${part.id}-${hard ? "h" : "l"}`}
      part={part}
      src={src}
      hard={hard}
      autoPlay={hard}
      startAt={hard ? 0 : listen.pos[part.id] ?? 0}
      paused={paused}
      compact={compact}
      done={Boolean(listen.doneAt)}
      onEnded={() => onPartEnded(listen.part)}
      onPos={(sec) => setListen((l) => ({ ...l, pos: { ...l.pos, [part.id]: Math.round(sec) } }))}
    />
  );
}

/** Карточка плеера; compact — одной строкой (открыта клавиатура): только название, полоска и кнопка. */
function PlayerShell({ eyebrow, title, compact, children }: { eyebrow: string; title: string; compact?: boolean; children?: ReactNode }) {
  const { t } = useTheme();
  return (
    <LinearGradient colors={t.navy} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[styles.player, compact && styles.playerCompact]}>
      <View style={styles.rim} />
      {compact ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={styles.phones}><Glyph name="headphones" size={20} color="#ffffff" /></View>
          <View style={{ flex: 1 }}>
            <Txt v="eyebrow" style={{ color: NIGHT.eyebrow }}>{eyebrow}</Txt>
            <Txt v="title" color="white" numberOfLines={1}>{title}</Txt>
          </View>
        </View>
      )}
      {children}
    </LinearGradient>
  );
}

/** Кнопка «слушать / пауза» в строке плеера (компактный вид). */
function MiniPlay({ playing, onPress }: { playing: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="light" accessibilityLabel={playing ? "Пауза" : "Слушать"} style={[styles.mini, { backgroundColor: t.acc }]}>
      <Glyph name={playing ? "pause" : "play"} size={16} color="#ffffff" fill={playing ? "none" : "#ffffff"} width={2.6} />
    </Press>
  );
}

function PartAudio({ part, src, hard, autoPlay, startAt, paused, compact, done, onEnded, onPos }: {
  part: PublicListeningPart; src: string; hard: boolean; autoPlay: boolean; startAt: number; paused: boolean; compact: boolean; done: boolean;
  onEnded: () => void; onPos: (sec: number) => void;
}) {
  const { t } = useTheme();
  const player = useAudioPlayer(src, { updateInterval: 250 });
  const st = useAudioPlayerStatus(player);
  const failed = Boolean(st.error);
  const [barW, setBarW] = useState(0);
  const seeded = useRef(false);
  const ended = useRef(false);
  const saved = useRef(startAt);
  const total = st.duration || part.audio?.durationSec || 0;

  // Загрузилась — лёгкий режим продолжает с места, где остановились; хард сразу играет.
  useEffect(() => {
    if (!st.isLoaded || seeded.current) return;
    seeded.current = true;
    (async () => {
      if (!hard && startAt > 1) await player.seekTo(startAt).catch(() => {});
      if (autoPlay) player.play();
    })();
  }, [st.isLoaded, hard, startAt, autoPlay, player]);

  // Конец части (один раз; в лёгком режиме — снова, если переслушали). Событие плеера — напрямую: «только что
  // закончилась» приходит одним обновлением и могло бы потеряться между перерисовками; запасной путь — позиция в конце.
  const endedCb = useRef(onEnded);
  useEffect(() => { endedCb.current = onEnded; });
  useEffect(() => {
    const sub = player.addListener("playbackStatusUpdate", (s) => {
      if (s.didJustFinish && !ended.current) {
        ended.current = true;
        endedCb.current();
      }
    });
    return () => sub.remove();
  }, [player]);
  const atEnd = st.isLoaded && total > 0 && !st.playing && st.currentTime >= total - 0.3;
  useEffect(() => {
    if (atEnd && !ended.current) {
      ended.current = true;
      onEnded();
    } else if (!atEnd && st.currentTime < total - 1 && !st.didJustFinish) ended.current = false;
  }, [atEnd, st.currentTime, st.didJustFinish, total, onEnded]);

  // Лёгкий режим: пауза экрана или приложение свёрнуто — запись тоже на паузе; место сохраняется.
  useEffect(() => {
    if (!hard && paused && player.playing) player.pause();
  }, [paused, hard, player]);
  useEffect(() => {
    if (hard) return;
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active" && player.playing) player.pause(); });
    return () => sub.remove();
  }, [hard, player]);
  // Место в записи (лёгкий режим) — раз в 4 секунды и при паузе.
  const tick = Math.floor(st.currentTime / 4);
  useEffect(() => {
    if (hard || !st.isLoaded || !seeded.current) return;
    if (Math.abs(saved.current - st.currentTime) < 1) return;
    saved.current = st.currentTime;
    onPos(st.currentTime);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- сохранять по ходу записи, не по каждому изменению колбэка
  }, [tick, st.playing, st.isLoaded, hard]);

  const toggle = () => {
    if (st.playing) player.pause();
    else {
      if (total && st.currentTime >= total - 0.5) player.seekTo(0).catch(() => {});
      player.play();
    }
  };
  const seek = (sec: number) => { player.seekTo(Math.max(0, Math.min(total || sec, sec))).catch(() => {}); };
  const share = total ? Math.min(1, st.currentTime / total) : 0;

  return (
    <PlayerShell compact={compact} eyebrow={hard ? "Запись · звучит один раз" : "Запись · лёгкий режим"} title={`Part ${part.n} · Questions ${part.from}–${part.to}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: compact ? 0 : 12 }}>
        {compact ? <Txt v="small" color="white" noTranslate>{`Part ${part.n}`}</Txt> : null}
        <Txt v="tiny" style={styles.time}>{fmtTime(st.currentTime)}</Txt>
        <Press
          disabled={hard}
          haptic={false}
          scale={1}
          onLayout={(e) => setBarW(e.nativeEvent.layout.width)}
          onPress={(e) => { if (barW && total) seek((e.nativeEvent.locationX / barW) * total); }}
          accessibilityLabel={hard ? "Сколько записи прошло" : "Перемотка записи"}
          style={styles.barHit}
        >
          <View style={styles.bar}><View style={[styles.barFill, { width: `${share * 100}%`, backgroundColor: t.acc }]} /></View>
        </Press>
        <Txt v="tiny" style={styles.time}>{fmtTime(total)}</Txt>
        {compact && !hard ? <MiniPlay playing={st.playing} onPress={toggle} /> : null}
      </View>
      {!hard && !compact ? (
        <View style={styles.controls}>
          <Press onPress={() => seek(st.currentTime - 10)} haptic="select" accessibilityLabel="Назад на 10 секунд" style={styles.ctl}><Glyph name="rewind" size={22} color="#ffffff" /></Press>
          <Press onPress={toggle} haptic="light" accessibilityLabel={st.playing ? "Пауза" : "Слушать"} style={[styles.play, { backgroundColor: t.acc }]}>
            {!st.isLoaded ? <Glyph name="history" size={22} color="#ffffff" /> : <Glyph name={st.playing ? "pause" : "play"} size={22} color="#ffffff" fill={st.playing ? "none" : "#ffffff"} width={2.6} />}
          </Press>
          <Press onPress={() => seek(st.currentTime + 10)} haptic="select" accessibilityLabel="Вперёд на 10 секунд" style={styles.ctl}><Glyph name="forward" size={22} color="#ffffff" /></Press>
        </View>
      ) : null}
      {!st.isLoaded && !failed && !compact ? <Txt v="tiny" style={styles.note}>Загружаем запись…</Txt> : null}
      {failed ? (
        <View style={[styles.fail, { backgroundColor: t.bad }]}>
          <Txt v="small" color="white" style={{ flex: 1 }}>{hard ? "Запись не запустилась. Нажми, чтобы продолжить с того же места." : "Не удалось включить запись. Проверь интернет."}</Txt>
          <Press onPress={() => player.play()} haptic="medium" style={styles.failBtn}><Txt v="small" style={{ color: t.bad }}>Продолжить</Txt></Press>
        </View>
      ) : null}
      {!hard && done && !compact ? <Txt v="tiny" style={styles.note}>Можно переслушать любую часть — выбери её во вкладках ниже. Когда закончишь — «Сдать тест».</Txt> : null}
    </PlayerShell>
  );
}

/** Хард-режим до старта: правила, проверка звука и загрузка всех частей заранее. */
function HardStart({ ready, total, onStart }: { ready: number; total: number; onStart: () => void }) {
  const { t } = useTheme();
  const loading = ready < total;
  return (
    <PlayerShell eyebrow="Запись · звучит один раз" title="Перед началом">
      <Txt v="small" style={[styles.note, { marginTop: 10 }]}>Как на экзамене: запись прозвучит один раз, все части подряд. Паузы и перемотки нет; громкость — кнопками телефона. Пока диктор даёт время, читай вопросы. В конце — 2 минуты на проверку ответов.</Txt>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Press onPress={soundCheck} haptic="select" style={styles.ghost}>
          <Glyph name="volume" size={17} color="#ffffff" />
          <Txt v="small" color="white">Проверить звук</Txt>
        </Press>
        <Press onPress={onStart} disabled={loading} haptic="medium" style={[styles.start, { backgroundColor: t.acc, opacity: loading ? 0.6 : 1 }]}>
          {loading ? null : <Glyph name="play" size={16} color="#ffffff" fill="#ffffff" />}
          <Txt v="small" color="white">{loading ? `Загружаем запись… ${ready} из ${total}` : "Начать запись"}</Txt>
        </Press>
      </View>
    </PlayerShell>
  );
}

/** После записи (хард): 2 минуты на проверку, потом работа сдаётся сама. */
function CheckTime({ doneAt, checkSec, compact, onAutoFinish }: { doneAt: number; checkSec: number; compact: boolean; onAutoFinish: () => void }) {
  const { t } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, checkSec - (now - doneAt) / 1000);
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true;
      onAutoFinish();
    }
  }, [left, onAutoFinish]);
  return (
    <PlayerShell compact={compact} eyebrow="Запись · звучит один раз" title="Запись закончилась">
      <Animated.View entering={FadeIn.duration(240)} style={[styles.check, { backgroundColor: t.acc }, compact && { marginTop: 0 }]} accessibilityLiveRegion="polite">
        <Glyph name="timer" size={18} color="#ffffff" />
        <Txt v="small" color="white" style={{ flex: 1 }}>{`Время на проверку ответов: ${fmtTime(left)}. Потом работа сдастся сама.`}</Txt>
      </Animated.View>
    </PlayerShell>
  );
}

// ───────── Голос телефона (нет записи; лёгкий режим) ─────────

function SpeechPart({ part, index, total, paused, compact, onEnded }: { part: PublicListeningPart; index: number; total: number; paused: boolean; compact: boolean; onEnded: () => void }) {
  const { t } = useTheme();
  const lines = useMemo(() => part.speech ?? [], [part.speech]);
  const [voices, setVoices] = useState<Speech.Voice[]>([]);
  const [line, setLine] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [wait, setWait] = useState<number | null>(null);
  const [broken, setBroken] = useState(false);
  const gen = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let off = false;
    englishVoices().then((v) => { if (!off) setVoices(v); });
    return () => { off = true; };
  }, []);

  // Голос на говорящего: разные голоса для разных людей (насколько они есть в телефоне).
  const slots = useMemo(() => {
    const m = new Map<string, number>();
    let k = 0;
    for (const l of lines) { const key = `${l.gender}-${l.accent}`; if (!m.has(key)) m.set(key, k++); }
    return m;
  }, [lines]);

  const clearWait = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setWait(null);
  };

  const speakFrom = (i: number, g: number) => {
    if (g !== gen.current) return;
    if (i >= lines.length) {
      setPlaying(false);
      setLine(0);
      onEnded();
      return;
    }
    setLine(i);
    const l = lines[i];
    const v = voiceFor(voices, l.gender, l.accent, slots.get(`${l.gender}-${l.accent}`) ?? 0);
    Speech.speak(l.text, {
      voice: v.voice, language: v.language, pitch: v.pitch, rate: 0.95,
      onDone: () => {
        if (g !== gen.current) return;
        if (!l.pause) return speakFrom(i + 1, g);
        let left = l.pause;
        setWait(left);
        timer.current = setInterval(() => {
          left -= 1;
          setWait(left);
          if (left <= 0) {
            clearWait();
            speakFrom(i + 1, g);
          }
        }, 1000);
      },
      onError: () => {
        if (g !== gen.current) return;
        gen.current++;
        setPlaying(false);
        setBroken(true);
      },
    });
  };

  const stop = () => {
    gen.current++;
    clearWait();
    Speech.stop().catch(() => {});
    setPlaying(false);
  };
  const play = () => {
    clearWait();
    Speech.stop().catch(() => {});
    setBroken(false);
    const g = ++gen.current;
    setPlaying(true);
    speakFrom(line, g);
  };
  const back = () => {
    const was = playing;
    stop();
    const to = Math.max(0, line - 1);
    setLine(to);
    if (was) setTimeout(() => { const g = ++gen.current; setPlaying(true); speakFrom(to, g); }, 120);
  };
  const skipWait = () => {
    clearWait();
    speakFrom(line + 1, gen.current);
  };

  // Пауза экрана или свернул приложение — голос замолкает; ушёл с экрана — тишина.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- голос телефона — внешний процесс: пауза экрана его останавливает
    if (paused) stop();
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const g = gen, tm = timer;
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active") stop(); });
    return () => {
      sub.remove();
      g.current++;
      if (tm.current) clearInterval(tm.current);
      Speech.stop().catch(() => {});
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <PlayerShell compact={compact} eyebrow="Голос телефона · лёгкий режим" title={`Part ${part.n} · Questions ${part.from}–${part.to}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: compact ? 0 : 12 }}>
        {compact ? <Txt v="small" color="white" noTranslate>{`Part ${part.n}`}</Txt> : null}
        <View style={[styles.bar, { flex: 1 }]}><View style={[styles.barFill, { width: `${lines.length ? (line / lines.length) * 100 : 0}%`, backgroundColor: t.acc }]} /></View>
        <Txt v="tiny" style={styles.time}>{`${Math.min(line + 1, lines.length)}/${lines.length}`}</Txt>
        {compact ? <MiniPlay playing={playing} onPress={playing ? stop : play} /> : null}
      </View>
      {compact ? null : <View style={styles.controls}>
        <Press onPress={back} haptic="select" accessibilityLabel="Предыдущая реплика" style={styles.ctl}><Glyph name="rewind" size={22} color="#ffffff" /></Press>
        <Press onPress={playing ? stop : play} haptic="light" accessibilityLabel={playing ? "Пауза" : "Слушать"} style={[styles.play, { backgroundColor: t.acc }]}>
          <Glyph name={playing ? "pause" : "play"} size={22} color="#ffffff" fill={playing ? "none" : "#ffffff"} width={2.6} />
        </Press>
        <View style={styles.ctl} />
      </View>}
      {wait != null ? (
        <Animated.View entering={FadeInDown.duration(200)} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 }}>
          <Txt v="small" color="white" style={{ flex: 1 }}>{`Время прочитать вопросы: ${wait} с`}</Txt>
          <Press onPress={skipWait} haptic="select" style={styles.skip}><Txt v="small" color="white">Дальше</Txt></Press>
        </Animated.View>
      ) : null}
      {compact ? null : <Txt v="tiny" style={[styles.note, { marginTop: 10 }]}>
        {broken
          ? "Голос телефона недоступен. Включи синтез речи в настройках телефона (английский язык) и нажми «Слушать» ещё раз."
          : `Для этого теста ещё нет записи — его читает голос телефона, поэтому звучит проще и медленнее, чем на экзамене. Часть ${index + 1} из ${total}.`}
      </Txt>}
    </PlayerShell>
  );
}

const styles = StyleSheet.create({
  tabs: { gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 },
  tab: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, height: 38 },
  group: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 12 },
  strategy: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  formTitle: { textAlign: "center", textTransform: "uppercase", letterSpacing: 0.6 },
  box: { borderWidth: 1.5, borderRadius: 16, padding: 12, gap: 6 },
  sheet: { borderWidth: 1.5, borderRadius: 18, overflow: "hidden" },
  compact: { padding: 12, gap: 10 },
  card: { borderWidth: 1.5, borderRadius: 20, padding: 14, gap: 12 },
  num: { minWidth: 30, height: 30, borderRadius: 15, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  stem: { flex: 1, fontFamily: FONT.semi, fontSize: 15.5, lineHeight: 23, marginTop: 3 },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, height: 48, fontFamily: FONT.semi, fontSize: 16 },
  letters: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  letter: { width: 42, height: 42, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1.5, borderRadius: 14, padding: 10, minHeight: 46 },
  rowL: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  end: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: 18, minHeight: 54, marginTop: 6 },
  bottom: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1 },
  gridBtn: { flexDirection: "row", alignItems: "center", gap: 8, height: 52, borderRadius: 18, paddingHorizontal: 16 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  finish: { flex: 1, alignItems: "center", justifyContent: "center", height: 52, borderRadius: 18 },
  player: { borderRadius: 22, padding: 14, overflow: "hidden" },
  playerCompact: { borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12 },
  mini: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.18)" },
  phones: { width: 40, height: 40, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  time: { color: "rgba(255,255,255,0.75)", minWidth: 38, textAlign: "center", fontVariant: ["tabular-nums"] },
  barHit: { flex: 1, height: 28, justifyContent: "center" },
  bar: { height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.18)", overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3 },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18, marginTop: 8 },
  ctl: { width: 46, height: 46, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  play: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  note: { color: "rgba(255,255,255,0.78)", marginTop: 8 },
  fail: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 10, marginTop: 10 },
  failBtn: { backgroundColor: "#ffffff", borderRadius: 10, paddingHorizontal: 12, minHeight: 36, justifyContent: "center" },
  ghost: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 12, minHeight: 44, backgroundColor: "rgba(255,255,255,0.12)" },
  start: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, minHeight: 44, paddingHorizontal: 10 },
  check: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 12, marginTop: 12 },
  skip: { backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 10, paddingHorizontal: 12, minHeight: 36, justifyContent: "center" },
});
