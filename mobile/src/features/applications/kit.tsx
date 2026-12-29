import { LinearGradient } from "expo-linear-gradient";
import * as Linking from "expo-linking";
import { forwardRef, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, TextInput, View, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle } from "react-native";
import Animated, { FadeIn, ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { STATUS_LABEL, type AppStatus, type Attachment, type FormField } from "@/lib/eventForms";
import { tr, trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { SITE } from "~/lib/config";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, type Theme } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { AIcon, type AIconName } from "./icons";

// Детали формы заявки: крупные поля и варианты под палец, пружинки, вибрация, ошибки — у самого вопроса.

/** Текст организатора или ученика (вопросы, пояснения, ответы, названия): как написано, без перевода словарём. */
export function OrgText(props: ComponentProps<typeof Txt>) {
  return <Txt selectable noTranslate {...props} />;
}

/** Подпись вопроса: текст организатора и звёздочка обязательного. */
export function FieldLabel({ f }: { f: Pick<FormField, "label" | "required"> }) {
  const { t } = useTheme();
  return (
    <OrgText v="title" style={{ fontSize: 16.5, lineHeight: 22 }}>
      {f.label}
      {f.required ? <Txt v="title" style={{ color: t.bad }}>{" *"}</Txt> : null}
    </OrgText>
  );
}

export function ErrorLine({ text }: { text?: string | null }) {
  const { t } = useTheme();
  if (!text) return null;
  return (
    <Animated.View entering={FadeIn.duration(160)} style={styles.err} accessibilityLiveRegion="polite">
      <AIcon name="alert" size={15} color={t.bad} />
      <Txt v="small" style={{ color: t.bad, flex: 1 }}>{text}</Txt>
    </Animated.View>
  );
}

/** Ссылка на документ организатора: относительная — от сайта. */
export function docUrl(a: Attachment): string {
  const u = a.url.trim();
  if (/^https?:\/\//i.test(u)) return u;
  return `${SITE}${u.startsWith("/") ? "" : "/"}${u}`;
}

/** Документ организатора (оферта, регламент): открывается в системном просмотрщике или браузере. */
export function DocButton({ a }: { a: Attachment }) {
  const { t } = useTheme();
  const pdf = /\.pdf($|\?)/i.test(a.url);
  return (
    <Press
      onPress={() => Linking.openURL(docUrl(a)).catch(() => {})}
      haptic="select"
      scale={0.97}
      accessibilityRole="link"
      accessibilityLabel={trf("Открыть документ: #", a.name || tr("документ организатора"))}
      style={[styles.doc, { borderColor: t.line2, backgroundColor: t.surface }]}
    >
      <View style={[styles.docIcon, { backgroundColor: t.infoBg }]}><AIcon name={pdf ? "pdf" : "doc"} size={17} color={t.accent} /></View>
      <OrgText v="small" numberOfLines={2} style={{ flexShrink: 1 }} selectable={false}>{a.name || "Документ организатора"}</OrgText>
      <AIcon name="external" size={15} color={t.faint} />
    </Press>
  );
}

type BoxProps = TextInputProps & { invalid?: boolean; prefix?: string; multiline?: boolean };

/** Поле ввода: рамка загорается при вводе, красная — при ошибке. */
export const Box = forwardRef<TextInputInstance, BoxProps>(function Box({ invalid, prefix, multiline, style, onFocus, onBlur, ...rest }, ref) {
  const { t } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.box, multiline && styles.boxMulti, { backgroundColor: t.surface, borderColor: invalid ? t.bad : focus ? t.accent : t.line2 }]}>
      {prefix ? <Txt v="title" style={{ color: t.accent, fontSize: 17 }}>{prefix}</Txt> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={t.faint}
        selectionColor={t.accent}
        cursorColor={t.accent}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        {...rest}
        onFocus={(e) => { setFocus(true); onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); onBlur?.(e); }}
        style={[styles.input, multiline && styles.inputMulti, { color: t.ink }, style]}
      />
    </View>
  );
});

/** Пружинка при выборе (не при первом показе). */
function usePop(on: boolean) {
  const s = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (on) s.set(withSequence(withTiming(1.025, { duration: 100 }), withSpring(1, { damping: 10, stiffness: 240 })));
  }, [on, s]);
  return useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
}

/** Отметка: круг (один вариант) или квадрат (несколько). */
export function Mark({ on, multi, size = 24 }: { on: boolean; multi?: boolean; size?: number }) {
  const { t } = useTheme();
  const r = multi ? 8 : size / 2;
  return (
    <View style={[{ width: size, height: size, borderRadius: r, borderWidth: 2, borderColor: on ? "transparent" : t.line2 }]}>
      {on && (
        <Animated.View entering={ZoomIn.springify().damping(14)} style={StyleSheet.absoluteFill}>
          <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, { borderRadius: r, alignItems: "center", justifyContent: "center", margin: -2 }]}>
            <AIcon name="check" size={size * 0.62} color={t.onCta} width={2.8} />
          </LinearGradient>
        </Animated.View>
      )}
    </View>
  );
}

/** Вариант ответа строкой во всю ширину. */
export function ChoiceRow({ on, onPress, title, multi, disabled, badge, dim }: {
  on: boolean; onPress: () => void; title: string; multi?: boolean; disabled?: boolean; badge?: ReactNode; dim?: boolean;
}) {
  const { t } = useTheme();
  const pop = usePop(on);
  return (
    <Animated.View style={pop}>
      <Press
        onPress={onPress}
        disabled={disabled}
        haptic="select"
        scale={0.98}
        accessibilityRole={multi ? "checkbox" : "radio"}
        accessibilityState={{ checked: on, disabled }}
        accessibilityLabel={title}
        style={[styles.row, { backgroundColor: on ? t.infoBg : t.surface, borderColor: on ? t.accent : t.line }, (disabled || dim) && { opacity: 0.45 }]}
      >
        {badge}
        <OrgText v="title" style={{ flex: 1, fontSize: 15 }} selectable={false}>{title}</OrgText>
        <Mark on={on} multi={multi} />
      </Press>
    </Animated.View>
  );
}

/** Вариант-чип (несколько вариантов, короткие ответы сетки). */
export function ToggleChip({ on, label, onPress, disabled, dim, corner }: { on: boolean; label: string; onPress: () => void; disabled?: boolean; dim?: boolean; corner?: string }) {
  const { t } = useTheme();
  const pop = usePop(on);
  return (
    <Animated.View style={pop}>
      <Press
        onPress={onPress}
        disabled={disabled}
        haptic="select"
        scale={0.94}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on, disabled }}
        accessibilityLabel={corner ? trf("#, сейчас в строке #", label, corner) : label}
        style={[styles.chip, { backgroundColor: on ? t.infoBg : t.surface, borderColor: on ? t.accent : t.line2 }, (disabled || dim) && { opacity: 0.5 }]}
      >
        {on && <Animated.View entering={ZoomIn.duration(160)}><AIcon name="check" size={15} color={t.accent} width={2.6} /></Animated.View>}
        <OrgText v="small" selectable={false} style={{ color: on ? t.accent : t.ink, fontSize: 14 }}>{label}</OrgText>
        {corner ? (
          <View style={[styles.corner, { backgroundColor: t.fill, borderColor: t.line2 }]}><Txt v="tiny" color="muted">{corner}</Txt></View>
        ) : null}
      </Press>
    </Animated.View>
  );
}

// ── Статусы заявки ─────────────────────────────────────────────────────────

export function statusTone(t: Theme, s: AppStatus): { fg: string; bg: string; icon: AIconName } {
  switch (s) {
    case "accepted": return { fg: t.good, bg: t.goodBg, icon: "checkCircle" };
    case "rejected": return { fg: t.bad, bg: t.badBg, icon: "close" };
    case "needs_info": return { fg: t.warn, bg: t.warnBg, icon: "pen" };
    case "waitlist": return { fg: t.warn, bg: t.warnBg, icon: "clock" };
    case "in_review": return { fg: t.accent, bg: t.infoBg, icon: "search" };
    case "cancelled": return { fg: t.faint, bg: t.fill, icon: "undo" };
    default: return { fg: t.muted, bg: t.fill, icon: "send" };
  }
}

/** Что значит статус — те же подсказки, что в уведомлениях сайта. */
export const STATUS_HINT: Record<AppStatus, string> = {
  submitted: "Заявка у организатора — он рассмотрит её и ответит здесь.",
  in_review: "Организатор рассматривает заявку.",
  needs_info: "Организатор просит уточнить заявку: открой её, исправь и отправь снова.",
  accepted: "Заявка принята — билет с QR-кодом уже в приложении.",
  waitlist: "Ты в листе ожидания. Если освободится место, статус изменится.",
  rejected: "Организатор отклонил заявку.",
  cancelled: "Заявка отозвана.",
};

export function StatusPill({ status, big }: { status: AppStatus; big?: boolean }) {
  const { t } = useTheme();
  const c = statusTone(t, status);
  return (
    <View style={[styles.pill, big && styles.pillBig, { backgroundColor: c.bg }]}>
      <AIcon name={c.icon} size={big ? 15 : 13} color={c.fg} width={2.4} />
      <Txt v={big ? "small" : "tiny"} style={{ color: c.fg }}>{STATUS_LABEL[status]}</Txt>
    </View>
  );
}

/** Плашка-уведомление внутри формы. */
export function Banner({ tone, icon, title, children, style }: { tone: "info" | "warn" | "good" | "bad"; icon: AIconName; title?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  const fg = tone === "good" ? t.good : tone === "warn" ? t.warn : tone === "bad" ? t.bad : t.accent;
  const bg = tone === "good" ? t.goodBg : tone === "warn" ? t.warnBg : tone === "bad" ? t.badBg : t.infoBg;
  return (
    <View style={[styles.banner, { backgroundColor: bg }, style]}>
      <AIcon name={icon} size={19} color={fg} />
      <View style={{ flex: 1, gap: 4 }}>
        {title ? <Txt v="title" style={{ color: fg, fontSize: 15 }}>{title}</Txt> : null}
        {children}
      </View>
    </View>
  );
}

const TZ = "Asia/Tashkent";
export const fmtDay = (iso: string) => fmtDate(iso, { day: "numeric", month: "long", timeZone: TZ });
export const fmtWhen = (iso: string) => fmtDate(iso, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });

const styles = StyleSheet.create({
  err: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  doc: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start", maxWidth: "100%", minHeight: 44, paddingLeft: 6, paddingRight: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1 },
  docIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  box: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 54, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14 },
  boxMulti: { alignItems: "flex-start", paddingTop: 4 },
  input: { flex: 1, minHeight: 50, fontFamily: FONT.regular, fontSize: 16, paddingVertical: 10 },
  inputMulti: { minHeight: 140, maxHeight: 320, paddingTop: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 42, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 14 },
  corner: { minWidth: 20, height: 20, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillBig: { paddingHorizontal: 12, paddingVertical: 6 },
  banner: { flexDirection: "row", gap: 12, borderRadius: 18, padding: 14, alignItems: "flex-start" },
});
