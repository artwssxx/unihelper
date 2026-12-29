import * as WebBrowser from "expo-web-browser";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tr, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type UniGlyph } from "./glyphs";

// Общие кусочки раздела «Вузы»: шапка с «Назад», плашки, строки «ключ — значение», заметки, чипы, поиск, пустое состояние, лист снизу.

export const openLink = (url: string | null | undefined) => {
  if (url && /^https?:\/\//i.test(url)) WebBrowser.openBrowserAsync(url).catch(() => {});
};

/** Строка «Назад» для экранов поверх вкладок. */
export function TopBar({ right }: { right?: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={styles.topRow}>
      <Press onPress={() => (router.canGoBack() ? router.back() : router.replace("/programs" as Href))} haptic="select" style={styles.back} accessibilityLabel="Назад">
        <Icon name="back" size={20} color={t.accent} />
        <Txt v="small" color="accent">Назад</Txt>
      </Press>
      {right}
    </View>
  );
}

export type Tone = "accent" | "good" | "warn" | "bad" | "muted" | "orange";
export function toneColors(tone: Tone, t: ReturnType<typeof useTheme>["t"]) {
  switch (tone) {
    case "good": return { fg: t.good, bg: t.goodBg };
    case "warn": return { fg: t.warn, bg: t.warnBg };
    case "bad": return { fg: t.bad, bg: t.badBg };
    case "orange": return { fg: t.acc, bg: t.dark ? "rgba(238,127,79,0.16)" : "#fde9de" };
    case "muted": return { fg: t.muted, bg: t.fill };
    default: return { fg: t.accent, bg: t.infoBg };
  }
}

/** Маленькая плашка: «в моём списке», «свой вуз», «общая база · собрано ИИ», «проверено». */
export function Tag({ text, tone = "muted", outline, noTranslate }: { text: string; tone?: Tone; outline?: boolean; noTranslate?: boolean }) {
  const { t } = useTheme();
  const c = toneColors(tone, t);
  return (
    <View style={[styles.tag, outline ? { borderWidth: 1, borderColor: t.line2 } : { backgroundColor: c.bg }]}>
      <Txt v="tiny" style={{ color: outline ? t.muted : c.fg }} noTranslate={noTranslate}>{text}</Txt>
    </View>
  );
}

/** Строка «ключ — значение» с тонкой линией сверху; sub — источник цифры под значением. */
export function KV({ k, v, sub, first, noTranslate, strong }: { k: string; v: ReactNode; sub?: string | null; first?: boolean; noTranslate?: boolean; strong?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.kv, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line2 }]}>
      <Txt v="small" color="muted" style={{ flexShrink: 0, maxWidth: "46%" }}>{k}</Txt>
      <View style={{ flex: 1, alignItems: "flex-end", gap: 2 }}>
        {typeof v === "string" ? <Txt v={strong ? "title" : "small"} style={{ textAlign: "right" }} noTranslate={noTranslate}>{v}</Txt> : v}
        {sub ? <Txt v="tiny" color="faint" style={{ textAlign: "right" }}>{sub}</Txt> : null}
      </View>
    </View>
  );
}

/** Подпись раздела карточки: мелкими заглавными. */
export function Section({ title, children, style, noTranslate }: { title: string; children: ReactNode; style?: StyleProp<ViewStyle>; noTranslate?: boolean }) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Txt v="eyebrow" color="faint" style={{ fontSize: 11 }} noTranslate={noTranslate}>{title}</Txt>
      <View>{children}</View>
    </View>
  );
}

/** Заметка-плашка: подсказка, итог действия, предупреждение. */
export function Note({ children, tone = "accent", icon, onClose }: { children: ReactNode; tone?: Tone; icon?: UniGlyph; onClose?: () => void }) {
  const { t } = useTheme();
  const c = toneColors(tone, t);
  return (
    <View style={[styles.note, { backgroundColor: c.bg }]}>
      {icon ? <View style={{ marginTop: 1 }}><Glyph name={icon} size={18} color={c.fg} /></View> : null}
      <View style={{ flex: 1, gap: 4 }}>{typeof children === "string" ? <Txt v="small" style={{ color: tone === "muted" ? t.ink : c.fg }}>{children}</Txt> : children}</View>
      {onClose ? (
        <Press onPress={onClose} haptic="select" hitSlop={10} accessibilityLabel="Скрыть" style={{ padding: 2 }}>
          <Glyph name="close" size={16} color={c.fg} />
        </Press>
      ) : null}
    </View>
  );
}

/** Чип фильтра со счётчиком. */
export function ChipBtn({ label, count, on, onPress, noTranslate, icon }: { label: string; count?: number; on: boolean; onPress: () => void; noTranslate?: boolean; icon?: ReactNode }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" style={[styles.chip, { backgroundColor: on ? t.ink : t.surface, borderColor: on ? t.ink : t.line }]} accessibilityState={{ selected: on }}>
      {icon}
      <Txt v="small" style={{ color: on ? t.bg : t.ink }} noTranslate={noTranslate}>{label}</Txt>
      {count != null ? <Txt v="tiny" style={{ color: on ? t.bg : t.faint, opacity: 0.85 }}>{count}</Txt> : null}
    </Press>
  );
}

/** Ряд чипов с прокруткой вбок (на всю ширину экрана). */
export function ChipRow({ children, inset = 18 }: { children: ReactNode; inset?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -inset, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: inset, gap: 8 }}>
      {children}
    </ScrollView>
  );
}

/** Поле поиска с иконкой и кнопкой очистки. */
export function SearchBox({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (s: string) => void; placeholder: string; autoFocus?: boolean }) {
  const { t } = useTheme();
  useLang();
  return (
    <View style={[styles.search, { backgroundColor: t.surface, borderColor: t.line }]}>
      <Icon name="search" size={18} color={t.faint} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={tr(placeholder)}
        placeholderTextColor={t.faint}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, minHeight: 48, color: t.ink, fontFamily: FONT.regular, fontSize: 15 }}
      />
      {value ? (
        <Press onPress={() => onChange("")} haptic="select" hitSlop={10} accessibilityLabel="Очистить" style={{ padding: 4 }}>
          <Glyph name="close" size={16} color={t.faint} />
        </Press>
      ) : null}
    </View>
  );
}

/** Пустое состояние: иконка в кружке, заголовок, пояснение и действие. */
export function Empty({ icon, title, text, action }: { icon: UniGlyph; title: string; text?: string; action?: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={[styles.empty, { backgroundColor: t.surface, borderColor: t.line }]}>
      <View style={[styles.emptyIcon, { backgroundColor: t.infoBg }]}><Glyph name={icon} size={22} color={t.accent} /></View>
      <Txt v="h3" style={{ textAlign: "center" }}>{title}</Txt>
      {text ? <Txt v="small" color="muted" style={{ textAlign: "center" }}>{text}</Txt> : null}
      {action}
    </View>
  );
}

/** Небольшая кнопка (вторичная или главная) — для действий в карточках. */
export function SmallBtn({ title, onPress, primary, icon, disabled, style, danger }: { title: string; onPress: () => void; primary?: boolean; icon?: ReactNode; disabled?: boolean; style?: StyleProp<ViewStyle>; danger?: boolean }) {
  const { t } = useTheme();
  if (primary)
    return (
      <Press onPress={onPress} disabled={disabled} haptic="medium" style={[{ flexGrow: 1, borderRadius: 14, overflow: "hidden", opacity: disabled ? 0.6 : 1 }, style]}>
        <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.small}>
          {icon}
          <Txt v="small" color="onCta">{title}</Txt>
        </LinearGradient>
      </Press>
    );
  return (
    <Press onPress={onPress} disabled={disabled} style={[styles.small, { flexGrow: 1, borderWidth: 1, borderColor: t.line2, backgroundColor: t.fill, opacity: disabled ? 0.6 : 1 }, style]}>
      {icon}
      <Txt v="small" style={{ color: danger ? t.bad : t.ink }}>{title}</Txt>
    </Press>
  );
}

const TONES: [string, string][] = [["#4b6dff", "#3046c9"], ["#f58a52", "#c4532a"], ["#24357c", "#131d4a"], ["#3fae7a", "#22714d"], ["#8c6bff", "#5a3fd1"]];
const toneOf = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
const initials = (s: string) => s.replace(/\(.*?\)/g, "").split(/[\s-]+/).filter((w) => /^[A-ZА-ЯЁ]/.test(w)).slice(0, 2).map((w) => w[0]).join("") || s.slice(0, 2).toUpperCase();

/** Монограмма вуза эмалью (тот же рисунок, что у карточек программ). */
export function Mono({ name, country, size = 52 }: { name: string; country: string; size?: number }) {
  return (
    <LinearGradient colors={toneOf(name)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.mono, { width: size, height: size, borderRadius: size * 0.31 }]}>
      <Txt v={size > 56 ? "h3" : "title"} color="white" noTranslate>{initials(name)}</Txt>
      <Txt v="tiny" noTranslate style={{ color: "rgba(255,255,255,0.75)", fontSize: 10 }}>{country}</Txt>
    </LinearGradient>
  );
}

/** Лист снизу: выезжает пружиной поверх затемнения, закрывается кнопкой, тапом по фону и «Назад». */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(open);
  // Открыли — показываем сразу (в том же проходе отрисовки), закрыли — прячем после анимации.
  if (open && !shown) setShown(true);
  const y = useSharedValue(height);
  const dim = useSharedValue(0);
  useEffect(() => {
    if (open) {
      y.value = withSpring(0, { damping: 20, stiffness: 190, mass: 0.9 });
      dim.value = withTiming(1, { duration: 220 });
      return;
    }
    y.value = withTiming(height, { duration: 230, easing: Easing.in(Easing.cubic) });
    dim.value = withTiming(0, { duration: 230 });
    const id = setTimeout(() => setShown(false), 240);
    return () => clearTimeout(id);
  }, [open, height, y, dim]);
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const back = useAnimatedStyle(() => ({ opacity: dim.value }));
  if (!shown) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, back]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.bottom} pointerEvents="box-none">
        <Animated.View style={[styles.sheet, { backgroundColor: t.surface, borderColor: t.line, maxHeight: height - ins.top - 24 }, sheet]}>
          <View style={[styles.grip, { backgroundColor: t.line2 }]} />
          <View style={styles.head}>
            <Txt v="h3" style={{ flex: 1 }}>{title ?? ""}</Txt>
            <Press onPress={onClose} haptic="select" style={[styles.close, { backgroundColor: t.fill }]} accessibilityLabel="Закрыть">
              <Glyph name="close" size={18} color={t.muted} />
            </Press>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            <View style={{ paddingHorizontal: 20, paddingBottom: footer ? 12 : ins.bottom + 20, gap: 16 }}>{children}</View>
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: ins.bottom + 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line2 }}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Ссылка-строка: «Официальный сайт», «источник». */
export function LinkLine({ title, url, small, noTranslate }: { title: string; url: string; small?: boolean; noTranslate?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={() => openLink(url)} haptic="select" style={{ flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", minHeight: small ? 30 : 40 }}>
      <Txt v={small ? "tiny" : "small"} color="accent" noTranslate={noTranslate}>{title}</Txt>
      <Icon name="external" size={small ? 12 : 15} color={t.accent} />
    </Press>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  back: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12, minHeight: 40 },
  tag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" },
  kv: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9 },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, minHeight: 40 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  empty: { alignItems: "center", gap: 10, borderRadius: 24, borderWidth: 1, padding: 22 },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  small: { minHeight: 44, borderRadius: 14, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  mono: { alignItems: "center", justifyContent: "center" },
  dim: { backgroundColor: "rgba(5,9,28,0.62)" },
  bottom: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, overflow: "hidden", flexShrink: 1 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginTop: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
