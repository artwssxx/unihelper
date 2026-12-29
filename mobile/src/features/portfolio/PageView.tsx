import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import type { PortfolioTemplate } from "@/lib/clientStore";
import type { PortfolioSnapshot } from "@/lib/portfolio";
import { initialsOf } from "@/lib/portfolioKit";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { PAGE_THEMES, themeOf, withAlpha, type PageTheme } from "./themes";

// Публичная страница портфолио нативно — как components/portfolio/PortfolioView.tsx сайта (/p/<адрес>):
// шапка в цветах шаблона, разделы по порядку, значок «Сделано в UniHelper». Тексты ученика — без перевода.

const BUILTIN = new Set(["about", "projects", "achievements", "activities", "tests", "contact"]);

/** Свечение в правом верхнем углу шапки (radial-gradient сайта). */
function Glow({ th, accent, id }: { th: PageTheme; accent: string; id: string }) {
  const g = th.glow?.(accent);
  if (!g) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id={id} cx="100%" cy="0%" rx="75%" ry="95%" fx="100%" fy="0%">
          <Stop offset="0" stopColor={g.color} stopOpacity={g.opacity} />
          <Stop offset="0.6" stopColor={g.color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

function Hero({ s, th, compact, topInset = 0 }: { s: PortfolioSnapshot; th: PageTheme; compact?: boolean; topInset?: number }) {
  const serif = s.font === "serif";
  const size = compact ? 26 : 40;
  const avatar = compact ? 44 : 64;
  return (
    <View style={{ overflow: "hidden" }}>
      <LinearGradient colors={th.hero(s.accent) as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Glow th={th} accent={s.accent} id={`pfglow-${s.template}${compact ? "-c" : ""}`} />
      <View style={{ paddingHorizontal: compact ? 18 : 24, paddingTop: (compact ? 20 : 48) + topInset, paddingBottom: compact ? 20 : 44 }}>
        <View style={[styles.avatar, { width: avatar, height: avatar, borderRadius: avatar / 2, backgroundColor: s.template === "minimal" ? s.accent : "rgba(255,255,255,0.18)" }]}>
          <Txt noTranslate style={{ color: "#fff", fontFamily: FONT.heavy, fontSize: compact ? 15 : 20 }}>{initialsOf(s.name)}</Txt>
        </View>
        <Txt
          noTranslate
          accessibilityRole="header"
          style={[
            { color: th.heroInk, marginTop: compact ? 12 : 20, fontSize: size, lineHeight: size * 1.12 },
            serif ? { fontFamily: FONT.serif, letterSpacing: 0, fontSize: size * 1.08 } : { fontFamily: FONT.heavy, letterSpacing: compact ? -0.6 : -1.2 },
          ]}
          numberOfLines={compact ? 2 : undefined}
        >
          {s.name}
        </Txt>
        {s.headline ? <Txt noTranslate numberOfLines={compact ? 2 : undefined} style={{ color: th.heroInk, opacity: 0.9, marginTop: 6, fontSize: compact ? 13.5 : 17, lineHeight: compact ? 19 : 24 }}>{s.headline}</Txt> : null}
      </View>
    </View>
  );
}

type Sec = PortfolioSnapshot["sections"][number];

function SectionView({ sec, s, th, onOpen }: { sec: Sec; s: PortfolioSnapshot; th: PageTheme; onOpen?: (url: string) => void }) {
  return (
    <View style={{ gap: 12 }}>
      <Txt v="eyebrow" noTranslate={!BUILTIN.has(sec.id)} style={{ color: s.accent, letterSpacing: 1.7 }}>{sec.title}</Txt>
      {sec.kind === "text" && <Txt noTranslate selectable style={{ color: th.ink, fontSize: 17, lineHeight: 27 }}>{sec.text}</Txt>}
      {sec.kind === "list" && (
        <View style={{ gap: 10 }}>
          {sec.items?.map((x, i) => (
            <View key={i} style={styles.li}>
              <View style={[styles.dot, { backgroundColor: s.accent }]} />
              <Txt noTranslate style={{ flex: 1, color: th.ink, fontSize: 16, lineHeight: 25 }}>{x}</Txt>
            </View>
          ))}
        </View>
      )}
      {sec.kind === "projects" && (
        <View style={{ gap: 10 }}>
          {sec.projects?.map((p, i) => (
            <View key={i} style={[styles.project, { backgroundColor: th.card, borderColor: th.line }]}>
              <Txt noTranslate style={{ color: th.ink, fontFamily: FONT.heavy, fontSize: 16, lineHeight: 22 }}>{p.title}</Txt>
              {p.text ? <Txt noTranslate style={{ color: th.muted, fontSize: 15, lineHeight: 23, marginTop: 6 }}>{p.text}</Txt> : null}
            </View>
          ))}
        </View>
      )}
      {sec.kind === "skills" && (
        <View style={styles.wrap}>
          {sec.items?.map((x, i) => (
            <View key={i} style={[styles.skill, { backgroundColor: withAlpha(s.accent, 0.12) }]}>
              <Txt noTranslate style={{ color: s.template === "night" ? th.ink : s.accent, fontFamily: FONT.bold, fontSize: 14 }}>{x}</Txt>
            </View>
          ))}
        </View>
      )}
      {sec.kind === "links" && (
        <View style={styles.wrap}>
          {sec.links?.map((l, i) => (
            <Press key={i} onPress={onOpen ? () => onOpen(l.url) : undefined} disabled={!onOpen} haptic="select" scale={0.96} accessibilityRole="link" accessibilityLabel={l.label} style={[styles.link, { backgroundColor: th.card, borderColor: th.line }]}>
              <Txt noTranslate style={{ color: th.ink, fontFamily: FONT.bold, fontSize: 14 }}>{l.label}</Txt>
              <Glyph name="external" size={14} color={th.ink} width={2.2} />
            </Press>
          ))}
        </View>
      )}
      {sec.kind === "contact" && (
        <View style={{ gap: 4 }}>
          {sec.items?.map((x, i) => <Txt key={i} noTranslate selectable style={{ color: th.ink, fontSize: 16, lineHeight: 24 }}>{x}</Txt>)}
        </View>
      )}
    </View>
  );
}

/** Страница целиком — для предпросмотра на весь экран. */
export function PortfolioPage({ s, onOpen, onBadge, topInset = 0, bottomInset = 0 }: { s: PortfolioSnapshot; onOpen?: (url: string) => void; onBadge?: () => void; topInset?: number; bottomInset?: number }) {
  const th = themeOf(s);
  return (
    <View style={{ backgroundColor: th.page, minHeight: "100%" }}>
      <Hero s={s} th={th} topInset={topInset} />
      <View style={{ paddingHorizontal: 24, paddingVertical: 38, gap: 34 }}>
        {s.sections.map((sec) => <SectionView key={sec.id} sec={sec} s={s} th={th} onOpen={onOpen} />)}
        {s.sections.length === 0 && <Txt style={{ color: th.muted }}>Разделы пока пустые.</Txt>}
      </View>
      {!s.hideBadge && (
        <Press onPress={onBadge} disabled={!onBadge} haptic="select" style={{ alignSelf: "center", paddingVertical: 10, paddingHorizontal: 16, marginBottom: 18 + bottomInset }} accessibilityRole="link">
          <Txt v="tiny" style={{ color: th.muted }}>
            Сделано в <Txt v="tiny" noTranslate style={{ color: s.accent, fontFamily: FONT.heavy }}>UniHelper</Txt>
          </Txt>
        </Press>
      )}
      {s.hideBadge && <View style={{ height: 24 + bottomInset }} />}
    </View>
  );
}

/** Уменьшенная страница для редактора: шапка и названия первых разделов. */
export function MiniPage({ s, style }: { s: PortfolioSnapshot; style?: StyleProp<ViewStyle> }) {
  const th = themeOf(s);
  const first = s.sections.slice(0, 3);
  return (
    <View style={[styles.mini, { backgroundColor: th.page, borderColor: th.line }, style]}>
      <Hero s={s} th={th} compact />
      <View style={{ padding: 16, gap: 12 }}>
        {first.map((sec) => (
          <View key={sec.id} style={{ gap: 5 }}>
            <Txt v="tiny" noTranslate={!BUILTIN.has(sec.id)} style={{ color: s.accent, fontFamily: FONT.heavy, letterSpacing: 1.4, textTransform: "uppercase" }}>{sec.title}</Txt>
            <Txt noTranslate numberOfLines={2} style={{ color: th.muted, fontSize: 13, lineHeight: 18 }}>
              {sec.text ?? sec.items?.join(" · ") ?? sec.projects?.map((p) => p.title).join(" · ") ?? sec.links?.map((l) => l.label).join(" · ") ?? ""}
            </Txt>
          </View>
        ))}
        {s.sections.length > first.length && <Txt v="tiny" style={{ color: th.muted }}>{`и ещё разделов: ${s.sections.length - first.length}`}</Txt>}
        {s.sections.length === 0 && <Txt v="small" style={{ color: th.muted }}>Разделы пока пустые.</Txt>}
      </View>
    </View>
  );
}

/** Значок шаблона: шапка в его цветах и строчки текста. */
export function TemplateThumb({ id, accent }: { id: PortfolioTemplate; accent: string }) {
  const th = PAGE_THEMES[id];
  const lineC = id === "night" ? "rgba(255,255,255,0.16)" : "rgba(17,24,52,0.12)";
  return (
    <View style={[styles.thumb, { backgroundColor: th.page, borderColor: th.line }]}>
      <View style={{ height: 46, overflow: "hidden" }}>
        <LinearGradient colors={th.hero(accent) as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Glow th={th} accent={accent} id={`pfthumb-${id}`} />
        <View style={{ padding: 8, gap: 4 }}>
          <View style={[styles.thumbAva, { backgroundColor: id === "minimal" ? accent : "rgba(255,255,255,0.3)" }]} />
          <View style={[styles.thumbLine, { width: 44, backgroundColor: id === "minimal" ? th.ink : "rgba(255,255,255,0.85)" }]} />
        </View>
        {id === "minimal" && <View style={[styles.thumbRule, { backgroundColor: th.line }]} />}
      </View>
      <View style={{ padding: 8, gap: 5 }}>
        <View style={[styles.thumbLine, { width: 22, height: 3, backgroundColor: accent }]} />
        <View style={[styles.thumbLine, { width: "92%", backgroundColor: lineC }]} />
        <View style={[styles.thumbLine, { width: "70%", backgroundColor: lineC }]} />
        <View style={{ flexDirection: "row", gap: 4, marginTop: 2 }}>
          <View style={[styles.thumbCard, { backgroundColor: th.card, borderColor: th.line }]} />
          <View style={[styles.thumbCard, { backgroundColor: th.card, borderColor: th.line }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "rgba(255,255,255,0.35)" },
  li: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 10 },
  project: { borderRadius: 18, borderWidth: 1, padding: 18 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  skill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  link: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, minHeight: 44 },
  mini: { borderRadius: 22, borderWidth: 1, overflow: "hidden" },
  thumb: { width: 92, height: 118, borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  thumbAva: { width: 14, height: 14, borderRadius: 7 },
  thumbLine: { height: 4, borderRadius: 2 },
  thumbRule: { position: "absolute", left: 0, right: 0, bottom: 0, height: 1 },
  thumbCard: { flex: 1, height: 18, borderRadius: 5, borderWidth: 1 },
});
