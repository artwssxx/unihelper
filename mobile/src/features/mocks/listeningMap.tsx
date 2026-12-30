import { ScrollView, View, useWindowDimensions } from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";
import type { ListeningMap, MapKind } from "@/lib/mocks/listeningMap";
import { tr, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";

// Карта IELTS Listening Part 2 — та же схема, что у сайта (components/mock/ListeningMap.tsx): сетка мест, главная
// дорожка от входа на север, подписанные ориентиры и места с буквами A–H. Данные строит код (lib/mocks/listeningMap).
// answers — только в разборе: буква → название места. На телефоне карта не сжимается до мелкого шрифта — её листают вбок.

const CW = 150, CH = 96, GAP = 14, AV = 40, PAD = 18, TOP = 50;

export function ListeningMapView({ map, answers }: { map: ListeningMap; answers?: Record<string, string> }) {
  const { t } = useTheme();
  const lang = useLang();
  const { width } = useWindowDimensions();
  const colX = (c: number) => PAD + c * (CW + GAP) + (c > 1 ? AV - GAP : 0);
  const rowY = (r: number) => TOP + r * (CH + GAP);
  const W = colX(map.cols - 1) + CW + PAD;
  const H = rowY(map.rows - 1) + CH + 46;
  const avStart = colX(1) + CW, avX = avStart + AV / 2;
  // Ширина: во весь экран, но не уже 520 — иначе подписи мельче 11 пт.
  const w = Math.max(520, width - 40);
  const h = (w / W) * H;
  const fill: Record<MapKind, string> = { building: t.infoBg, water: t.dark ? "rgba(91,124,255,0.28)" : "#d4e0fb", green: t.goodBg, parking: t.fill, plain: t.surface };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 4 }}>
      <View accessible accessibilityLabel={`${tr("Карта", lang)}: ${map.title}. ${tr("Север сверху, вход внизу посередине.", lang)}`}>
        <Svg width={w} height={h} viewBox={`0 0 ${W} ${H}`}>
          <Rect x={4} y={TOP - 14} width={W - 8} height={H - TOP + 4} rx={18} fill={t.surface2} stroke={t.line2} strokeWidth={1.5} />
          {/* Главная дорожка: от входа на север. */}
          <Rect x={avStart + 5} y={TOP - 14} width={AV - 10} height={H - TOP + 4} fill={t.surface} stroke={t.line2} strokeDasharray="6 5" />
          <SvgText x={avX + 4} y={TOP + 30} fontSize={11} fontFamily={FONT.bold} fill={t.muted} textAnchor="end" transform={`rotate(-90 ${avX + 4} ${TOP + 30})`}>Main path</SvgText>
          {map.cells.map((cell) => {
            const x = colX(cell.c), y = rowY(cell.r);
            const named = answers && cell.letter ? answers[cell.letter] : undefined;
            return (
              <G key={`${cell.r}-${cell.c}`}>
                <Rect x={x} y={y} width={CW} height={CH} rx={12} fill={fill[cell.kind]} stroke={cell.letter ? t.line2 : t.accent} strokeWidth={1.5} strokeDasharray={cell.letter ? "5 4" : undefined} />
                {cell.label ? <SvgText x={x + CW / 2} y={y + CH / 2 + 5} textAnchor="middle" fontSize={15} fontFamily={FONT.bold} fill={t.ink}>{cell.label}</SvgText> : null}
                {cell.letter ? (
                  <>
                    <Circle cx={x + CW / 2} cy={y + (named ? CH / 2 - 12 : CH / 2)} r={17} fill={t.dark ? t.blue : "#14214d"} />
                    <SvgText x={x + CW / 2} y={y + (named ? CH / 2 - 6 : CH / 2 + 6)} textAnchor="middle" fontSize={17} fontFamily={FONT.heavy} fill="#ffffff">{cell.letter}</SvgText>
                    {named ? <SvgText x={x + CW / 2} y={y + CH - 14} textAnchor="middle" fontSize={13} fontFamily={FONT.bold} fill={t.good}>{named}</SvgText> : null}
                  </>
                ) : null}
              </G>
            );
          })}
          {/* Север и вход. */}
          <G transform={`translate(${W - 40} 6)`}>
            <Path d="M0 22 L7 2 L14 22 L7 16 Z" fill={t.ink} />
            <SvgText x={-6} y={18} textAnchor="end" fontSize={13} fontFamily={FONT.heavy} fill={t.ink}>N</SvgText>
          </G>
          <SvgText x={PAD} y={24} fontSize={16} fontFamily={FONT.heavy} fill={t.ink}>{map.title}</SvgText>
          <Rect x={avX - 53} y={H - 30} width={106} height={24} rx={8} fill={t.warnBg} stroke={t.acc} />
          <SvgText x={avX} y={H - 13} textAnchor="middle" fontSize={12} fontFamily={FONT.heavy} fill={t.acc}>{map.entrance}</SvgText>
        </Svg>
      </View>
    </ScrollView>
  );
}
