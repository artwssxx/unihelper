import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import type { ListeningTranscript } from "@/lib/mocks/listening";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { ListeningMapView } from "./listeningMap";
import { DomainBars } from "./result";
import type { DomainStat, ReviewItem } from "./types";

// Разбор IELTS Listening после сдачи (как у сайта, app/(app)/mocks/result/[id]): верно по частям и текст записи
// по частям — он открывается только после сдачи; на карте Part 2 — правильные места.

/** Верно по частям записи: у вопросов Listening тема (domain) — «Part N». */
export function partStats(review: ReviewItem[]): DomainStat[] {
  const m = new Map<string, DomainStat>();
  for (const it of review) {
    if (!/^Part \d/.test(it.domain)) continue;
    const s = m.get(it.domain) ?? { domain: it.domain, correct: 0, total: 0 };
    s.total++;
    if (it.correct) s.correct++;
    m.set(it.domain, s);
  }
  return [...m.values()].sort((a, b) => a.domain.localeCompare(b.domain));
}

export function PartsBreakdown({ review }: { review: ReviewItem[] }) {
  const parts = partStats(review);
  if (parts.length < 2) return null;
  return <DomainBars domains={parts} title="По частям записи" />;
}

/** Текст записи по частям: свёрнут, по нажатию — реплики и карта с ответами. */
export function Transcripts({ parts, review }: { parts: ListeningTranscript[]; review: ReviewItem[] }) {
  const { t } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const mapAnswers = Object.fromEntries(review.filter((x) => x.skill === "Map labelling").map((x) => [x.answer, x.stem]));
  if (!parts.length) return null;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Txt v="h3">Текст записи</Txt>
        <Txt v="small" color="muted">Найди место, где звучит ответ, и посмотри, что тебя запутало: часто говорящий сначала называет неверный вариант.</Txt>
      </View>
      {parts.map((p) => {
        const on = open === p.id;
        return (
          <Animated.View key={p.id} layout={LinearTransition.duration(220)} style={[styles.part, { borderColor: on ? t.line2 : t.line, backgroundColor: on ? t.fill : "transparent" }]}>
            <Press onPress={() => setOpen(on ? null : p.id)} haptic="select" scale={0.99} accessibilityState={{ expanded: on }} style={styles.head}>
              <Glyph name="headphones" size={18} color={t.accent} />
              <Txt v="title" style={{ flex: 1 }}>{`Part ${p.n}`}</Txt>
              <View style={{ transform: [{ rotate: on ? "180deg" : "0deg" }] }}><Glyph name="down" size={18} color={t.faint} /></View>
            </Press>
            {on ? (
              <Animated.View entering={FadeIn.duration(220)} style={{ gap: 8, marginTop: 10 }}>
                {p.map ? <ListeningMapView map={p.map} answers={mapAnswers} /> : null}
                {p.lines.map((l, i) => {
                  const narrator = l.who === "Narrator";
                  return (
                    <Txt key={i} v="small" noTranslate style={{ color: narrator ? t.muted : t.ink, fontStyle: narrator ? "italic" : "normal" }}>
                      <Txt v="small" noTranslate style={{ fontFamily: FONT.heavy, color: t.ink, fontStyle: "normal" }}>{`${l.who}: `}</Txt>
                      {l.text}
                    </Txt>
                  );
                })}
              </Animated.View>
            ) : null}
          </Animated.View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  part: { borderWidth: 1, borderRadius: 18, padding: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 },
});
