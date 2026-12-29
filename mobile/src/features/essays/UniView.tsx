import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { ALIGN_RU, GOALS, goalFamily, type Alignment, type UniEssayReview } from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Ring } from "~/ui/Ring";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import type { ProgramLite } from "./api";
import { Glyph } from "./glyphs";
import { ActionBtn, Bullets, Label, Panel, Pills, QuoteBox, SourceNote, StaleNote, Tag, UText } from "./ui";

const label = (p: ProgramLite) => p.university || p.name;

/** Эссе под программы из «Моего списка»: цели программы (только из GOALS), что из них видно в тексте, взгляд приёмной комиссии. */
export function UniView({ programs, reviews, hash, busy, limited, disabled, onRun, onOpenPrograms }: {
  programs: ProgramLite[];
  reviews: Record<string, UniEssayReview>;
  hash: string;
  busy: boolean;
  limited?: boolean;
  disabled?: boolean;
  onRun: (ids: string[]) => void;
  onOpenPrograms: () => void;
}) {
  const { t } = useTheme();
  const [pick, setPick] = useState<string[]>(() => programs.slice(0, 2).map((p) => p.id));
  const [open, setOpen] = useState<string | null>(null);
  const done = programs.filter((p) => reviews[p.id]);
  const cur = reviews[open && reviews[open] ? open : done[0]?.id ?? ""];
  const alignTone: Record<Alignment, { fg: string; bg: string }> = { strong: { fg: t.good, bg: t.goodBg }, partial: { fg: t.warn, bg: t.warnBg }, missing: { fg: t.bad, bg: t.badBg } };

  if (!programs.length) {
    return (
      <Panel>
        <View style={[styles.emptyIco, { backgroundColor: t.infoBg }]}><Glyph name="grad" size={22} color={t.accent} /></View>
        <Txt v="h3">В «Моём списке» пока нет программ</Txt>
        <Txt v="small" color="muted">Добавь программы — и здесь можно будет проверить, отвечает ли эссе на то, что каждая из них ждёт от мотивационного письма.</Txt>
        <ActionBtn title="Открыть подбор" kind="ghost" glyph="grad" onPress={onOpenPrograms} style={{ alignSelf: "flex-start" }} />
      </Panel>
    );
  }

  // До проверки — что ждут выбранные программы (официальные требования к письму).
  const families = [...new Set(programs.filter((p) => pick.includes(p.id)).map((p) => goalFamily(p)))];

  return (
    <View style={{ gap: 14 }}>
      <Panel>
        <Label right={<Txt v="tiny" color="faint">{`${pick.length} из 3`}</Txt>}>Для каких программ проверить</Label>
        <View style={styles.wrap}>
          {programs.map((p) => {
            const on = pick.includes(p.id);
            return (
              <Press key={p.id} onPress={() => setPick((x) => (on ? x.filter((i) => i !== p.id) : [...x, p.id].slice(-3)))} haptic="select" scale={0.96} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                style={[styles.chip, on ? { backgroundColor: t.infoBg, borderColor: t.accent } : { backgroundColor: t.fill, borderColor: t.line2 }]}>
                {on && <Glyph name="check" size={14} color={t.accent} width={2.6} />}
                <UText v="small" color={on ? t.ink : t.muted} lines={1} style={{ maxWidth: 230 }}>{label(p)}</UText>
              </Press>
            );
          })}
        </View>
        <ActionBtn title={busy ? "Сверяем с целями программ…" : "Проверить под программы"} glyph="target" loading={busy} disabled={disabled || !pick.length} onPress={() => onRun(pick)} />
        <Txt v="tiny" color="faint">Цели взяты из официальных требований к мотивационному письму программы (GKS, Stipendium Hungaricum, Türkiye Bursları, DAAD, Common App, UCAS). Свои цели ИИ не добавляет. Детали сверяй на сайте программы.</Txt>
      </Panel>

      {busy && !cur && (
        <Card style={{ gap: 12 }}><Skeleton w="40%" h={14} /><Skeleton h={60} r={16} /><Skeleton h={60} r={16} /></Card>
      )}

      {done.length > 1 && (
        <Pills items={done.map((p) => ({ key: p.id, label: label(p).slice(0, 34), badge: reviews[p.id].source === "ai" ? String(reviews[p.id].alignment) : undefined }))} value={cur?.programId ?? ""} onChange={setOpen} />
      )}

      {cur ? (
        <Animated.View key={cur.programId + cur.at} entering={FadeInDown.duration(380)} style={{ gap: 14 }}>
          <StaleNote stale={cur.textHash !== hash} what="проверки под программу" />
          <SourceNote source={cur.source} limited={limited} />
          <Card enamel="navy" style={{ gap: 12 }}>
            <View style={styles.hero}>
              <Ring value={cur.source === "ai" ? cur.alignment : null} size={104} stroke={10} label={cur.source === "ai" ? "из 100" : "без ИИ"} />
              <View style={{ flex: 1, gap: 5 }}>
                <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)" }}>Соответствие целям</Txt>
                <UText v="title" color="#fff" lines={3}>{cur.name}</UText>
                <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }}>{GOALS[cur.family].label}</Txt>
              </View>
            </View>
            {cur.fitSummary ? <UText v="small" color="rgba(255,255,255,0.86)">{cur.fitSummary}</UText> : null}
          </Card>

          <Panel>
            <Label>Что ждёт программа</Label>
            {cur.goals.map((g, i) => (
              <View key={g.key} style={[{ gap: 7 }, i > 0 ? { borderTopWidth: 1, borderTopColor: t.line, paddingTop: 12 } : null]}>
                <View style={styles.goalHead}>
                  <Txt v="title" style={{ flex: 1, fontSize: 15 }}>{g.goal}</Txt>
                  <Tag text={ALIGN_RU[g.alignment]} fg={alignTone[g.alignment].fg} bg={alignTone[g.alignment].bg} />
                </View>
                {g.evidence ? <QuoteBox text={g.evidence} /> : null}
                {g.suggestion ? <UText v="small" color={t.muted}>{g.suggestion}</UText> : null}
              </View>
            ))}
          </Panel>

          {cur.reaction && (
            <Panel>
              <Label>Как может прочитать приёмная комиссия</Label>
              {cur.reaction.summary ? <UText v="body">{cur.reaction.summary}</UText> : null}
              {cur.reaction.positive.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Txt v="small" style={{ color: t.good }}>Скорее понравится</Txt>
                  <Bullets items={cur.reaction.positive} color={t.good} />
                </View>
              )}
              {cur.reaction.concerns.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Txt v="small" style={{ color: t.bad }}>Может насторожить</Txt>
                  <Bullets items={cur.reaction.concerns} color={t.bad} />
                </View>
              )}
            </Panel>
          )}
          {cur.risks.length > 0 && (
            <Panel>
              <Label>Риски для этой программы</Label>
              <Bullets items={cur.risks} color={t.warn} />
            </Panel>
          )}
          {cur.supplementTips.length > 0 && (
            <Panel>
              <Label>Что ещё обычно просят в заявке</Label>
              <Bullets items={cur.supplementTips} color={t.accent} />
            </Panel>
          )}
          <Txt v="tiny" color="faint">Соответствие считает код по целям: «видно» — полностью, «частично» — наполовину. «Видно» без дословной цитаты из эссе засчитывается как «частично». Это оценка текста, а не шанс поступления.</Txt>
        </Animated.View>
      ) : !busy && families.length > 0 ? (
        <Panel>
          <Label>Что ждут выбранные программы</Label>
          {families.map((f) => (
            <View key={f} style={{ gap: 6 }}>
              <Txt v="small" color="accent">{GOALS[f].label}</Txt>
              <Bullets ui items={GOALS[f].goals.map((g) => g.goal)} />
            </View>
          ))}
        </Panel>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1 },
  hero: { flexDirection: "row", alignItems: "center", gap: 16 },
  goalHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  emptyIco: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
