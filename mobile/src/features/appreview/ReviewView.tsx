import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SECTION_RU, SECTIONS, type AppReview, type ReviewPoint, type Section } from "@/lib/appReview";
import { trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { Glyph } from "~/features/activities/glyphs";
import { go, Note } from "~/features/activities/kit";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { refLabel, refRoute, SECTION_GLYPH, SECTION_ROUTE, type ReviewData } from "./model";

// Результат разбора: сводка, что сделать, сильные стороны и риски со ссылками на данные, взгляд одного читателя.
// Текст пишет ИИ на языке приложения — показываем как есть (noTranslate). Без шансов и обещаний (правила промпта на сервере).

/** Раздел-ссылка: «Эссе» → экран эссе. */
function SectionLink({ s }: { s: Section }) {
  const { t } = useTheme();
  return (
    <Press onPress={() => go(SECTION_ROUTE[s])} haptic="select" scale={0.95} hitSlop={6} accessibilityRole="link" style={styles.secLink}>
      <Glyph name={SECTION_GLYPH[s]} size={13} color={t.accent} width={2.2} />
      <Txt v="tiny" color="accent">{SECTION_RU[s].name}</Txt>
    </Press>
  );
}

/** Ссылка-доказательство: название записи, эссе или вуза — открывает свой экран. */
function Evidence({ refId, data }: { refId: string; data: ReviewData }) {
  const { t } = useTheme();
  const l = refLabel(refId, data.names);
  return (
    <Press onPress={() => go(refRoute(refId, data.routes))} haptic="select" scale={0.95} accessibilityRole="link" style={[styles.ev, { backgroundColor: t.fill, borderColor: t.line2 }]}>
      <Glyph name="link" size={13} color={t.muted} width={2.2} />
      <Txt v="tiny" noTranslate={l.user} numberOfLines={1} style={{ color: t.ink, maxWidth: 220 }}>{l.text}</Txt>
    </Press>
  );
}

export function Headline({ review }: { review: AppReview }) {
  const date = fmtDate(review.at, { day: "numeric", month: "long" });
  const local = new Date(Date.parse(review.at) + 5 * 3_600_000); // время по Ташкенту, как всё в UniHelper
  const time = Number.isNaN(local.getTime()) ? "" : `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
  return (
    <Card enamel="blue" style={{ gap: 0 }}>
      <View style={{ gap: 12 }}>
        <View style={styles.row}>
          <Glyph name="eye" size={18} color="#fff" />
          <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.85)", flex: 1 }}>{review.source === "ai" ? "Сводка читателя" : "Сводка по оценкам"}</Txt>
        </View>
        {!!review.headline && <Txt v="h3" color="white" noTranslate selectable style={{ fontSize: 20, lineHeight: 27 }}>{review.headline}</Txt>}
        {!!review.spike && (
          <View style={styles.spike}>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.8)" }}>Главная линия заявки</Txt>
            <Txt v="small" color="white" noTranslate selectable style={{ lineHeight: 20 }}>{review.spike}</Txt>
          </View>
        )}
        <Txt v="tiny" noTranslate style={{ color: "rgba(255,255,255,0.7)" }}>{time ? trf("Разбор от #, #. Данные с тех пор могли измениться.", date, time) : trf("Разбор от #. Данные с тех пор могли измениться.", date)}</Txt>
      </View>
    </Card>
  );
}

export function Actions({ review }: { review: AppReview }) {
  const { t } = useTheme();
  if (!review.actions.length) return null;
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.row}>
        <View style={[styles.ico, { backgroundColor: t.warnBg }]}><Glyph name="flag" size={18} color={t.warn} /></View>
        <Txt v="h3" style={{ flex: 1 }}>Что сделать</Txt>
      </View>
      <View style={{ gap: 14 }}>
        {review.actions.map((a, i) => (
          <Animated.View key={i} entering={FadeInDown.delay(60 * i).duration(360)} style={styles.action}>
            {a.priority === 1 ? (
              <LinearGradient colors={t.cta} style={styles.num}><Txt v="small" color="onCta" style={{ fontFamily: FONT.heavy }}>{String(i + 1)}</Txt></LinearGradient>
            ) : (
              <View style={[styles.num, { backgroundColor: t.fill }]}><Txt v="small" style={{ fontFamily: FONT.heavy }}>{String(i + 1)}</Txt></View>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <Txt v="title" noTranslate>{a.title}</Txt>
              <View style={styles.meta}>
                <SectionLink s={a.section} />
                {a.priority === 1 && <View style={[styles.urgent, { backgroundColor: t.warnBg }]}><Txt v="tiny" style={{ color: t.warn }}>срочно</Txt></View>}
              </View>
              {!!a.why && <Txt v="small" color="muted" noTranslate style={{ lineHeight: 19 }}>{a.why}</Txt>}
            </View>
          </Animated.View>
        ))}
      </View>
    </Card>
  );
}

export function Points({ kind, points, data }: { kind: "strengths" | "risks"; points: ReviewPoint[]; data: ReviewData }) {
  const { t } = useTheme();
  const good = kind === "strengths";
  const c = good ? { fg: t.good, bg: t.goodBg } : { fg: t.bad, bg: t.badBg };
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.row}>
        <View style={[styles.ico, { backgroundColor: c.bg }]}><Glyph name={good ? "check" : "alert"} size={18} color={c.fg} width={2.3} /></View>
        <Txt v="h3" style={{ flex: 1, color: c.fg }}>{good ? "Сильные стороны" : "Риски"}</Txt>
        {points.length > 0 && <Txt v="small" color="faint">{String(points.length)}</Txt>}
      </View>
      {!points.length ? (
        <Txt v="small" color="muted">{good ? "Пока не названы — добавь больше данных и обнови разбор." : "Явных рисков читатель не отметил."}</Txt>
      ) : (
        <View style={{ gap: 14 }}>
          {points.map((p, i) => (
            <View key={i} style={[styles.point, { borderLeftColor: c.fg }]}>
              <SectionLink s={p.section} />
              <Txt v="body" noTranslate selectable style={{ fontSize: 14.5, lineHeight: 21 }}>{p.text}</Txt>
              {p.evidence.length > 0 && (
                <View style={styles.evRow}>
                  {p.evidence.map((r) => <Evidence key={r} refId={r} data={data} />)}
                </View>
              )}
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

export function Views({ review }: { review: AppReview }) {
  const { t } = useTheme();
  const list = SECTIONS.filter((s) => review.views[s]);
  if (!list.length) return null;
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.row}>
        <View style={[styles.ico, { backgroundColor: t.infoBg }]}><Glyph name="eye" size={18} color={t.accent} /></View>
        <Txt v="h3" style={{ flex: 1 }}>Как может прочитать один читатель</Txt>
      </View>
      {list.map((s) => (
        <View key={s} style={{ gap: 4 }}>
          <SectionLink s={s} />
          <Txt v="small" noTranslate selectable style={{ lineHeight: 20, color: t.ink }}>{review.views[s]}</Txt>
        </View>
      ))}
      <Txt v="tiny" color="faint">Читатели в разных вузах смотрят по-разному. Это взгляд одного возможного читателя, а не решение комиссии и не шанс поступления.</Txt>
    </Card>
  );
}

export function RulesNote({ review }: { review: AppReview }) {
  if (review.source === "ai") return null;
  return <Note kind="plain">ИИ был недоступен — показана сводка по оценкам разделов. Попробуй обновить разбор позже.</Note>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  ico: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  spike: { gap: 4, borderRadius: 16, padding: 12, backgroundColor: "rgba(255,255,255,0.12)" },
  action: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 1 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  urgent: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  secLink: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", minHeight: 24 },
  point: { gap: 6, borderLeftWidth: 3, paddingLeft: 12 },
  evRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  ev: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, minHeight: 32 },
});
