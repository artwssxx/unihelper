import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { isPartial, partGroups, type PartOption, type SectionDef } from "./catalog";
import { Glyph } from "./glyphs";
import { Sheet } from "./Sheet";
import { Fact, GlyphBadge } from "./ui";
import type { MockScope } from "./types";

// Экран «Моки»: экзамены — «посадочные талоны» (корешок с минутами отрывается пунктиром), выбор части — нижним листом.

const BARS = [3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 3, 1, 2];

/** Что нужно талону: секция мока или полный мок (FullDef). */
export type TicketDef = Pick<SectionDef, "tone" | "family" | "title" | "glyph" | "text" | "facts" | "minutes" | "minutesLabel">;

export function Ticket({ def, last, badge, index, onPress }: { def: TicketDef; last?: string | null; badge?: { text: string; tone: "accent" | "warn" | "good" } | null; index: number; onPress: () => void }) {
  const { t } = useTheme();
  const colors = def.tone === "blue" ? t.cardBlue : t.cardOrange;
  return (
    <Animated.View entering={FadeInDown.delay(140 + index * 70).duration(520)}>
      <Press onPress={onPress} scale={0.975} accessibilityRole="button" accessibilityLabel={`${def.family} ${def.title}`} style={[styles.ticket, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
        <View style={styles.main}>
          <View style={styles.top}>
            <GlyphBadge glyph={def.glyph} tone={def.tone} size={38} />
            <Txt v="eyebrow" style={{ color: def.tone === "blue" ? t.accent : t.acc, flex: 1 }}>{def.family}</Txt>
            {badge ? <Fact text={badge.text} tone={badge.tone} /> : null}
          </View>
          <Txt v="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{def.title}</Txt>
          <Txt v="small" color="muted" numberOfLines={2}>{def.text}</Txt>
          <View style={styles.facts}>
            {def.facts.map((f) => <Fact key={f} text={f} />)}
          </View>
          {last ? (
            <View style={styles.last}>
              <Glyph name="trend" size={14} color={t.faint} />
              <Txt v="tiny" color="faint">Последний:</Txt>
              <Txt v="tiny" color="ink">{last}</Txt>
            </View>
          ) : null}
        </View>
        <View style={styles.perf}>
          {Array.from({ length: 11 }, (_, i) => <View key={i} style={[styles.hole, { backgroundColor: t.line2 }]} />)}
        </View>
        <LinearGradient colors={colors} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.stub}>
          <View style={styles.rim} />
          <Txt style={styles.min}>{def.minutesLabel ?? def.minutes}</Txt>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.78)", marginTop: -2 }}>мин</Txt>
          <View style={styles.bars}>
            {BARS.map((w, i) => <View key={i} style={{ width: w, height: 18, backgroundColor: "rgba(255,255,255,0.4)" }} />)}
          </View>
          <View style={styles.go}><Glyph name="arrow" size={17} color="#ffffff" /></View>
        </LinearGradient>
      </Press>
    </Animated.View>
  );
}

/** Выбор, что пройти: полный мок, модуль, тема, текст или задание. */
export function PartSheet(props: {
  def: SectionDef | null;
  open: boolean;
  onClose: () => void;
  lock: string | null;
  writingNote: string | null;
  onStart: (scope: MockScope) => void;
  onCalculator?: () => void;
  onPro?: () => void;
}) {
  const { t } = useTheme();
  const { def, lock } = props;
  const groups = def ? partGroups(def.key) : [];
  const all = groups.flatMap((g) => g.options);
  const firstPart = all.find((o) => o.scope.kind !== "full");
  // Полный мок закрыт лимитом Free — сразу предлагаем часть (как кнопка «Пройти один модуль» у сайта).
  // Лист создаётся заново при каждом открытии (key у родителя), поэтому выбор по умолчанию считается здесь.
  const [sel, setSel] = useState(() => (lock && firstPart ? firstPart.id : "full"));
  const cur = all.find((o) => o.id === sel) ?? all[0];
  const partial = cur ? isPartial(cur.scope) : false;
  const blocked = Boolean(lock && cur && !partial);
  const choose = (o: PartOption) => setSel(o.id);
  if (!def) return <Sheet open={false} onClose={props.onClose}>{null}</Sheet>;
  const native = def.native;
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={`${def.family} ${def.title}`}
      footer={
        <Button
          title={blocked ? "Нужен Pro" : !native ? (props.writingNote ? "Открыть тренировку" : "Открыть") : partial ? "Начать часть" : "Начать мок"}
          disabled={!cur}
          onPress={() => (blocked ? props.onPro?.() : cur && props.onStart(cur.scope))}
          icon={<Glyph name={blocked ? "lock" : "play"} size={18} color={t.onCta} fill={blocked ? "none" : t.onCta} />}
        />
      }
    >
      <Txt color="muted">{native ? "Что пройти — целиком или по частям. Режим — лёгкий или хард — выберешь перед стартом; части проходятся в лёгком." : def.key === "listening" ? "Listening проходится в версии сайта внутри приложения: запись, вопросы и разбор с текстом записи. Лёгкий режим." : "Writing пока проходится в версии сайта внутри приложения — с таймером и подсчётом слов."}</Txt>
      {groups.map((g, gi) => (
        <View key={gi} style={{ gap: 10 }}>
          {g.label ? (
            <View style={{ gap: 2, marginTop: 4 }}>
              <Txt v="eyebrow">{g.label}</Txt>
              {g.note ? <Txt v="small" color="faint">{g.note}</Txt> : null}
            </View>
          ) : null}
          {g.kind === "cards" ? g.options.map((o) => (
            <OptionCard key={o.id} o={o} on={o.id === cur?.id} locked={Boolean(lock) && o.scope.kind === "full"} onPress={() => choose(o)} />
          )) : g.kind === "tiles" ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              {g.options.map((o) => <Tile key={o.id} o={o} on={o.id === cur?.id} onPress={() => choose(o)} />)}
            </View>
          ) : (
            <View style={styles.chips}>
              {g.options.map((o) => <ChipOption key={o.id} o={o} on={o.id === cur?.id} onPress={() => choose(o)} />)}
            </View>
          )}
        </View>
      ))}
      {partial && native ? (
        <Animated.View entering={FadeIn.duration(220)} style={[styles.note, { backgroundColor: t.infoBg }]}>
          <Glyph name="target" size={18} color={t.accent} />
          <Txt v="small" style={{ flex: 1, color: t.ink }}>Часть мока — тренировка: уровень 1–9 по части и разбор по темам. В месячный лимит не входит.</Txt>
        </Animated.View>
      ) : null}
      {blocked && lock ? (
        <Animated.View entering={FadeIn.duration(220)} style={[styles.note, { backgroundColor: t.warnBg }]}>
          <Glyph name="lock" size={18} color={t.warn} />
          <Txt v="small" style={{ flex: 1, color: t.ink }}>{lock}</Txt>
        </Animated.View>
      ) : null}
      {props.writingNote ? (
        <View style={[styles.note, { backgroundColor: t.warnBg }]}>
          <Glyph name="pen" size={18} color={t.warn} />
          <Txt v="small" style={{ flex: 1, color: t.ink }}>{props.writingNote}</Txt>
        </View>
      ) : null}
      {props.onCalculator ? (
        <Press onPress={props.onCalculator} scale={0.98} style={[styles.calc, { borderColor: t.line, backgroundColor: t.fill }]}>
          <Glyph name="calc" size={20} color={t.accent} />
          <View style={{ flex: 1 }}>
            <Txt v="title">Графический калькулятор</Txt>
            <Txt v="small" color="faint">Как Desmos на экзамене — потренируйся заранее</Txt>
          </View>
          <Glyph name="arrow" size={18} color={t.faint} />
        </Press>
      ) : null}
    </Sheet>
  );
}

function Radio({ on }: { on: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.radio, { borderColor: on ? t.blue : t.line2 }]}>
      {on ? <Animated.View entering={ZoomIn.springify().damping(14)} style={[styles.radioDot, { backgroundColor: t.blue }]} /> : null}
    </View>
  );
}

function OptionCard({ o, on, locked, onPress }: { o: PartOption; on: boolean; locked: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.opt, { borderColor: on ? t.blue : t.line, backgroundColor: on ? t.infoBg : t.surface }]}>
      <Radio on={on} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="title">{o.title}</Txt>
        {o.sub ? <Txt v="small" color="muted">{o.sub}</Txt> : null}
      </View>
      {locked ? <Fact text="лимит Free" tone="warn" /> : null}
    </Press>
  );
}

function Tile({ o, on, onPress }: { o: PartOption; on: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.96} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.tile, { borderColor: on ? t.blue : t.line, backgroundColor: on ? t.infoBg : t.surface }]}>
      <View style={{ flexDirection: "row", gap: 3, alignItems: "flex-end" }}>
        {[1, 2, 3].map((n) => (
          <View key={n} style={{ width: 6, height: 6 + n * 4, borderRadius: 2, backgroundColor: n <= (o.level ?? 1) ? (on ? t.blue : t.acc) : t.line2 }} />
        ))}
      </View>
      <Txt v="title">{o.title}</Txt>
      <Txt v="tiny" color="faint">{o.sub}</Txt>
    </Press>
  );
}

function ChipOption({ o, on, onPress }: { o: PartOption; on: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.chip, { borderColor: on ? t.blue : t.line2, backgroundColor: on ? t.blue : "transparent" }]}>
      <Txt v="small" style={{ color: on ? "#ffffff" : t.ink }}>{o.title}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  ticket: { flexDirection: "row", borderRadius: 26, borderWidth: 1, overflow: "hidden" },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  main: { flex: 1, padding: 16, paddingRight: 10, gap: 7 },
  top: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 2 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  last: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  perf: { width: 10, justifyContent: "space-evenly", alignItems: "center", paddingVertical: 10 },
  hole: { width: 4, height: 4, borderRadius: 2 },
  stub: { width: 84, alignItems: "center", justifyContent: "center", paddingVertical: 14, gap: 2 },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.22)" },
  min: { color: "#ffffff", fontFamily: FONT.heavy, fontSize: 30, lineHeight: 34, letterSpacing: -1 },
  bars: { flexDirection: "row", gap: 1.5, marginTop: 10, opacity: 0.9 },
  go: { marginTop: 12, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 40, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, justifyContent: "center" },
  opt: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderRadius: 18, padding: 14, minHeight: 62 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  tile: { flex: 1, borderWidth: 1.5, borderRadius: 18, padding: 12, gap: 6, minHeight: 92 },
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 12 },
  calc: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
});
