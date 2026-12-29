import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { FadeIn, FadeInDown, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { toneFor, type Tone } from "@/lib/format";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, type Theme } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "./glyphs";
import type { SyncStatus } from "./store";
import { tr } from "~/i18n";

// Общие детали экранов «Эссе»: шапка, текст ученика без перевода, шкалы, цитаты, пометки, вкладки, лист снизу.

export const go = (path: string) => router.push(path as Href);
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/" as Href));

/** Цвета тона оценки (общий порог toneFor, как на сайте): зелёный, синий, оранжевый. */
export function toneColors(t: Theme, tone: Tone): { fg: string; bg: string; bar: string } {
  if (tone === "green") return { fg: t.good, bg: t.goodBg, bar: t.good };
  if (tone === "orange") return { fg: t.warn, bg: t.warnBg, bar: t.acc };
  return { fg: t.accent, bg: t.infoBg, bar: t.blue };
}
export const tone100 = (v: number | null | undefined): Tone => toneFor(v == null ? null : v / 100);

/** Текст ученика, цитаты и ответы разбора: не интерфейс — переводчик приложения его не трогает. */
const U: Record<"read" | "body" | "small" | "tiny" | "title", TextStyle> = {
  read: { fontFamily: FONT.regular, fontSize: 16, lineHeight: 26 },
  body: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: FONT.semi, fontSize: 13, lineHeight: 19 },
  tiny: { fontFamily: FONT.semi, fontSize: 11.5, lineHeight: 15 },
  title: { fontFamily: FONT.bold, fontSize: 16, lineHeight: 21 },
};
export function UText({ v = "body", color, style, children, lines, italic }: { v?: keyof typeof U; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; lines?: number; italic?: boolean }) {
  const { t } = useTheme();
  return (
    <Text numberOfLines={lines} selectable={!lines} style={[U[v], { color: color ?? t.ink }, italic && { fontStyle: "italic" }, style]}>
      {children}
    </Text>
  );
}

/** Круглая кнопка шапки. */
export function RoundBtn({ glyph, label, onPress, tint }: { glyph: GlyphName; label: string; onPress: () => void; tint?: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="button" accessibilityLabel={label} style={[styles.round, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line }]}>
      <Glyph name={glyph} size={20} color={tint ?? t.ink} />
    </Press>
  );
}

/** Плашка: тон, текст, иконка. */
export function Tag({ text, fg, bg, glyph }: { text: string; fg: string; bg: string; glyph?: GlyphName }) {
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      {glyph && <Glyph name={glyph} size={12} color={fg} width={2.4} />}
      <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
    </View>
  );
}

/** Пять делений: сколько из 5 (тон по общему порогу). */
export function Bar5({ score, label }: { score: number; label: string }) {
  const { t } = useTheme();
  const c = toneColors(t, toneFor(score / 5));
  return (
    <View style={styles.bar5} accessible accessibilityLabel={tr(`${label}: ${score} из 5`)}>
      {[1, 2, 3, 4, 5].map((i) => <View key={i} style={[styles.seg, { backgroundColor: i <= score ? c.bar : t.line2 }]} />)}
    </View>
  );
}

/** Полоска заполнения (слова к лимиту и т. п.). */
export function Meter({ share, color, height = 6 }: { share: number; color: string; height?: number }) {
  const { t } = useTheme();
  const w = Math.max(0, Math.min(1, share));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: t.line, overflow: "hidden" }}>
      <View style={{ width: `${w * 100}%`, height, borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

/** Цитата из эссе ученика. */
export function QuoteBox({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  return (
    <View style={[styles.quote, { backgroundColor: t.fill, borderLeftColor: t.accent }, style]}>
      <UText v="small" italic color={t.ink}>{`«${text}»`}</UText>
    </View>
  );
}

/** Пометка-строка: предупреждение, инфо, хорошо. */
export function Note({ kind = "info", glyph, children, action }: { kind?: "info" | "warn" | "bad" | "good" | "plain"; glyph?: GlyphName; children: ReactNode; action?: ReactNode }) {
  const { t } = useTheme();
  const c = kind === "warn" ? { fg: t.warn, bg: t.warnBg } : kind === "bad" ? { fg: t.bad, bg: t.badBg } : kind === "good" ? { fg: t.good, bg: t.goodBg } : kind === "plain" ? { fg: t.muted, bg: t.fill } : { fg: t.accent, bg: t.infoBg };
  return (
    <View style={[styles.note, { backgroundColor: c.bg }]} accessibilityRole="text">
      <View style={styles.noteRow}>
        <Glyph name={glyph ?? (kind === "good" ? "check" : kind === "info" || kind === "plain" ? "bulb" : "alert")} size={16} color={c.fg} width={2.2} />
        <View style={{ flex: 1 }}>{typeof children === "string" ? <Txt v="small" style={{ color: kind === "plain" ? t.muted : t.ink }}>{children}</Txt> : children}</View>
      </View>
      {action}
    </View>
  );
}

/** «Текст изменился после проверки» — разбор устарел. */
export function StaleNote({ stale, what, onRerun, busy }: { stale: boolean; what: string; onRerun?: () => void; busy?: boolean }) {
  const { t } = useTheme();
  if (!stale) return null;
  return (
    <Note kind="warn" glyph="history" action={onRerun ? (
      <Press onPress={onRerun} disabled={busy} haptic="select" style={[styles.inlineBtn, { borderColor: t.warn }]}>
        <Txt v="small" style={{ color: t.warn }}>Запустить заново</Txt>
      </Press>
    ) : undefined}>
      {`Текст изменился после ${what} — запусти заново, чтобы разбор совпадал с текстом.`}
    </Note>
  );
}

/** Разбор по правилам, а не ИИ — подписан так же, как на сайте. */
export function SourceNote({ source, limited }: { source: "ai" | "rules"; limited?: boolean }) {
  if (source === "ai" || limited) return null;
  return <Note kind="plain">ИИ сейчас недоступен — показана проверка по правилам, оценки примерные.</Note>;
}

/** Ссылка-действие в строке (к абзацу и т. п.): текст акцентом, область нажатия не меньше 36 px. */
export function LinkBtn({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="button" hitSlop={6} style={styles.link}>
      <Txt v="small" color="accent">{title}</Txt>
    </Press>
  );
}

/** Заголовок блока внутри панели. */
export function Label({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={styles.label}>
      <Txt v="eyebrow" style={{ flex: 1 }}>{children}</Txt>
      {right}
    </View>
  );
}

/** Вкладки-таблетки в ряд с прокруткой. */
export function Pills<T extends string>({ items, value, onChange, pad = 18 }: { items: { key: T; label: string; badge?: string }[]; value: T; onChange: (k: T) => void; pad?: number }) {
  const { t } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, gap: 8 }} keyboardShouldPersistTaps="handled">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Press key={it.key} onPress={() => onChange(it.key)} haptic="select" scale={0.95} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[styles.pill, on ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2 }]}>
            <Txt v="small" style={{ color: on ? t.bg : t.muted }}>{it.label}</Txt>
            {it.badge ? (
              <View style={[styles.pillBadge, { backgroundColor: on ? t.bg : t.fill }]}>
                <Txt v="tiny" style={{ color: on ? t.ink : t.faint }}>{it.badge}</Txt>
              </View>
            ) : null}
          </Press>
        );
      })}
    </ScrollView>
  );
}

/** Состояние сохранения в аккаунт — тихой строкой. */
export function SyncLine({ status, local }: { status: SyncStatus; local?: boolean }) {
  const { t } = useTheme();
  const map: Record<SyncStatus, { text: string; glyph: GlyphName; color: string }> = {
    idle: { text: "Сохраняется автоматически", glyph: "cloudOk", color: t.faint },
    pending: { text: "Сохранено на телефоне", glyph: "save", color: t.faint },
    saving: { text: "Сохраняем в аккаунт…", glyph: "save", color: t.faint },
    saved: { text: "Сохранено в аккаунте", glyph: "cloudOk", color: t.good },
    error: { text: "Пока только на телефоне — нет связи", glyph: "cloudOff", color: t.warn },
  };
  const s = local && status === "idle" ? map.pending : map[status];
  return (
    <View style={styles.sync}>
      <Glyph name={s.glyph} size={13} color={s.color} width={2.2} />
      <Txt v="tiny" style={{ color: s.color }} numberOfLines={1}>{s.text}</Txt>
    </View>
  );
}

/** Открыта ли клавиатура. */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setOpen(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return open;
}

/** Лист снизу: затемнение, пружина, «назад» Android закрывает. */
export function BottomSheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  if (!open) return null;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(4,8,28,0.6)" }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
      </Animated.View>
      {/* Поля в листе (тема эссе): лист поднимается над клавиатурой. */}
      <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap} pointerEvents="box-none">
        <Animated.View entering={SlideInDown.springify().damping(19).stiffness(170)} style={[styles.sheet, { backgroundColor: t.bg, borderColor: t.line2, paddingBottom: ins.bottom + 16 }]} accessibilityViewIsModal>
          <View style={[styles.grip, { backgroundColor: t.line2 }]} />
          {title ? <Txt v="h3" style={{ marginBottom: 4 }}>{title}</Txt> : null}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Компактная кнопка действия (панель под текстом, разборы): главная — цвет кнопки темы, вторая — с рамкой. */
export function ActionBtn({ title, onPress, kind = "primary", glyph, loading, disabled, style }: { title: string; onPress: () => void; kind?: "primary" | "ghost"; glyph?: GlyphName; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  const primary = kind === "primary";
  const fg = primary ? t.onCta : t.ink;
  return (
    <Press onPress={onPress} disabled={disabled || loading} haptic={primary ? "medium" : "light"} accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(loading) }}
      style={[styles.action, primary ? { backgroundColor: t.cta[1], shadowColor: t.ctaGlow } : { backgroundColor: t.dark ? t.fill : t.surface, borderWidth: 1, borderColor: t.line2 }, primary && styles.actionGlow, (disabled && !loading) && { opacity: 0.45 }, style]}>
      {primary && <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 15 }]} />}
      {loading ? <ActivityIndicator color={fg} size="small" /> : glyph ? <Glyph name={glyph} size={17} color={fg} width={2.2} /> : null}
      <Txt v="small" style={{ color: fg, fontSize: 14 }} numberOfLines={1}>{title}</Txt>
    </Press>
  );
}

/** Карточка панели: плотная поверхность. */
export function Panel({ children, style, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(380)} style={[styles.panel, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow, style]}>
      {children}
    </Animated.View>
  );
}

/** Список пунктов (ответ разбора). */
export function Bullets({ items, color, ui }: { items: string[]; color?: string; ui?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {items.map((x) => (
        <View key={x} style={{ flexDirection: "row", gap: 9 }}>
          <View style={[styles.dot, { backgroundColor: color ?? t.faint }]} />
          {ui ? <Txt v="small" style={{ flex: 1 }}>{x}</Txt> : <UText v="small" style={{ flex: 1, color: t.ink }}>{x}</UText>}
        </View>
      ))}
    </View>
  );
}

export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
};
export const fmtDay = (day: string) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(new Date(`${day}T12:00:00`));
export const plural = (n: number, forms: [string, string, string]) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return forms[a > 10 && a < 20 ? 2 : b > 1 && b < 5 ? 1 : b === 1 ? 0 : 2];
};

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  tag: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  bar5: { flexDirection: "row", gap: 4 },
  seg: { width: 16, height: 7, borderRadius: 4 },
  quote: { borderLeftWidth: 3, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  note: { borderRadius: 16, paddingHorizontal: 13, paddingVertical: 11, gap: 10 },
  noteRow: { flexDirection: "row", gap: 9, alignItems: "flex-start" },
  inlineBtn: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, minHeight: 36, justifyContent: "center", marginLeft: 25 },
  label: { flexDirection: "row", alignItems: "center", gap: 8 },
  link: { minHeight: 36, justifyContent: "center", paddingHorizontal: 6, marginVertical: -8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1 },
  pillBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  sync: { flexDirection: "row", alignItems: "center", gap: 5 },
  sheetWrap: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "88%", borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 18, paddingTop: 10, gap: 8 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 10 },
  panel: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 12 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  action: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: 15, overflow: "visible" },
  actionGlow: { shadowOffset: { width: 0, height: 8 }, shadowOpacity: 1, shadowRadius: 14, elevation: 6 },
});
