import * as Haptics from "expo-haptics";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { countryName } from "@/lib/countries";
import { CHECK_DEADLINES, freshDeadline } from "@/lib/deadlines";
import { hasEnglishTrack, programLangs, programLangsLabel } from "@/lib/languages";
import type { Row } from "@/lib/uniList";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { CostSummary } from "./Cost";
import { FitPills } from "./FitPills";
import { Mono, Tag } from "./kit";

export const grantText = (p: Row["program"]) => (p.isFullGrant || p.funding.type === "full" ? "Полный грант" : p.funding.type === "partial" ? "Частичное финансирование" : "Без гранта");

/** Плашки происхождения: в списке, свой вуз, общая база (собрано ИИ), партнёр (на метки не влияет), проверено экспертом. */
export function OriginTags({ program: p, inList }: { program: Row["program"]; inList: boolean }) {
  const tags = [
    inList && <Tag key="l" text="в моём списке" tone="accent" />,
    p.isCustom && <Tag key="c" text={p.aiDraft ? "свой · черновик ИИ" : "свой вуз"} />,
    p.pooled && <Tag key="p" text="общая база · собрано ИИ" />,
    p.isPartner && <Tag key="r" text="партнёр" outline />,
    p.verifiedAt && <Tag key="v" text="проверено" tone="good" />,
  ].filter(Boolean);
  return tags.length ? <View style={styles.tags}>{tags}</View> : null;
}

/**
 * Карточка программы в списке: вуз, плашки, две отдельные метки, стоимость по частям, грант, язык обучения и сроки.
 * Звёздочка — «Мой список» (с учётом дублей и копии вуза общей базы), нажатие на карточку — подробности.
 */
export function ProgramCard({ row, inList, onToggle, onOpen }: { row: Row; inList: boolean; onToggle: () => void; onOpen: () => void }) {
  const { t } = useTheme();
  const { program: p, fit } = row;
  const s = useSharedValue(1);
  const star = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  // Сроки — только действующие и с датой; прошедшие наборы не показываем как текущие.
  const fresh = freshDeadline(p.deadlineNote);
  const deadline = fresh && /\d/.test(fresh) ? fresh : null;
  // Язык обучения — в карточке, если можно учиться не только на английском (иначе он подразумевается).
  const langLine = hasEnglishTrack(p) && programLangs(p).length === 1 ? null : programLangsLabel(p);
  const press = () => {
    s.set(withSequence(withTiming(1.35, { duration: 110 }), withSpring(1, { damping: 8, stiffness: 260 })));
    Haptics.impactAsync(inList ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onToggle();
  };
  return (
    <Press onPress={onOpen} scale={0.985}>
      <View style={[styles.card, { backgroundColor: t.surface, borderColor: inList ? t.acc : t.line }, !t.dark && styles.dayShadow]}>
        <View style={styles.head}>
          <Mono name={p.university} country={p.country} />
          <View style={{ flex: 1, gap: 3 }}>
            <Txt v="title" numberOfLines={2} noTranslate>{p.university}</Txt>
            <Txt v="small" color="muted" numberOfLines={2}>
              <Txt v="small" color="muted" noTranslate>{p.name}</Txt> · {countryName(p.country) || p.country}{p.city ? <Txt v="small" color="muted" noTranslate>{`, ${p.city}`}</Txt> : null}
            </Txt>
          </View>
          <Press onPress={press} haptic={false} hitSlop={8} style={styles.star} accessibilityLabel={inList ? "Убрать из моего списка" : "Добавить в мой список"}>
            <Animated.View style={star}>
              <Svg width={24} height={24} viewBox="0 0 24 24">
                <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill={inList ? t.acc : "none"} stroke={inList ? t.acc : t.faint} strokeWidth={1.8} strokeLinejoin="round" />
              </Svg>
            </Animated.View>
          </Press>
        </View>
        <OriginTags program={p} inList={inList} />
        <FitPills fit={fit}>{fit.admission.confidence === "low" ? <Tag text="мало данных" /> : null}</FitPills>
        <View style={[styles.facts, { borderTopColor: t.line }]}>
          <CostSummary program={p} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 6 }}>
            <Txt v="tiny" color="faint">Грант</Txt>
            <Txt v="small">{grantText(p)}</Txt>
          </View>
          {langLine ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 6 }}>
              <Txt v="tiny" color="faint">Язык обучения</Txt>
              <Txt v="small" style={{ flexShrink: 1 }}>{langLine}</Txt>
            </View>
          ) : null}
          {deadline || p.isCustom || p.pooled ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 6 }}>
              <Txt v="tiny" color="faint">Сроки</Txt>
              {deadline ? <Txt v="small" noTranslate={Boolean(p.isCustom || p.pooled)} numberOfLines={2} style={{ flexShrink: 1 }}>{deadline}</Txt> : <Txt v="small" color="muted">{CHECK_DEADLINES}</Txt>}
            </View>
          ) : null}
        </View>
        {row.outside ? (
          <View style={[styles.outside, { backgroundColor: t.fill }]}>
            <Txt v="tiny" color="muted">Не по твоим странам или направлениям из профиля — в подборе не показывается, но оценка посчитана.</Txt>
          </View>
        ) : null}
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 10 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  star: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: -8, marginRight: -8 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  facts: { gap: 4, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  outside: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
});
