import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { BACK_MAX, FRONT_MAX, MAX_CARDS_PER_DECK, parseCards, type Deck, type Flashcard } from "@/lib/flashcards";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { ChipRow, Field, Label, Sheet } from "./kit";
import { deleteDeck, saveDeck } from "./practice";

/** Редактор своей колоды: название, новых в день, карточки (правка, удаление, добавление списком), удаление колоды — как на сайте. */
export function EditDeckSheet({ deck, open, onClose, onDeleted }: { deck: Deck; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const { t } = useTheme();
  const [bulk, setBulk] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  const save = (patch: Partial<Deck>) => saveDeck({ ...deck, ...patch });
  const setCard = (cid: string, patch: Partial<Flashcard>) => save({ cards: deck.cards.map((c) => (c.id === cid ? { ...c, ...patch } : c)) });
  const maxId = () => Math.max(0, ...deck.cards.map((c) => Number(c.id.replace(/\D/g, "")) || 0));
  const parsed = parseCards(bulk);

  const remove = () =>
    Alert.alert(tr("Удалить колоду?"), tr("Колода и её прогресс удалятся. Вернуть нельзя."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить"), style: "destructive", onPress: () => { deleteDeck(deck.id); onClose(); onDeleted(); } },
    ]);

  return (
    <Sheet open={open} onClose={onClose} title="Редактировать колоду">
      <Label text="Название">
        <Field value={deck.title} onChangeText={(v) => save({ title: v })} maxLength={80} />
      </Label>
      <Label text="Новых карточек в день">
        <View style={{ marginHorizontal: -20 }}>
          <ChipRow items={[5, 10, 15, 20, 30, 50].map((k) => ({ key: k, label: String(k) }))} value={deck.newPerDay} onChange={(k) => save({ newPerDay: k })} inset={20} />
        </View>
      </Label>

      <Txt v="title" style={{ marginTop: 4 }}>{`Карточки: ${deck.cards.length}`}</Txt>
      <View style={[styles.list, { borderColor: t.line }]}>
        {deck.cards.map((c, i) => (
          <Animated.View key={c.id} exiting={FadeOut.duration(150)} layout={LinearTransition.springify().damping(18)} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
            {edit === c.id ? (
              <Animated.View entering={FadeIn.duration(160)} style={{ flex: 1, gap: 8 }}>
                <Field value={c.front} onChangeText={(v) => setCard(c.id, { front: v })} maxLength={FRONT_MAX} accessibilityLabel={tr("Лицевая сторона")} autoFocus />
                <Field value={c.back} onChangeText={(v) => setCard(c.id, { back: v })} maxLength={BACK_MAX} accessibilityLabel={tr("Обратная сторона")} multiline style={{ minHeight: 70 }} />
              </Animated.View>
            ) : (
              <Press onPress={() => setEdit(c.id)} haptic="select" scale={0.99} style={{ flex: 1, gap: 2 }}>
                <Txt v="title" noTranslate>{c.front}</Txt>
                <Txt v="small" color="muted" noTranslate numberOfLines={2}>{c.back}</Txt>
              </Press>
            )}
            <View style={{ gap: 6 }}>
              <Press onPress={() => setEdit(edit === c.id ? null : c.id)} haptic="select" hitSlop={4} accessibilityLabel={tr(edit === c.id ? "Готово" : "Изменить")} style={[styles.x, { backgroundColor: edit === c.id ? t.infoBg : t.fill }]}>
                <Glyph name={edit === c.id ? "check" : "pen"} size={16} color={edit === c.id ? t.accent : t.muted} />
              </Press>
              <Press onPress={() => { if (edit === c.id) setEdit(null); save({ cards: deck.cards.filter((x) => x.id !== c.id) }); }} haptic="select" hitSlop={4} accessibilityLabel={tr("Удалить карточку")} style={[styles.x, { backgroundColor: t.fill }]}>
                <Glyph name="trash" size={16} color={t.bad} />
              </Press>
            </View>
          </Animated.View>
        ))}
      </View>
      {deck.cards.length < MAX_CARDS_PER_DECK ? (
        <Button
          kind="ghost"
          title="Добавить карточку"
          icon={<Glyph name="plus" size={18} color={t.ink} />}
          onPress={() => {
            const id = `c${maxId() + 1}`;
            save({ cards: [...deck.cards, { id, front: tr("Новая карточка"), back: tr("Ответ") }] });
            setEdit(id);
          }}
        />
      ) : null}

      <Label text="Добавить списком: «термин — значение», по строке">
        <Field value={bulk} onChangeText={setBulk} multiline autoCapitalize="none" placeholder={"photosynthesis — making food from sunlight\nosmosis: movement of water"} style={{ minHeight: 110 }} />
      </Label>
      {bulk.trim() ? (
        <Button
          title={parsed.length ? `Добавить карточек: ${parsed.length}` : "Не нашёл пар «термин — значение»"}
          disabled={!parsed.length}
          onPress={() => {
            let n = maxId();
            save({ cards: [...deck.cards, ...parsed.map((c) => ({ ...c, id: `c${++n}` }))].slice(0, MAX_CARDS_PER_DECK) });
            setBulk("");
          }}
        />
      ) : null}

      <View style={[styles.danger, { borderTopColor: t.line }]}>
        <Press onPress={remove} haptic="medium" style={[styles.del, { borderColor: t.bad, backgroundColor: t.badBg }]}>
          <Glyph name="trash" size={18} color={t.bad} />
          <Txt v="title" style={{ color: t.bad }}>Удалить колоду</Txt>
        </Press>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: 18, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  x: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  danger: { borderTopWidth: 1, paddingTop: 16, marginTop: 4 },
  del: { minHeight: 50, borderRadius: 16, borderWidth: 1.5, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
});
