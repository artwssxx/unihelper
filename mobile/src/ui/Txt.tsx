import { Text, type TextProps, type TextStyle } from "react-native";
import { tr, trNode, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";

type V = "h1" | "h2" | "h3" | "title" | "body" | "small" | "tiny" | "eyebrow" | "num";
const STYLE: Record<V, TextStyle> = {
  h1: { fontFamily: FONT.heavy, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  h2: { fontFamily: FONT.heavy, fontSize: 26, lineHeight: 31, letterSpacing: -0.5 },
  h3: { fontFamily: FONT.heavy, fontSize: 19, lineHeight: 24, letterSpacing: -0.2 },
  title: { fontFamily: FONT.bold, fontSize: 16, lineHeight: 21 },
  body: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: FONT.semi, fontSize: 13, lineHeight: 18 },
  tiny: { fontFamily: FONT.semi, fontSize: 11.5, lineHeight: 15 },
  eyebrow: { fontFamily: FONT.heavy, fontSize: 12, lineHeight: 16, letterSpacing: 1.6, textTransform: "uppercase" },
  num: { fontFamily: FONT.heavy, fontSize: 40, lineHeight: 44, letterSpacing: -1.5 },
};

type Props = TextProps & {
  v?: V;
  color?: "ink" | "muted" | "faint" | "eyebrow" | "accent" | "onCta" | "white" | "gold";
  serif?: boolean;
  /** Текст человека или ИИ (имя, сообщение, ответ Юни, описание от организатора) — не переводить словарём. */
  noTranslate?: boolean;
};

/** Текст в стиле UniHelper: Manrope, акцентные слова — Instrument Serif курсивом.
 *  На uz/en переводит свой русский текст по словарю приложения (~/i18n); noTranslate — оставить как есть. */
export function Txt({ v = "body", color, serif, style, noTranslate, children, accessibilityLabel, ...rest }: Props) {
  const { t } = useTheme();
  const lang = useLang();
  const c = color === "white" ? "#fff" : color ? t[color] : v === "eyebrow" ? t.eyebrow : t.ink;
  const raw = noTranslate || lang === "ru";
  return (
    <Text {...rest} accessibilityLabel={raw || !accessibilityLabel ? accessibilityLabel : tr(accessibilityLabel, lang)} style={[STYLE[v], { color: c }, serif && { fontFamily: FONT.serif, letterSpacing: 0 }, style]}>
      {raw ? children : trNode(children, lang)}
    </Text>
  );
}
