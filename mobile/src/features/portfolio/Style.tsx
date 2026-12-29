import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { LinearTransition, ZoomIn } from "react-native-reanimated";
import type { PortfolioState } from "@/lib/clientStore";
import { PRESET_COLORS, TEMPLATES } from "@/lib/portfolio";
import { PF_MAX, isHex, templateLocked } from "@/lib/portfolioKit";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { Block, Box, FieldHead } from "./kit";
import { TemplateThumb } from "./PageView";
import { ProLockCard, ProTag } from "./ProLock";
import { updatePortfolio } from "./store";
import { EXTRA_COLORS } from "./themes";
import { tr } from "~/i18n";

/** Кружок цвета: выбранный — с кольцом и галочкой. */
function Swatch({ c, on, onPress, locked }: { c: string; on: boolean; onPress: () => void; locked?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.88} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Цвет ${c}`} style={[styles.swatchRing, { borderColor: on ? t.ink : "transparent" }]}>
      <View style={[styles.swatch, { backgroundColor: c, opacity: locked ? 0.45 : 1 }]}>
        {on && <Animated.View entering={ZoomIn.duration(180)}><Glyph name="check" size={16} color="#fff" width={3} /></Animated.View>}
        {locked && !on && <Glyph name="lock" size={13} color="#fff" width={2.4} />}
      </View>
    </Press>
  );
}

/** Шаблон и стиль: шаблоны с замком Pro, цвет (свой — в Pro), шрифт заголовка, подзаголовок. */
export function StyleBlock({ pf, allTemplates, headlinePlaceholder, delay }: { pf: PortfolioState; allTemplates: boolean; headlinePlaceholder: string; delay?: number }) {
  const { t } = useTheme();
  const accent = pf.accent ?? PRESET_COLORS[0];
  const [lockOpen, setLockOpen] = useState(false);
  const [hex, setHex] = useState(accent);
  const [hexFor, setHexFor] = useState(accent);
  if (hexFor !== accent) {
    setHexFor(accent);
    setHex(accent);
  }
  const custom = !PRESET_COLORS.includes(accent);
  const askPro = () => setLockOpen(true);

  return (
    <Block glyph="palette" title="Шаблон и стиль" delay={delay}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templates} style={styles.templatesScroll}>
        {TEMPLATES.map((tp) => {
          const locked = templateLocked(tp.id, allTemplates);
          const on = pf.template === tp.id;
          return (
            <Press
              key={tp.id}
              onPress={() => (locked ? askPro() : updatePortfolio({ template: tp.id }))}
              haptic="select"
              scale={0.95}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={locked ? `${tp.label}: шаблон доступен в Pro` : tp.label}
              style={{ alignItems: "center", gap: 8 }}
            >
              <View style={[styles.thumbRing, { borderColor: on ? t.accent : "transparent" }]}>
                <View style={{ opacity: locked ? 0.55 : 1 }}><TemplateThumb id={tp.id} accent={accent} /></View>
                {on && (
                  <Animated.View entering={ZoomIn.duration(200)} style={[styles.thumbCheck, { backgroundColor: t.accent }]}>
                    <Glyph name="check" size={13} color="#fff" width={3} />
                  </Animated.View>
                )}
                {locked && (
                  <View style={[styles.thumbLock, { backgroundColor: t.blue }]}>
                    <Glyph name="lock" size={11} color="#fff" width={2.4} />
                    <Txt v="tiny" style={{ color: "#fff", fontSize: 10.5 }}>Pro</Txt>
                  </View>
                )}
              </View>
              <Txt v="tiny" color={on ? "ink" : "faint"}>{tp.label}</Txt>
            </Press>
          );
        })}
      </ScrollView>

      {(!allTemplates && lockOpen) || (!allTemplates && TEMPLATES.some((x) => x.pro && x.id === pf.template)) ? (
        <ProLockCard onUnlocked={() => setLockOpen(false)} />
      ) : null}

      <View style={{ gap: 10 }}>
        <View style={styles.rowBetween}>
          <Txt v="title">Цвет</Txt>
          {!allTemplates && <ProTag title="свой цвет" onPress={askPro} />}
        </View>
        <Animated.View layout={LinearTransition} style={styles.swatches}>
          {PRESET_COLORS.map((c) => <Swatch key={c} c={c} on={accent === c} onPress={() => updatePortfolio({ accent: c })} />)}
          {EXTRA_COLORS.map((c) => (
            <Swatch key={c} c={c} on={accent.toLowerCase() === c.toLowerCase()} locked={!allTemplates} onPress={() => (allTemplates ? updatePortfolio({ accent: c }) : askPro())} />
          ))}
        </Animated.View>
        {allTemplates && (
          <View style={{ gap: 6 }}>
            <FieldHead label="Свой цвет (HEX)" />
            <View style={styles.hexRow}>
              <View style={[styles.hexPreview, { backgroundColor: isHex(hex) ? hex : accent, borderColor: t.line2 }]} />
              <View style={{ flex: 1 }}>
                <Box
                  value={hex}
                  onChangeText={(v) => {
                    const s = `#${v.replace(/[^0-9a-f]/gi, "").slice(0, 6)}`;
                    setHex(s);
                    if (isHex(s)) updatePortfolio({ accent: s.toUpperCase() });
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={7}
                  placeholder="#2F62E8"
                  accessibilityLabel={tr("Свой цвет")}
                />
              </View>
            </View>
            {custom && !EXTRA_COLORS.some((c) => c.toLowerCase() === accent.toLowerCase()) && <Txt v="tiny" color="faint">Выбран свой цвет.</Txt>}
          </View>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <Txt v="title">Заголовок</Txt>
        <View style={styles.fonts} accessibilityRole="radiogroup">
          {(["sans", "serif"] as const).map((f) => {
            const on = pf.font === f;
            return (
              <Press
                key={f}
                onPress={() => updatePortfolio({ font: f })}
                haptic="select"
                scale={0.96}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.font, { borderColor: on ? t.accent : t.line2, backgroundColor: on ? t.infoBg : t.dark ? t.fill : t.surface }]}
              >
                <Txt noTranslate style={f === "serif" ? { fontFamily: FONT.serif, fontSize: 26, lineHeight: 30, color: t.ink } : { fontFamily: FONT.heavy, fontSize: 22, lineHeight: 30, color: t.ink, letterSpacing: -0.5 }}>Aa</Txt>
                <Txt v="tiny" color={on ? "ink" : "faint"}>{f === "sans" ? "строгий" : "курсив"}</Txt>
              </Press>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <FieldHead label="Подзаголовок" n={(pf.headline ?? "").length} max={PF_MAX.headline} />
        <Box value={pf.headline ?? ""} onChangeText={(v) => updatePortfolio({ headline: v })} placeholder={headlinePlaceholder} maxLength={PF_MAX.headline} accessibilityLabel={tr("Подзаголовок")} />
        <Txt v="tiny" color="faint">Пусто — возьмём направления и город из анкеты.</Txt>
      </View>
    </Block>
  );
}

const styles = StyleSheet.create({
  templatesScroll: { marginHorizontal: -16 },
  templates: { paddingHorizontal: 16, gap: 12, paddingVertical: 2 },
  thumbRing: { borderWidth: 2, borderRadius: 18, padding: 3 },
  thumbCheck: { position: "absolute", bottom: 8, right: 8, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  thumbLock: { position: "absolute", top: 8, right: 8, flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatchRing: { borderWidth: 2, borderRadius: 22, padding: 2 },
  swatch: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  hexRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  hexPreview: { width: 50, height: 50, borderRadius: 16, borderWidth: 1 },
  fonts: { flexDirection: "row", gap: 10 },
  font: { flex: 1, minHeight: 74, borderRadius: 16, borderWidth: 1.5, alignItems: "center", justifyContent: "center", gap: 2 },
});
