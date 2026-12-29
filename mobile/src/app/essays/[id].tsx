import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { essayAssessment, paragraphSpans, textHash, withVersion, type EssayDoc } from "@/lib/essayKit";
import type { Program } from "@/lib/types";
import { checkEssay, readEssay, uniEssay, MIN_CHARS, TEXT_MAX, type ProgramLite } from "~/features/essays/api";
import { CheckView } from "~/features/essays/CheckView";
import { Glyph, type GlyphName } from "~/features/essays/glyphs";
import { LimitCard, PlanLine } from "~/features/essays/Limit";
import { ReadView } from "~/features/essays/ReadView";
import { flushEssays, patchDoc, setEssayAxis, useEssays, type SyncStatus } from "~/features/essays/store";
import { TopicSheet } from "~/features/essays/TopicSheet";
import { UniView } from "~/features/essays/UniView";
import { ActionBtn, Note, Panel, Pills, RoundBtn, SourceNote, StaleNote, SyncLine, UText, go, goBack, useKeyboardOpen } from "~/features/essays/ui";
import { VersionsView } from "~/features/essays/Versions";
import { WritePanel } from "~/features/essays/Write";
import type { Me } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";

// Редактор эссе (как components/essays/EssayEditor.tsx на сайте): текст с автосохранением, проверка по 6 критериям,
// глубокое чтение, сверка с целями программ, версии. Балл, уровень и соответствие считает lib/essayKit, ИИ — только комментирует.

type Tab = "text" | "check" | "read" | "uni" | "versions";
type Mode = "check" | "read" | "uni";

export default function EssayScreen() {
  const ins = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, docs, me, content, status } = useEssays();
  const doc = docs.find((d) => d.id === id);

  if (!ready || !doc) {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 18, gap: 16 }}>
          <RoundBtn glyph="back" label="Назад" onPress={goBack} />
          {!ready ? (
            <>
              <Skeleton w="60%" h={26} />
              <Skeleton h={48} r={16} />
              <Card style={{ gap: 12, minHeight: 320 }}><Skeleton w="90%" /><Skeleton w="95%" /><Skeleton w="80%" /><Skeleton w="88%" /></Card>
            </>
          ) : (
            <Card style={{ gap: 10 }}>
              <Txt v="h3">Эссе не найдено</Txt>
              <Txt v="small" color="muted">Возможно, его удалили на другом устройстве.</Txt>
              <ActionBtn title="Все эссе" kind="ghost" glyph="doc" onPress={() => go("/essays")} style={{ alignSelf: "flex-start" }} />
            </Card>
          )}
        </View>
      </View>
    );
  }
  return <Editor key={doc.id} doc={doc} me={me} programsAll={content?.programs ?? []} status={status} />;
}

function Editor({ doc, me, programsAll, status }: { doc: EssayDoc; me: Me | null; programsAll: Program[]; status: SyncStatus }) {
  const ins = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState(doc.text);
  const [title, setTitle] = useState(doc.title);
  const [prompt, setPrompt] = useState(doc.prompt);
  const [limit, setLimit] = useState(doc.wordLimit ? String(doc.wordLimit) : "");
  const [tab, setTab] = useState<Tab>("text");
  const [writing, setWriting] = useState(false);
  const [topic, setTopic] = useState(false);
  const [busy, setBusy] = useState<Mode | null>(null);
  const [limited, setLimited] = useState<Partial<Record<Mode, boolean>>>({});
  const [err, setErr] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const lastUni = useRef<string[]>([]);

  const wordLimit = Number(limit) > 0 ? Math.min(5000, Math.round(Number(limit))) : null;
  const pro = me?.plan === "pro";

  // Автосохранение: на телефон — через полсекунды после правки, в аккаунт — пачкой (store); при уходе — сразу.
  const latest = useRef({ text, title, prompt, wordLimit });
  useEffect(() => { latest.current = { text, title, prompt, wordLimit }; });
  const commit = useCallback(() => {
    const v = latest.current;
    patchDoc(doc.id, (d) => ({ ...d, text: v.text, title: v.title.trim() || "Эссе", prompt: v.prompt, wordLimit: v.wordLimit }));
  }, [doc.id]);
  useEffect(() => {
    const h = setTimeout(commit, 500);
    return () => clearTimeout(h);
  }, [text, title, prompt, wordLimit, commit]);
  useFocusEffect(useCallback(() => () => { commit(); void flushEssays(); }, [commit]));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active") { commit(); void flushEssays(); } });
    return () => sub.remove();
  }, [commit]);

  const hash = useMemo(() => textHash(text), [text]);
  const short = text.trim().length < MIN_CHARS;
  const programs: ProgramLite[] = useMemo(() => {
    const custom = ((me?.data as { customUnis?: Program[] } | undefined)?.customUnis ?? []);
    const all = [...programsAll, ...custom];
    return (me?.data.myPrograms ?? [])
      .map((pid) => all.find((p) => p.id === pid))
      .filter((p): p is Program => Boolean(p))
      .map((p) => ({ id: p.id, name: p.name, university: p.university ?? "", country: String(p.country ?? "") }));
  }, [programsAll, me]);

  const openTab = (k: Tab) => {
    Keyboard.dismiss();
    setTab(k);
    setErr(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  /** Перейти к абзацу (с 0) в тексте: курсор в его начало. */
  const jumpTo = (index: number) => {
    const s = paragraphSpans(text)[index];
    setTab("text");
    if (!s) return;
    setTimeout(() => {
      input.current?.focus();
      input.current?.setSelection(s.start, s.start);
    }, 120);
  };

  async function run(mode: Mode, ids?: string[]) {
    if (busy) return;
    Keyboard.dismiss();
    setTab(mode);
    if (mode === "uni") lastUni.current = ids ?? [];
    if (short) return setErr("Текст должен быть не короче 50 символов.");
    if (text.length > TEXT_MAX) return setErr("Текст длиннее 15 000 символов — сократи его для проверки.");
    commit();
    setBusy(mode);
    setErr(null);
    const essay = { prompt, text, wordLimit };
    const sent = text;
    let ok = false;
    if (mode === "check") {
      const r = await checkEssay(essay);
      if (r.ok) {
        ok = true;
        setLimited((x) => ({ ...x, check: r.limited }));
        const c = r.data;
        // Версия — проверенный текст; сам текст эссе не трогаем (пока шла проверка, ученик мог дописать).
        commit();
        patchDoc(doc.id, (d) => ({ ...withVersion({ ...d, text: sent, check: c }, c.score), text: d.text }));
        // Ось «Эссе» в силе профиля — только по ИИ-проверке (по правилам оценка слишком грубая), как на сайте.
        if (c.source === "ai") setEssayAxis(essayAssessment(c.score));
      } else setErr(r.error);
    } else if (mode === "read") {
      const r = await readEssay(essay);
      if (r.ok) {
        ok = true;
        setLimited((x) => ({ ...x, read: r.limited }));
        const rd = r.data;
        patchDoc(doc.id, (d) => ({ ...d, read: rd }));
      } else setErr(r.error);
    } else {
      const list = programs.filter((p) => ids?.includes(p.id));
      const r = await uniEssay(essay, list);
      if (r.ok) {
        ok = true;
        setLimited((x) => ({ ...x, uni: r.limited }));
        const reviews = r.data;
        patchDoc(doc.id, (d) => ({ ...d, uni: { ...(d.uni ?? {}), ...Object.fromEntries(reviews.map((x) => [x.programId, x])) } }));
      } else setErr(r.error);
    }
    setBusy(null);
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    void flushEssays();
  }

  const saveVersion = () => {
    commit();
    patchDoc(doc.id, (d) => withVersion({ ...d, text }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };
  // Откат: сначала текущий текст — отдельной версией, потом выбранная версия.
  const restore = (old: string) => {
    patchDoc(doc.id, (d) => withVersion({ ...withVersion({ ...d, text }), text: old }));
    setText(old);
    setTab("text");
    void flushEssays();
  };

  const check = doc.check;
  const read = doc.read;
  const uniCount = Object.keys(doc.uni ?? {}).length;
  const tabs: { key: Tab; label: string; badge?: string }[] = [
    { key: "text", label: "Текст" },
    { key: "check", label: "Проверка", badge: check ? String(check.score) : undefined },
    { key: "read", label: "Чтение" },
    { key: "uni", label: "Программы", badge: uniCount ? String(uniCount) : undefined },
    { key: "versions", label: "Версии", badge: doc.versions.length ? String(doc.versions.length) : undefined },
  ];
  const hideChrome = writing && kb && tab === "text";

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <View style={[styles.head, { paddingTop: ins.top + 6 }]}>
        <View style={styles.bar}>
          <RoundBtn glyph="back" label="Назад" onPress={goBack} />
          <View style={{ flex: 1, alignItems: "center", gap: 2 }}>
            <UText v="title" lines={1} style={{ textAlign: "center" }}>{title.trim() || "Эссе"}</UText>
            <SyncLine status={status} />
          </View>
          {kb ? <RoundBtn glyph="keyboard" label="Скрыть клавиатуру" onPress={() => Keyboard.dismiss()} /> : <RoundBtn glyph="target" label="Тема и лимит слов" onPress={() => setTopic(true)} />}
        </View>
        {!hideChrome && <Pills items={tabs} value={tab} onChange={openTab} />}
      </View>

      {tab === "text" ? (
        <WritePanel
          inputRef={input}
          text={text}
          onText={setText}
          title={title}
          onTitle={setTitle}
          prompt={prompt}
          wordLimit={wordLimit}
          onTopic={() => setTopic(true)}
          read={read && read.textHash === hash ? read : null}
          writing={writing}
          onWriting={setWriting}
          busy={busy}
          onCheck={() => run("check")}
          onRead={() => run("read")}
          keyboard={kb}
          bottomInset={ins.bottom}
        />
      ) : (
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: ins.bottom + 40, gap: 14 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {err && <Note kind="bad">{err}</Note>}

          {tab === "check" && (
            <ModePanel
              busy={busy === "check"}
              has={Boolean(check)}
              stale={Boolean(check && check.textHash !== hash)}
              what="проверки"
              limited={limited.check}
              pro={pro}
              short={short}
              otherBusy={busy !== null && busy !== "check"}
              onRun={() => run("check")}
              runTitle={check ? "Проверить заново" : "Проверить"}
              glyph="check"
              intro="6 критериев от 0 до 5 с цитатами из текста, ответ на тему, абзац, который стоит переработать, и одно главное исправление. Балл и уровень считает код по оценкам критериев."
              busyText="Проверяем по 6 критериям… обычно до 30 секунд"
            >
              {check && (
                <>
                  <SourceNote source={check.source} limited={limited.check} />
                  <CheckView check={check} onJump={jumpTo} />
                </>
              )}
            </ModePanel>
          )}

          {tab === "read" && (
            <ModePanel
              busy={busy === "read"}
              has={Boolean(read)}
              stale={Boolean(read && read.textHash !== hash)}
              what="чтения"
              limited={limited.read}
              pro={pro}
              short={short}
              otherBusy={busy !== null && busy !== "read"}
              onRun={() => run("read")}
              runTitle={read ? "Прочитать заново" : "Глубокое чтение"}
              glyph="eye"
              intro="Как читает приёмная комиссия: роль и сила каждого абзаца, что он раскрывает о тебе, уникальность от 0 до 100, заезженные сюжеты и сильные строки."
              busyText="Читаем по абзацам… обычно до 30 секунд"
            >
              {read && (
                <>
                  <SourceNote source={read.source} limited={limited.read} />
                  <ReadView read={read} text={text} onJump={jumpTo} />
                </>
              )}
            </ModePanel>
          )}

          {tab === "uni" && (
            <>
              {limited.uni && <LimitCard pro={pro} onUnlocked={() => run("uni", lastUni.current)} />}
              <UniView
                programs={programs}
                reviews={doc.uni ?? {}}
                hash={hash}
                busy={busy === "uni"}
                limited={limited.uni}
                disabled={short || (busy !== null && busy !== "uni")}
                onRun={(ids) => run("uni", ids)}
                onOpenPrograms={() => go("/programs")}
              />
              {short && <Txt v="tiny" color="faint">Для проверки нужно хотя бы 50 символов текста.</Txt>}
              <PlanLine pro={pro} />
            </>
          )}

          {tab === "versions" && <VersionsView doc={doc} text={text} onSave={saveVersion} onRestore={restore} />}
        </ScrollView>
      )}

      <TopicSheet
        open={topic}
        prompt={prompt}
        limit={limit}
        onClose={() => setTopic(false)}
        onSave={(p, l) => { setPrompt(p); setLimit(l); setTopic(false); }}
      />
    </KeyboardAvoidingView>
  );
}

/** Обёртка разбора: пусто — описание и кнопка; идёт разбор — скелет; есть — результат, пометки и повтор. */
function ModePanel({ busy, has, stale, what, limited, pro, short, otherBusy, onRun, runTitle, glyph, intro, busyText, children }: {
  busy: boolean; has: boolean; stale: boolean; what: string; limited?: boolean; pro: boolean; short: boolean; otherBusy: boolean;
  onRun: () => void; runTitle: string; glyph: GlyphName; intro: string; busyText: string; children: ReactNode;
}) {
  const { t } = useTheme();
  if (busy) {
    return (
      <Animated.View entering={FadeIn.duration(200)} style={{ gap: 14 }}>
        <Card enamel="navy" style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
            <Skeleton w={104} h={104} r={52} style={{ backgroundColor: "rgba(255,255,255,0.12)" }} />
            <View style={{ flex: 1, gap: 10 }}><Skeleton w="50%" h={12} style={{ backgroundColor: "rgba(255,255,255,0.12)" }} /><Skeleton w="80%" h={22} style={{ backgroundColor: "rgba(255,255,255,0.12)" }} /></View>
          </View>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>{busyText}</Txt>
        </Card>
        {[0, 1, 2].map((i) => <Card key={i} style={{ gap: 10 }}><Skeleton w="40%" h={14} /><Skeleton w="92%" /><Skeleton w="70%" /></Card>)}
      </Animated.View>
    );
  }
  if (!has) {
    return (
      <Animated.View entering={FadeInDown.duration(380)} style={{ gap: 14 }}>
        <Panel>
          <View style={[styles.introIco, { backgroundColor: t.infoBg }]}><Glyph name={glyph} size={22} color={t.accent} /></View>
          <Txt v="small" color="muted">{intro}</Txt>
          <ActionBtn title={runTitle} glyph={glyph} disabled={short || otherBusy} onPress={onRun} />
          {short && <Txt v="tiny" color="faint">Для проверки нужно хотя бы 50 символов текста.</Txt>}
        </Panel>
        <PlanLine pro={pro} />
      </Animated.View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      {limited && <LimitCard pro={pro} onUnlocked={onRun} />}
      <StaleNote stale={stale} what={what} onRerun={onRun} busy={otherBusy} />
      {children}
      <ActionBtn title={runTitle} kind="ghost" glyph="refresh" disabled={short || otherBusy} onPress={onRun} />
      <PlanLine pro={pro} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 18, gap: 12, paddingBottom: 10 },
  bar: { flexDirection: "row", alignItems: "center", gap: 10 },
  introIco: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
