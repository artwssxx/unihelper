import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { findQuote, MOMENT_RU, paragraphSpans, READ_DIM_RU, ROLE_RU, STRENGTH_RU, type DeepRead, type MomentKind } from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Ring } from "~/ui/Ring";
import { Txt } from "~/ui/Txt";
import { Label, LinkBtn, Panel, QuoteBox, Tag, UText } from "./ui";

type Mark = { start: number; end: number; kind: MomentKind };

/** Глубокое чтение: роль и сила каждого абзаца, что он раскрывает, уникальность, сильные строки и одно исправление. */
export function ReadView({ read, text, onJump }: { read: DeepRead; text: string; onJump?: (paragraph: number) => void }) {
  const { t } = useTheme();
  const spans = paragraphSpans(text);
  const momentBg: Record<MomentKind, string> = { surprising: t.infoBg, fresh: t.goodBg, earned: t.warnBg };
  const strengthColor = { strong: t.good, ok: t.accent, weak: t.acc } as const;

  return (
    <View style={{ gap: 14 }}>
      <Animated.View entering={FadeInDown.duration(420)}>
        <Card enamel="navy" style={{ gap: 12 }}>
          <View style={styles.hero}>
            <Ring value={read.uniqueness} size={108} stroke={10} label={read.uniqueness == null ? "без ИИ" : "из 100"} />
            <View style={{ flex: 1, gap: 6 }}>
              <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)" }}>Уникальность</Txt>
              <Txt v="title" color="white">Насколько это эссе мог написать только ты</Txt>
            </View>
          </View>
          {read.uniquenessNote ? <UText v="small" color="rgba(255,255,255,0.84)">{read.uniquenessNote}</UText> : null}
          {read.tropes.length > 0 && (
            <View style={{ gap: 7 }}>
              <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }}>Заезженные сюжеты</Txt>
              <View style={styles.wrap}>
                {read.tropes.map((x) => (
                  <View key={x} style={[styles.trope, { backgroundColor: NIGHT.warnBg }]}>
                    <UText v="tiny" color={NIGHT.gold}>{x}</UText>
                  </View>
                ))}
              </View>
            </View>
          )}
        </Card>
      </Animated.View>

      {read.fix && (
        <Panel delay={60} style={{ backgroundColor: t.infoBg, borderColor: "transparent" }}>
          <Label right={onJump ? <LinkBtn title="К абзацу" onPress={() => onJump(read.fix!.paragraph - 1)} /> : undefined}>Одно главное исправление</Label>
          <Txt v="title">{`Абзац ${read.fix.paragraph} · ${READ_DIM_RU[read.fix.dimension]}`}</Txt>
          {read.fix.problem ? <UText v="body" color={t.muted}>{read.fix.problem}</UText> : null}
          {read.fix.try ? (
            <View style={{ gap: 3 }}>
              <Txt v="small" color="accent">Попробуй</Txt>
              <UText v="body">{read.fix.try}</UText>
            </View>
          ) : null}
        </Panel>
      )}

      <Panel delay={100}>
        <Label>По абзацам</Label>
        {read.moments.length > 0 && (
          <View style={styles.wrap}>
            {(Object.keys(momentBg) as MomentKind[]).map((k) => (
              <View key={k} style={[styles.legend, { backgroundColor: momentBg[k] }]}><Txt v="tiny">{MOMENT_RU[k]}</Txt></View>
            ))}
            <Txt v="tiny" color="faint" style={{ alignSelf: "center" }}>— сильные строки в тексте</Txt>
          </View>
        )}
        {spans.map((s) => {
          const p = read.paragraphs.find((x) => x.paragraph === s.n);
          const marks = read.moments
            .filter((m) => m.paragraph === s.n || !spans[m.paragraph - 1])
            .map((m) => {
              const at = findQuote(text, m.quote, s);
              return at && at[0] >= s.start && at[1] <= s.end ? { start: at[0] - s.start, end: at[1] - s.start, kind: m.kind } : null;
            })
            .filter(Boolean) as Mark[];
          return (
            <View key={s.n} style={styles.para}>
              <View style={[styles.bar, { backgroundColor: p ? strengthColor[p.strength] : t.line2 }]} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.paraHead}>
                  <Txt v="tiny" color="eyebrow">{`Абзац ${s.n}`}</Txt>
                  {p && <Tag text={ROLE_RU[p.role]} fg={t.ink} bg={t.fill} />}
                  {p && <Txt v="tiny" color="faint">{STRENGTH_RU[p.strength]}</Txt>}
                </View>
                <Marked text={s.text} marks={marks} bg={momentBg} color={t.ink} />
                {p?.reveals ? (
                  <View style={{ gap: 2 }}>
                    <Txt v="tiny" color="faint">Раскрывает</Txt>
                    <UText v="small" color={t.muted}>{p.reveals}</UText>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
        {!spans.length && <Txt v="small" color="muted">Текст пуст — нечего показать.</Txt>}
      </Panel>

      {read.moments.length > 0 && (
        <Panel delay={140}>
          <Label>Строки, которые работают</Label>
          {read.moments.map((m) => (
            <View key={m.quote} style={{ gap: 4 }}>
              <Txt v="tiny" color="faint">{`Абзац ${m.paragraph} · ${MOMENT_RU[m.kind]}`}</Txt>
              <QuoteBox text={m.quote} />
            </View>
          ))}
        </Panel>
      )}
    </View>
  );
}

/** Абзац с подсвеченными сильными строками (вложенный текст с фоном). */
function Marked({ text, marks, bg, color }: { text: string; marks: Mark[]; bg: Record<MomentKind, string>; color: string }) {
  const parts: { s: string; kind?: MomentKind }[] = [];
  let at = 0;
  for (const m of [...marks].sort((a, b) => a.start - b.start)) {
    if (m.start < at) continue;
    if (m.start > at) parts.push({ s: text.slice(at, m.start) });
    parts.push({ s: text.slice(m.start, m.end), kind: m.kind });
    at = m.end;
  }
  if (at < text.length) parts.push({ s: text.slice(at) });
  return (
    <Text selectable style={[styles.text, { color }]}>
      {parts.map((x, i) => (x.kind ? <Text key={i} style={{ backgroundColor: bg[x.kind], fontFamily: FONT.semi }}>{x.s}</Text> : <Text key={i}>{x.s}</Text>))}
    </Text>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 16 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  trope: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  legend: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  para: { flexDirection: "row", gap: 11 },
  bar: { width: 4, borderRadius: 2 },
  paraHead: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  text: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 23 },
});
