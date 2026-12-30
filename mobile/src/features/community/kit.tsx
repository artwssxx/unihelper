import { LinearGradient } from "expo-linear-gradient";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { isPhotoAvatar, presetById } from "@/lib/avatars";
import { personMetaParts, initials } from "@/lib/communityView";
import type { PublicProfile } from "@/lib/community";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, type Theme } from "~/theme/tokens";
import { Avatar as UserAvatar } from "~/ui/Avatar";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { go } from "./format";
import { Glyph, type GlyphName } from "./glyphs";

// Детали экранов «Комьюнити»: аватар, плашки, кнопки, поля, пустые состояния, замок тарифа.

/** Цвет аватара — по имени, всегда один и тот же у человека. */
function avatarColors(t: Theme, key: string): [string, string] {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const pal: [string, string][] = [t.cardBlue, t.cardOrange, t.navy, [t.gold, t.acc], [t.accent, t.blue]];
  return pal[h % pal.length];
}

/** Аватар участника: выбранный рисунок или фото (общий ~/ui/Avatar), иначе буквы имени на цвете по имени. */
export function Avatar({ name, id, size = 44, org, avatar }: { name: string; id?: string; size?: number; org?: boolean; avatar?: string | null }) {
  const { t } = useTheme();
  if (!org && (presetById(avatar) || isPhotoAvatar(avatar))) return <UserAvatar avatar={avatar} name={name} size={size} />;
  const colors = avatarColors(t, id ?? name);
  return (
    <LinearGradient colors={colors} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ width: size, height: size, borderRadius: org ? size * 0.32 : size / 2, alignItems: "center", justifyContent: "center" }}>
      {org ? <Glyph name="people" size={size * 0.48} color="#fff" width={2} /> : (
        <Txt noTranslate style={{ color: "#fff", fontFamily: FONT.heavy, fontSize: size * 0.38, lineHeight: size * 0.46 }}>{initials(name)}</Txt>
      )}
    </LinearGradient>
  );
}

/** Подпись участника: класс · город · направление (город — текст человека, без перевода). */
export function Meta({ p, color, style }: { p: Pick<PublicProfile, "grade" | "city" | "major">; color?: "muted" | "faint" | "white"; style?: object }) {
  const parts = personMetaParts(p);
  if (!parts.length) return null;
  return (
    <Txt v="tiny" color={color ?? "faint"} numberOfLines={1} style={style}>
      {parts.map((x, i) => (
        <Fragment key={x.text}>
          {i ? <Txt v="tiny" color={color ?? "faint"} noTranslate>{" · "}</Txt> : null}
          <Txt v="tiny" color={color ?? "faint"} noTranslate={x.user}>{x.text}</Txt>
        </Fragment>
      ))}
    </Txt>
  );
}

export function Tag({ text, fg, bg, glyph, user }: { text: string; fg: string; bg: string; glyph?: GlyphName; user?: boolean }) {
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      {glyph && <Glyph name={glyph} size={12} color={fg} width={2.4} />}
      <Txt v="tiny" style={{ color: fg }} noTranslate={user}>{text}</Txt>
    </View>
  );
}

/** Навыки или роли — текст людей. */
export function Chips({ items, tone = "neutral" }: { items: string[]; tone?: "neutral" | "accent" }) {
  const { t } = useTheme();
  if (!items.length) return null;
  return (
    <View style={styles.chips}>
      {items.map((x) => <Tag key={x} text={x} user fg={tone === "accent" ? t.accent : t.muted} bg={tone === "accent" ? t.infoBg : t.fill} />)}
    </View>
  );
}

export function RoundBtn({ glyph, label, onPress, badge, tint }: { glyph: GlyphName; label: string; onPress: () => void; badge?: number; tint?: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="button" accessibilityLabel={label} style={[styles.round, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line }]}>
      <Glyph name={glyph} size={20} color={tint ?? t.ink} />
      {badge ? <View style={[styles.badge, { backgroundColor: t.acc, borderColor: t.bg }]}><Txt v="tiny" color="white" style={{ fontFamily: FONT.heavy }}>{badge > 99 ? "99+" : badge}</Txt></View> : null}
    </Press>
  );
}

/** Компактная кнопка: главная — цвет кнопки темы, вторая — с рамкой, опасная — красным текстом. */
export function Btn({ title, onPress, kind = "primary", glyph, loading, disabled, style, small }: {
  title: string; onPress: () => void; kind?: "primary" | "ghost" | "danger" | "soft"; glyph?: GlyphName; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const { t } = useTheme();
  const primary = kind === "primary";
  const fg = primary ? t.onCta : kind === "danger" ? t.bad : kind === "soft" ? t.accent : t.ink;
  const bg = primary ? undefined : kind === "soft" ? t.infoBg : kind === "danger" ? t.badBg : t.dark ? t.fill : t.surface;
  return (
    <Press onPress={onPress} disabled={disabled || loading} haptic={primary ? "medium" : "light"} accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(loading) }}
      style={[styles.btn, small && styles.btnSmall, bg ? { backgroundColor: bg } : null, kind === "ghost" && { borderWidth: 1, borderColor: t.line2 }, primary && [styles.glow, { shadowColor: t.ctaGlow }], disabled && !loading && { opacity: 0.45 }, style]}>
      {primary && <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: small ? 13 : 15 }]} />}
      {loading ? <ActivityIndicator color={fg} size="small" /> : glyph ? <Glyph name={glyph} size={small ? 15 : 17} color={fg} width={2.2} /> : null}
      <Txt v="small" style={{ color: fg, fontSize: small ? 13 : 14 }} numberOfLines={1}>{title}</Txt>
    </Press>
  );
}

/** Карточка-панель. */
export function Panel({ children, style, delay = 0, onPress, onLongPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number; onPress?: () => void; onLongPress?: () => void; label?: string }) {
  const { t } = useTheme();
  const box = [styles.panel, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow, style];
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(delay, 420)).duration(380)}>
      {onPress ? (
        <Press onPress={onPress} onLongPress={onLongPress} delayLongPress={350} scale={0.985} haptic="select" accessibilityRole="button" accessibilityLabel={label} style={box}>{children}</Press>
      ) : <View style={box}>{children}</View>}
    </Animated.View>
  );
}

/** Пометка: предупреждение, инфо, хорошо. */
export function Note({ kind = "info", glyph, children, action }: { kind?: "info" | "warn" | "bad" | "good" | "plain"; glyph?: GlyphName; children: ReactNode; action?: ReactNode }) {
  const { t } = useTheme();
  const c = kind === "warn" ? { fg: t.warn, bg: t.warnBg } : kind === "bad" ? { fg: t.bad, bg: t.badBg } : kind === "good" ? { fg: t.good, bg: t.goodBg } : kind === "plain" ? { fg: t.muted, bg: t.fill } : { fg: t.accent, bg: t.infoBg };
  return (
    <View style={[styles.note, { backgroundColor: c.bg }]}>
      <View style={styles.noteRow}>
        <Glyph name={glyph ?? (kind === "good" ? "check" : kind === "info" || kind === "plain" ? "shield" : "alert")} size={17} color={c.fg} width={2.1} />
        <View style={{ flex: 1 }}>{typeof children === "string" ? <Txt v="small" style={{ color: t.ink }}>{children}</Txt> : children}</View>
      </View>
      {action}
    </View>
  );
}

/** Вкладки-таблетки в ряд (с прокруткой), у вкладки — число. */
export function Pills<T extends string>({ items, value, onChange, pad = 18 }: { items: { key: T; label: string; badge?: number; glyph?: GlyphName }[]; value: T; onChange: (k: T) => void; pad?: number }) {
  const { t } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, gap: 8 }} keyboardShouldPersistTaps="handled">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Press key={it.key} onPress={() => onChange(it.key)} haptic="select" scale={0.95} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[styles.pill, on ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2 }]}>
            {it.glyph && <Glyph name={it.glyph} size={15} color={on ? t.bg : t.muted} width={2.2} />}
            <Txt v="small" style={{ color: on ? t.bg : t.muted }}>{it.label}</Txt>
            {it.badge ? (
              <View style={[styles.pillBadge, { backgroundColor: t.acc }]}>
                <Txt v="tiny" color="white" style={{ fontFamily: FONT.heavy }}>{it.badge > 99 ? "99+" : it.badge}</Txt>
              </View>
            ) : null}
          </Press>
        );
      })}
    </ScrollView>
  );
}

/** Выбор одного варианта: плашки с переносом. */
export function Choice<T extends string | number>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void }) {
  const { t } = useTheme();
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Press key={String(it.key)} onPress={() => onChange(it.key)} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={[styles.choice, on ? { backgroundColor: t.infoBg, borderColor: t.accent } : { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2 }]}>
            {on && <Glyph name="check" size={14} color={t.accent} width={2.6} />}
            <Txt v="small" style={{ color: on ? t.accent : t.muted }}>{it.label}</Txt>
          </Press>
        );
      })}
    </View>
  );
}

/** Поле ввода с подписью и счётчиком символов у длинных полей. */
export function Field({ label, hint, value, onChangeText, max, multiline, minHeight, ...rest }: Omit<TextInputProps, "style"> & { label: string; hint?: string; value: string; onChangeText: (v: string) => void; max: number; minHeight?: number }) {
  const { t } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <View style={styles.fieldHead}>
        <Txt v="small" style={{ flex: 1 }}>{label}</Txt>
        {multiline && value.length > max * 0.6 ? <Txt v="tiny" color={value.length >= max ? "accent" : "faint"}>{`${value.length} / ${max}`}</Txt> : null}
      </View>
      <TextInput
        {...rest}
        value={value}
        onChangeText={onChangeText}
        maxLength={max}
        multiline={multiline}
        placeholder={rest.placeholder ? tr(rest.placeholder) : undefined}
        placeholderTextColor={t.faint}
        onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
        textAlignVertical={multiline ? "top" : "center"}
        style={[styles.input, { color: t.ink, backgroundColor: t.dark ? t.fill : t.surface, borderColor: focus ? t.accent : t.line2 }, multiline && { minHeight: minHeight ?? 110, paddingTop: 13 }]}
      />
      {hint ? <Txt v="tiny" color="faint">{hint}</Txt> : null}
    </View>
  );
}

export function EmptyState({ glyph, title, text, action }: { glyph: GlyphName; title: string; text?: string; action?: ReactNode }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(420)} style={[styles.empty, { borderColor: t.line2 }]}>
      <View style={[styles.emptyIcon, { backgroundColor: t.infoBg }]}><Glyph name={glyph} size={26} color={t.accent} width={1.9} /></View>
      <Txt v="title" style={{ textAlign: "center" }}>{title}</Txt>
      {text ? <Txt v="small" color="muted" style={{ textAlign: "center" }}>{text}</Txt> : null}
      {action}
    </Animated.View>
  );
}

/** Лимит тарифа (как на сайте: открытых проектов, своих организаций): замок и переход в Pro. */
export function PlanLimit({ text, pro }: { text: string; pro: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.limit, { backgroundColor: t.warnBg, borderColor: t.line }]}>
      <View style={styles.noteRow}>
        <Glyph name="lock" size={18} color={t.warn} width={2.2} />
        <Txt v="small" style={{ flex: 1, color: t.ink }}>{text}</Txt>
      </View>
      {!pro && (
        <Press onPress={() => go("/pro")} haptic="select" accessibilityRole="button" style={[styles.proBtn, { backgroundColor: t.blue }]}>
          <Glyph name="star" size={15} color="#fff" width={2.2} />
          <Txt v="small" color="white">Перейти на Pro</Txt>
        </Press>
      )}
    </View>
  );
}

/** Заглушки карточек на время загрузки. */
export function CardSkeletons({ n = 3, avatar }: { n?: number; avatar?: boolean }) {
  const { t } = useTheme();
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={[styles.panel, { backgroundColor: t.surface, borderColor: t.line, gap: 10 }]}>
          {avatar ? (
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Skeleton w={44} h={44} r={22} />
              <View style={{ flex: 1, gap: 7 }}><Skeleton w="55%" h={14} /><Skeleton w="35%" h={11} /></View>
            </View>
          ) : <Skeleton w="30%" h={12} />}
          <Skeleton w="85%" h={16} />
          <Skeleton w="95%" h={12} />
          <Skeleton w="60%" h={12} />
        </View>
      ))}
    </>
  );
}

/** Открыта ли клавиатура (у строки ввода — без отступа под жесты, клавиатура и так снизу). */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setOpen(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return open;
}

const styles = StyleSheet.create({
  tag: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", borderWidth: 2 },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: 15 },
  btnSmall: { minHeight: 40, paddingHorizontal: 13, borderRadius: 13, gap: 6 },
  glow: { shadowOffset: { width: 0, height: 8 }, shadowOpacity: 1, shadowRadius: 14, elevation: 6 },
  panel: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 12 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  note: { borderRadius: 16, paddingHorizontal: 13, paddingVertical: 11, gap: 10 },
  noteRow: { flexDirection: "row", gap: 9, alignItems: "flex-start" },
  pill: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 42, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1 },
  pillBadge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" },
  choice: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 38, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1 },
  fieldHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { borderWidth: 1, borderRadius: 15, paddingHorizontal: 14, minHeight: 50, fontFamily: FONT.regular, fontSize: 15 },
  empty: { borderWidth: 1, borderStyle: "dashed", borderRadius: 24, padding: 22, alignItems: "center", gap: 10 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  limit: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  proBtn: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 14, borderRadius: 13, alignSelf: "flex-start" },
});
