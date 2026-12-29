import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { filterNotes, noteEntries, noteExport, type NoteEntry, type NoteFilter } from "@/lib/lessonNotes";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { saveNote, useLessons } from "./model";
import { tr } from "~/i18n";

// «Мои заметки»: заметки к урокам, отмеченные пункты конспектов и сохранённые уроки — с поиском и фильтрами
// (noteEntries/filterNotes у сайта). Видны только ученику.

const FILTERS: { id: NoteFilter; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "text", label: "С заметками" },
  { id: "marked", label: "Важное" },
  { id: "saved", label: "Сохранённые" },
];
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

export function NotesScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { ready, lessons, courses, notes } = useLessons();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [copied, setCopied] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const all = useMemo(() => noteEntries(notes, lessons, (id) => courses.find((c) => c.id === id)?.title ?? ""), [notes, lessons, courses]);
  const list = filterNotes(all, q, filter);

  async function copy(key: string, text: string) {
    await Clipboard.setStringAsync(text).catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
  }

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.topRow}>
          <Press onPress={() => (router.canGoBack() ? router.back() : router.replace("/lessons" as Href))} haptic="select" style={styles.back} accessibilityLabel="Назад">
            <Icon name="back" size={20} color={t.accent} /><Txt v="small" color="accent">Уроки</Txt>
          </Press>
          {list.length > 0 ? (
            <Press onPress={() => void copy("all", list.map((e) => noteExport(e)).join("\n\n———\n\n"))} haptic={false} style={[styles.pill, { backgroundColor: t.fill, borderColor: t.line2 }]}>
              <Glyph name="copy" size={16} color={t.ink} />
              <Txt v="small">{copied === "all" ? "Скопировано" : "Скопировать всё"}</Txt>
            </Press>
          ) : null}
        </View>

        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
          <Txt v="eyebrow">Уроки</Txt>
          <Txt v="h1">Мои <Txt v="h1" serif style={{ color: t.accent }}>заметки</Txt></Txt>
          <Txt v="small" color="muted">Заметки к урокам, отмеченные пункты конспектов и сохранённые уроки. Видны только тебе.</Txt>
        </Animated.View>

        {!ready ? (
          [0, 1].map((i) => <Card key={i} style={{ gap: 10 }}><Skeleton w="30%" h={11} /><Skeleton w="70%" h={18} /><Skeleton h={50} /></Card>)
        ) : all.length === 0 ? (
          <Animated.View entering={FadeInDown.delay(80).duration(480)}>
            <Card enamel="navy" style={{ gap: 12 }}>
              <View style={[styles.emptyIcon, { backgroundColor: "rgba(255,255,255,0.1)" }]}><Glyph name="note" size={26} color="#ffffff" /></View>
              <Txt v="h3" color="white">Заметок пока нет</Txt>
              <Txt style={{ color: "rgba(255,255,255,0.82)" }}>Открой любой урок: под конспектом — поле для заметок, звёздочка отмечает важный пункт, закладка сохраняет урок сюда.</Txt>
              <Button title="К урокам" onPress={() => router.replace("/lessons" as Href)} />
            </Card>
          </Animated.View>
        ) : (
          <>
            <View style={[styles.search, { backgroundColor: t.surface, borderColor: t.line2 }]}>
              <Glyph name="search" size={18} color={t.faint} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr("Поиск по заметкам и урокам")} placeholderTextColor={t.faint} autoCorrect={false} returnKeyType="search" accessibilityLabel={tr("Поиск по заметкам")} style={[styles.searchInput, { color: t.ink }]} />
              {q ? <Press onPress={() => setQ("")} haptic="select" accessibilityLabel="Очистить" style={{ padding: 6 }}><Glyph name="close" size={16} color={t.faint} /></Press> : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
              {FILTERS.map((f) => (
                <Press key={f.id} onPress={() => setFilter(f.id)} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ selected: filter === f.id }} style={[styles.chip, filter === f.id ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: t.fill, borderColor: t.line2 }]}>
                  <Txt v="small" style={{ color: filter === f.id ? t.bg : t.muted }}>{f.label}</Txt>
                </Press>
              ))}
            </ScrollView>
            {!list.length ? <Txt v="small" color="muted">Ничего не нашлось. Попробуй другое слово или фильтр.</Txt> : null}
            {list.map((e, i) => (
              <Animated.View key={e.lessonId} entering={FadeInDown.delay(Math.min(i, 6) * 60).duration(420)} layout={LinearTransition.springify().damping(18)}>
                <Entry e={e} notes={notes} copied={copied === e.lessonId} onCopy={() => void copy(e.lessonId, noteExport(e))} />
              </Animated.View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Entry({ e, notes, copied, onCopy }: { e: NoteEntry; notes: Parameters<typeof saveNote>[1]; copied: boolean; onCopy: () => void }) {
  const { t } = useTheme();
  const [more, setMore] = useState(false);
  const long = e.text.length > 280;
  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.entryHead}>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="tiny" color="faint" style={{ textTransform: "uppercase", letterSpacing: 0.8 }}>{e.course}</Txt>
          <Press onPress={() => router.push(`/lessons/${e.lessonId}` as Href)} haptic="select" scale={0.99}>
            <Txt v="h3">{e.title}</Txt>
          </Press>
          <Txt v="tiny" color="faint">{`Изменено ${when(e.updatedAt)}`}</Txt>
        </View>
        {e.saved ? (
          <Press onPress={() => void saveNote(e.lessonId, notes, { saved: false })} haptic="select" accessibilityLabel="Убрать из сохранённых" style={[styles.savedPill, { backgroundColor: t.infoBg }]}>
            <Glyph name="bookmark" size={13} color={t.accent} fill={t.accent} />
            <Txt v="tiny" color="accent">Сохранён</Txt>
          </Press>
        ) : null}
      </View>
      {e.marked.length ? (
        <View style={[styles.marked, { backgroundColor: t.warnBg }]}>
          {e.marked.map((m, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ marginTop: 3 }}><Glyph name="star" size={14} color={t.acc} fill={t.acc} /></View>
              <Txt v="small" style={{ flex: 1, lineHeight: 20 }}>{m}</Txt>
            </View>
          ))}
        </View>
      ) : null}
      {e.text ? (
        <Animated.View layout={LinearTransition}>
          <Txt style={{ fontSize: 16, lineHeight: 25, fontFamily: FONT.regular }} numberOfLines={long && !more ? 6 : undefined}>{e.text}</Txt>
          {long ? (
            <Press onPress={() => setMore(!more)} haptic="select" style={{ paddingTop: 6, alignSelf: "flex-start" }}>
              <Animated.View key={String(more)} entering={FadeIn}><Txt v="small" color="accent">{more ? "Свернуть" : "Читать полностью"}</Txt></Animated.View>
            </Press>
          ) : null}
        </Animated.View>
      ) : null}
      <View style={styles.actions}>
        <Press onPress={() => router.push(`/lessons/${e.lessonId}` as Href)} haptic="select" style={[styles.pill, { backgroundColor: t.fill, borderColor: t.line2 }]}>
          <Glyph name="pen" size={15} color={t.ink} />
          <Txt v="small">Открыть и дописать</Txt>
        </Press>
        {e.text || e.marked.length ? (
          <Press onPress={onCopy} haptic={false} style={[styles.pill, { backgroundColor: t.fill, borderColor: t.line2 }]}>
            <Glyph name="copy" size={15} color={t.ink} />
            <Txt v="small">{copied ? "Скопировано" : "Скопировать"}</Txt>
          </Press>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, paddingRight: 12 },
  pill: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  emptyIcon: { width: 54, height: 54, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 50, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontFamily: FONT.semi, fontSize: 16, paddingVertical: 10 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  entryHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  savedPill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  marked: { borderRadius: 16, padding: 12, gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
