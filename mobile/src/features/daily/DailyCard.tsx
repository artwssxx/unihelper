import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { addDailyCard, DAILY_DECK, inDailyDeck, tashkentDay, translation, type DailyItem } from "@/lib/dailyCard";
import { useLang } from "~/i18n";
import { api } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { flushPractice, saveDeck, usePractice } from "~/features/flashcards/practice";

// Главная: «каждый день новое» — слово, формула SAT Math или факт о поступлении (как на сайте, lib/dailyCard.ts;
// выбор — /api/daily по дате Ташкента). «В карточки» — в свою колоду «Карточки дня» тем же путём, что колоды приложения.

export function DailyCard() {
  const { t } = useTheme();
  const lang = useLang();
  const { view } = usePractice();
  const [item, setItem] = useState<DailyItem | null>(null);
  const [full, setFull] = useState(false);

  useEffect(() => {
    let off = false;
    api(`/api/daily?day=${tashkentDay(new Date())}&lang=${lang}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { item?: DailyItem } | null) => { if (!off) setItem(j?.item ?? null); })
      .catch(() => {});
    return () => { off = true; };
  }, [lang]);

  if (!item) return null;
  const added = inDailyDeck(view.flashDecks, item);
  const add = () => {
    const r = addDailyCard(view.flashDecks, item, new Date());
    if (r.result === "full") return setFull(true);
    const deck = r.decks.find((d) => d.id === DAILY_DECK);
    if (r.result === "added" && deck) {
      saveDeck(deck, !view.flashDecks?.some((d) => d.id === DAILY_DECK));
      void flushPractice();
    }
  };
  const head = item.kind === "word" ? "Слово дня" : item.kind === "formula" ? "Формула дня" : "Факт дня";
  const tag = item.kind === "fact" ? "Поступление" : item.kind === "formula" ? "SAT Math" : item.topic === "Эссе" ? "Эссе и IELTS Writing" : item.topic;

  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.row}>
        <View style={[styles.ico, { backgroundColor: t.infoBg }]}><Icon name={item.kind === "word" ? "cards" : item.kind === "formula" ? "grad" : "spark"} size={20} color={t.accent} /></View>
        <Txt v="eyebrow" style={{ flex: 1 }}>{head}</Txt>
        <View style={[styles.pill, { backgroundColor: t.fill }]}><Txt v="tiny" color="muted">{tag}</Txt></View>
      </View>
      {item.kind === "word" && (
        <>
          <Txt v="h2" noTranslate>{item.card.front}</Txt>
          {translation(item.card, lang) ? <Txt v="title" color="accent" noTranslate>{translation(item.card, lang)}</Txt> : null}
          <Txt noTranslate>{item.card.back}</Txt>
          {item.card.example ? <Txt v="small" color="muted" noTranslate style={{ fontStyle: "italic" }}>{item.card.example}</Txt> : null}
        </>
      )}
      {item.kind === "formula" && (
        <>
          <Txt v="h3" noTranslate>{translation(item.card, lang) ?? item.card.front}</Txt>
          {lang !== "en" ? <Txt v="small" color="muted" noTranslate>{item.card.front}</Txt> : null}
          <View style={[styles.formula, { backgroundColor: t.fill }]}><Txt noTranslate style={{ fontFamily: FONT.heavy, fontSize: 19 }}>{item.card.back}</Txt></View>
        </>
      )}
      {item.kind === "fact" && (
        <>
          <Txt v="h3" noTranslate>{item.fact.title}</Txt>
          <Txt noTranslate>{item.fact.text}</Txt>
        </>
      )}
      <View style={[styles.row, { marginTop: 4 }]}>
        {item.kind === "fact" ? (
          <>
            <Press onPress={() => void Linking.openURL(item.fact.url)} haptic="select" accessibilityRole="link" style={[styles.btn, { borderColor: t.line2 }]}>
              <Txt v="small" noTranslate>{item.fact.host}</Txt>
              <Icon name="external" size={15} color={t.muted} />
            </Press>
            <Press onPress={() => router.push({ pathname: "/yuni", params: { q: `Расскажи подробнее: ${item.fact.title}` } })} haptic="select" style={styles.link}>
              <Txt v="small" color="accent">Спросить Юни</Txt>
            </Press>
          </>
        ) : added ? (
          <Press onPress={() => router.push({ pathname: "/flashcards/[deck]", params: { deck: DAILY_DECK } })} haptic="select" style={[styles.btn, { borderColor: t.line2 }]}>
            <Icon name="check" size={16} color={t.good} />
            <Txt v="small">В карточках</Txt>
          </Press>
        ) : (
          <Press onPress={add} haptic="medium" accessibilityRole="button" style={[styles.btn, { borderColor: t.accent, backgroundColor: t.infoBg }]}>
            <Icon name="plus" size={16} color={t.accent} />
            <Txt v="small" color="accent">В карточки</Txt>
          </Press>
        )}
        {item.kind !== "fact" && <Txt v="tiny" color="faint">Завтра — новое</Txt>}
      </View>
      {full ? <Txt v="small" style={{ color: t.warn }}>Своих колод уже 30 — удали лишнюю в «Флеш-карточках».</Txt> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  ico: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  formula: { alignSelf: "flex-start", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  btn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14 },
  link: { minHeight: 40, justifyContent: "center", paddingHorizontal: 6 },
});
