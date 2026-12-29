import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { BAND_RU, CHECK_DIM_RU, FIT_RU, type EssayCheck } from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Ring } from "~/ui/Ring";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { Bar5, Label, LinkBtn, Note, Panel, QuoteBox, Tag, UText } from "./ui";

/** Проверка по 6 критериям: балл и уровень посчитаны кодом (lib/essayKit), цитаты сверены с текстом. */
export function CheckView({ check, onJump }: { check: EssayCheck; onJump?: (paragraph: number) => void }) {
  const { t } = useTheme();
  const fit = check.promptFit;
  // На эмали (она тёмная в обеих темах) — ночные оттенки.
  const n = NIGHT;
  const fitTone = fit === "yes" ? { fg: n.good, bg: n.goodBg } : fit === "no" ? { fg: n.bad, bg: n.badBg } : fit === "partial" ? { fg: n.warn, bg: n.warnBg } : { fg: n.muted, bg: n.fill };
  return (
    <View style={{ gap: 14 }}>
      <Animated.View entering={FadeInDown.duration(420)}>
        <Card enamel="navy" style={{ gap: 14 }}>
          <View style={styles.hero}>
            <Ring value={check.score} size={112} stroke={10} label="из 100" />
            <View style={{ flex: 1, gap: 8 }}>
              <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)" }}>Итог проверки</Txt>
              <Txt v="h2" color="white">{BAND_RU[check.band]}</Txt>
              <View style={[styles.fit, { backgroundColor: fitTone.bg }]}>
                <Txt v="tiny" style={{ color: fitTone.fg }}>{FIT_RU[fit]}</Txt>
              </View>
            </View>
          </View>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.66)" }}>Оценка текста, а не шанс поступления. 3 из 5 по критерию — уже хорошее эссе.</Txt>
          {check.promptFitReason ? <UText v="small" color="rgba(255,255,255,0.86)">{check.promptFitReason}</UText> : null}
        </Card>
      </Animated.View>

      {check.generic && <Note kind="bad">Звучит шаблонно: три и больше критериев почти на нуле.</Note>}
      {check.overLimit && <Note kind="bad">{`Больше лимита: ${check.wordCount} слов при лимите ${check.wordLimit}.`}</Note>}

      {check.firstFix ? (
        <Panel delay={60} style={{ backgroundColor: t.infoBg, borderColor: "transparent" }}>
          <Label>С чего начать</Label>
          <UText v="title">{check.firstFix}</UText>
        </Panel>
      ) : null}

      <Panel delay={100}>
        <Label>6 критериев</Label>
        {check.dimensions.map((d, i) => (
          <View key={d.dim} style={[styles.dim, i > 0 ? { borderTopWidth: 1, borderTopColor: t.line, paddingTop: 12 } : null]}>
            <View style={styles.dimHead}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.dimName}>
                  <Txt v="title">{CHECK_DIM_RU[d.dim].name}</Txt>
                  {check.strongest === d.dim && <Tag text="сильнее всего" fg={t.good} bg={t.goodBg} />}
                </View>
                <Txt v="tiny" color="faint">{CHECK_DIM_RU[d.dim].what}</Txt>
              </View>
              <View style={{ alignItems: "flex-end", gap: 5 }}>
                <Bar5 score={d.score} label={CHECK_DIM_RU[d.dim].name} />
                <Txt v="tiny" color="muted">{`${d.score} из 5`}</Txt>
              </View>
            </View>
            {d.comment ? <UText v="small" color={t.muted}>{d.comment}</UText> : null}
            {d.quote ? <QuoteBox text={d.quote} /> : null}
          </View>
        ))}
      </Panel>

      {check.flaggedText ? (
        <Panel delay={140}>
          <Label right={onJump && check.flaggedParagraph != null ? (
            <LinkBtn title="К абзацу" onPress={() => onJump(check.flaggedParagraph as number)} />
          ) : undefined}>{`Абзац ${(check.flaggedParagraph ?? 0) + 1} стоит переработать`}</Label>
          {check.flaggedReason ? <UText v="small" color={t.muted}>{check.flaggedReason}</UText> : null}
          <QuoteBox text={check.flaggedText.length > 280 ? `${check.flaggedText.slice(0, 280)}…` : check.flaggedText} />
        </Panel>
      ) : null}

      {check.summary ? (
        <Panel delay={180}>
          <Label>Общий комментарий</Label>
          <UText v="body">{check.summary}</UText>
        </Panel>
      ) : null}

      <View style={styles.foot}>
        <Glyph name="check" size={14} color={t.faint} width={2.4} />
        <Txt v="tiny" color="faint" style={{ flex: 1 }}>Цитаты сверены с твоим текстом. ИИ не пишет эссе за тебя — только показывает, что усилить.</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 16 },
  fit: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dim: { gap: 8 },
  dimHead: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  dimName: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  foot: { flexDirection: "row", alignItems: "flex-start", gap: 7, paddingHorizontal: 2 },
});
