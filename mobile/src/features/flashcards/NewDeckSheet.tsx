import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { MAX_DECKS, newDeck, parseCards, type Flashcard } from "@/lib/flashcards";
import { tr } from "~/i18n";
import { api } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { ChipRow, Field, Label, Sheet, openDeck } from "./kit";
import { saveDeck } from "./practice";

type Draft = { title: string; cards: Flashcard[]; ai: boolean };

/** Новая колода: списком «термин — значение» или с ИИ — по теме или по своему конспекту (как /flashcards/new на сайте). */
export function NewDeckSheet({ open, onClose, count }: { open: boolean; onClose: () => void; count: number }) {
  const { t } = useTheme();
  const [tab, setTab] = useState<"list" | "ai">("list");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [n, setN] = useState(15);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = count >= MAX_DECKS;
  const parsed = parseCards(text);

  // Закрыли лист — начинаем заново в следующий раз.
  useEffect(() => {
    if (open) return;
    const id = setTimeout(() => { setDraft(null); setError(null); setBusy(false); }, 300);
    return () => clearTimeout(id);
  }, [open]);

  function create(name: string, cards: Flashcard[], ai: boolean) {
    const d = { ...newDeck(name, cards, ai ? "ai" : "manual"), ...(ai ? { description: "Собрано ИИ — проверь карточки" } : {}) };
    if (!saveDeck(d, true)) return setError(`Уже ${MAX_DECKS} колод — удали ненужную, чтобы создать новую.`);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setTitle(""); setText(""); setTopic("");
    onClose();
    setTimeout(() => openDeck(d.id), 260);
  }

  async function generate() {
    setBusy(true);
    setError(null);
    const res = await api("/api/ai/flashcards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic: topic.trim() || undefined, text: text.trim() || undefined, count: n }),
    }).catch(() => null);
    const j = (await res?.json().catch(() => null)) as { title?: string; cards?: Flashcard[]; source?: string; error?: string } | null;
    setBusy(false);
    if (!res) return setError("Нет связи с сервером. Проверь интернет и попробуй ещё раз.");
    if (!res.ok || !j?.cards?.length) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setError(
        j?.error === "limit" || res.status === 429 ? "На сегодня лимит колод от ИИ исчерпан (5 в день). Добавь карточки списком."
        : j?.error === "no_ai" ? "ИИ сейчас недоступен. Вставь карточки списком «термин — значение»."
        : "Не получилось собрать карточки. Попробуй уточнить тему или добавь карточки списком.",
      );
      return;
    }
    const cards = j.cards.map((c, i) => ({ ...c, id: c.id || `c${i + 1}` }));
    setDraft({ title: j.title || topic || "Колода", cards, ai: j.source === "ai" });
  }

  return (
    <Sheet open={open} onClose={onClose} title={draft ? "Проверь карточки" : "Новая колода"}>
      {full ? (
        <View style={[styles.note, { backgroundColor: t.warnBg }]}>
          <Txt v="small" style={{ color: t.warn }}>{`Уже ${MAX_DECKS} колод — удали ненужную, чтобы создать новую.`}</Txt>
        </View>
      ) : null}

      {draft ? (
        <Animated.View entering={FadeIn.duration(220)} style={{ gap: 14 }}>
          <Label text="Название">
            <Field value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} maxLength={80} />
          </Label>
          {draft.ai ? <Txt v="small" color="muted">Собрано ИИ — проверь карточки. Лишние убери крестиком, исправить можно после создания.</Txt> : null}
          <View style={[styles.list, { borderColor: t.line }]}>
            {draft.cards.map((c, i) => (
              <Animated.View key={c.id} exiting={FadeOut.duration(160)} layout={LinearTransition.springify().damping(18)} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="title" noTranslate>{c.front}</Txt>
                  <Txt v="small" color="muted" noTranslate>{c.back}</Txt>
                  {c.example ? <Txt v="tiny" color="faint" noTranslate style={{ fontStyle: "italic" }}>{c.example}</Txt> : null}
                </View>
                <Press onPress={() => setDraft({ ...draft, cards: draft.cards.filter((x) => x.id !== c.id) })} haptic="select" hitSlop={6} accessibilityLabel={`${tr("Убрать")} ${c.front}`} style={[styles.x, { backgroundColor: t.fill }]}>
                  <Glyph name="close" size={16} color={t.muted} />
                </Press>
              </Animated.View>
            ))}
          </View>
          {error ? <Txt v="small" style={{ color: t.bad }}>{error}</Txt> : null}
          <Button title={`Создать колоду (карточек: ${draft.cards.length})`} disabled={!draft.cards.length || full} onPress={() => create(draft.title, draft.cards, draft.ai)} />
          <Button kind="ghost" title="Назад" onPress={() => setDraft(null)} />
        </Animated.View>
      ) : (
        <>
          <Segmented items={[{ key: "list", label: "Списком" }, { key: "ai", label: "С ИИ" }]} value={tab} onChange={(k) => { setTab(k); setError(null); }} />
          {tab === "list" ? (
            <Animated.View key="list" entering={FadeInDown.duration(240)} style={{ gap: 14 }}>
              <Label text="Название">
                <Field value={title} onChangeText={setTitle} maxLength={80} placeholder={tr("Например: Биология — клетка")} />
              </Label>
              <Label text="Карточки: «термин — значение», каждая с новой строки">
                <Field
                  value={text}
                  onChangeText={setText}
                  multiline
                  autoCapitalize="none"
                  placeholder={"mitochondria — the part of a cell that produces energy\nosmosis: movement of water through a membrane"}
                  style={{ minHeight: 170 }}
                />
              </Label>
              <Txt v="small" color="faint">Разделитель — тире, двоеточие или табуляция (можно скопировать две колонки из таблицы).</Txt>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Glyph name={parsed.length ? "checkCircle" : "list"} size={18} color={parsed.length ? t.good : t.faint} />
                <Txt v="small" color={parsed.length ? "ink" : "faint"}>{`Найдено карточек: ${parsed.length}`}</Txt>
              </View>
              {error ? <Txt v="small" style={{ color: t.bad }}>{error}</Txt> : null}
              <Button title="Создать колоду" disabled={!parsed.length || full} onPress={() => create(title, parsed, false)} />
            </Animated.View>
          ) : (
            <Animated.View key="ai" entering={FadeInDown.duration(240)} style={{ gap: 14 }}>
              <Label text="Тема">
                <Field value={topic} onChangeText={setTopic} maxLength={200} placeholder={tr("Например: IELTS Writing Task 1 — слова для описания графиков")} />
              </Label>
              <Label text="Или вставь свой конспект — карточки будут только по нему">
                <Field value={text} onChangeText={setText} multiline maxLength={8000} />
              </Label>
              <Label text="Сколько карточек">
                <View style={{ marginHorizontal: -20 }}>
                  <ChipRow items={[10, 15, 20, 30].map((k) => ({ key: k, label: String(k) }))} value={n} onChange={setN} inset={20} />
                </View>
              </Label>
              {error ? (
                <View style={[styles.note, { backgroundColor: t.badBg }]}>
                  <Txt v="small" style={{ color: t.bad }}>{error}</Txt>
                </View>
              ) : null}
              <Button title={busy ? "Собираем карточки…" : "Собрать карточки"} icon={busy ? undefined : <Glyph name="wand" size={18} color={t.onCta} />} loading={busy} disabled={full || (!topic.trim() && !text.trim())} onPress={generate} />
              <Txt v="tiny" color="faint">ИИ может ошибаться: перед созданием колоды карточки можно проверить и убрать лишние.</Txt>
            </Animated.View>
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  list: { borderWidth: 1, borderRadius: 18, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  x: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
