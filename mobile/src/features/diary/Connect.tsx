import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";
import { Glyph, type DiaryGlyph } from "./glyphs";

// Дневник ещё не подключён: объясняем, что он даёт, и ведём на сайт — вход в eMaktab/EMIS только там
// (пароль используется один раз и нигде не хранится, приложение его не видит).

const FEATURES: { icon: DiaryGlyph; t: string; d: string }[] = [
  { icon: "chart", t: "GPA и его оценка", d: "средний балл и что он значит для твоих вузов" },
  { icon: "target", t: "Оценки с разбивкой", d: "текущие, контрольные и итоговые по каждому предмету" },
  { icon: "calendar", t: "Расписание", d: "на сегодня и на любой день — листай" },
  { icon: "pen", t: "Домашние задания", d: "что задали и к какому дню" },
  { icon: "door", t: "Пропуски", d: "сколько и по каким предметам" },
];

/** Рисунок: страница дневника с оценками и часы — без текста, только формы. */
function DiaryArt() {
  const { t } = useTheme();
  const rows = [56, 78, 100, 122];
  const marks = [{ v: "5", c: t.cardBlue[0] }, { v: "4", c: t.acc }, { v: "5", c: t.cardBlue[0] }, { v: "5", c: t.gold }];
  return (
    <Svg width={250} height={160} viewBox="0 0 250 160">
      <G transform="rotate(-7 125 80)">
        <Rect x={44} y={18} width={150} height={128} rx={16} fill="rgba(255,255,255,0.10)" />
      </G>
      <Rect x={58} y={12} width={150} height={134} rx={16} fill="#ffffff" />
      <Path d="M58 28a16 16 0 0 1 16-16h118a16 16 0 0 1 16 16v10H58z" fill={t.acc} />
      <Circle cx={80} cy={25} r={3.5} fill="rgba(255,255,255,0.8)" />
      <Circle cx={92} cy={25} r={3.5} fill="rgba(255,255,255,0.55)" />
      <Line x1={164} y1={44} x2={164} y2={138} stroke="#f2c3ad" strokeWidth={1.5} />
      {rows.map((y, i) => (
        <G key={y}>
          <Line x1={70} y1={y + 11} x2={196} y2={y + 11} stroke="#e3e8f4" strokeWidth={1} />
          <Rect x={72} y={y - 4} width={i % 2 ? 58 : 74} height={8} rx={4} fill="#c8d0e4" />
          <Circle cx={184} cy={y} r={9.5} fill={marks[i].c} />
          <SvgText x={184} y={y + 4.5} fontSize={13} fontWeight="bold" fill="#ffffff" textAnchor="middle">{marks[i].v}</SvgText>
        </G>
      ))}
      <Circle cx={60} cy={126} r={22} fill={t.cardBlue[1]} stroke="rgba(255,255,255,0.9)" strokeWidth={3} />
      <Path d="M60 114v12l8 5" stroke="#ffffff" strokeWidth={3} strokeLinecap="round" fill="none" />
      <Path d="M222 20c.5 4 2 5.5 6 6-4 .5-5.5 2-6 6-.5-4-2-5.5-6-6 4-.5 5.5-2 6-6z" fill={t.gold} />
      <Path d="M30 52c.4 2.6 1.3 3.5 4 4-2.7.4-3.6 1.3-4 4-.4-2.7-1.3-3.6-4-4 2.7-.5 3.6-1.4 4-4z" fill="rgba(255,255,255,0.7)" />
    </Svg>
  );
}

export function Connect({ onConnect }: { onConnect: () => void }) {
  const { t } = useTheme();
  return (
    <>
      <Animated.View entering={FadeInDown.delay(60).duration(520)}>
        <Card enamel="navy" style={{ gap: 14, alignItems: "stretch" }}>
          <View style={{ alignItems: "center", marginTop: -4 }}><DiaryArt /></View>
          <Txt v="h2" color="white">Подключи электронный дневник</Txt>
          <Txt style={{ color: "rgba(255,255,255,0.82)" }}>Дневник работает через eMaktab (школы) или EMIS (лицеи). Покажем GPA, оценки, расписание и домашку — и как это влияет на поступление.</Txt>
          <View style={styles.safe}>
            <Glyph name="lock" size={16} color="#a9bcff" />
            <Txt v="small" style={{ color: "rgba(255,255,255,0.78)", flex: 1 }}>Пароль используется один раз для входа и нигде не сохраняется.</Txt>
          </View>
          <Button title="Подключить eMaktab или EMIS" onPress={onConnect} icon={<Glyph name="school" size={20} color={t.onCta} />} />
        </Card>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(160).duration(520)}>
        <Card style={{ gap: 4 }}>
          <Txt v="eyebrow" style={{ marginBottom: 6 }}>Что будет в дневнике</Txt>
          {FEATURES.map((f, i) => (
            <View key={f.t} style={[styles.item, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
              <View style={[styles.icon, { backgroundColor: i % 2 ? t.warnBg : t.infoBg }]}><Glyph name={f.icon} size={19} color={i % 2 ? t.acc : t.accent} /></View>
              <View style={{ flex: 1 }}>
                <Txt v="title">{f.t}</Txt>
                <Txt v="small" color="muted">{f.d}</Txt>
              </View>
            </View>
          ))}
        </Card>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 14, padding: 12, backgroundColor: "rgba(255,255,255,0.07)" },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
});
