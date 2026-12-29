import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import type { SchoolSystem } from "@/lib/gradesEdit";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/profile/glyphs";

// Фирменные знаки и кнопки eMaktab и EMIS — как у сайта (components/diary/SchoolConnect.tsx, токены --brand-emaktab/--brand-emis):
// это цвета самих систем, по ним ученик узнаёт, куда входит.
export const BRAND = { emaktab: "#1f6fe0", emaktabDeep: "#1a5cc0", emaktabDot: "#23a455", emis: "#8b0029", emisGold: "#c9a25a" } as const;

export const SYSTEM_NAME: Record<SchoolSystem, string> = { emaktab: "eMaktab", emis: "EMIS" };

/** Знак eMaktab: «e» в белом квадрате с зелёной точкой. */
export function EmaktabMark({ size = 36 }: { size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: "#fff" }]}>
      <Txt v="h2" style={{ color: BRAND.emaktab, fontSize: size * 0.62, lineHeight: size * 0.75 }} noTranslate>e</Txt>
      <View style={[styles.dot, { backgroundColor: BRAND.emaktabDot, width: size * 0.2, height: size * 0.2, borderRadius: size * 0.1, top: size * 0.15, right: size * 0.15 }]} />
    </View>
  );
}

/** Знак EMIS: бордовая надпись в белом круге с золотым кольцом. */
export function EmisMark({ size = 36 }: { size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size / 2, backgroundColor: "#fff", borderWidth: 2, borderColor: BRAND.emisGold }]}>
      <Txt v="tiny" style={{ color: BRAND.emis, fontSize: size * 0.27, lineHeight: size * 0.34, letterSpacing: -0.3 }} noTranslate>EMIS</Txt>
    </View>
  );
}

export const SystemMark = ({ system, size }: { system: SchoolSystem; size?: number }) => (system === "emaktab" ? <EmaktabMark size={size} /> : <EmisMark size={size} />);

/** Две фирменные кнопки «Войти через eMaktab / EMIS» (или одна). */
export function SchoolButtons({ onPick, only }: { onPick: (s: SchoolSystem) => void; only?: SchoolSystem }) {
  const list: SchoolSystem[] = only ? [only] : ["emaktab", "emis"];
  return (
    <View style={{ gap: 10 }}>
      {list.map((s) => (
        <Press key={s} onPress={() => onPick(s)} haptic="medium" scale={0.97} accessibilityRole="button" accessibilityLabel={s === "emaktab" ? "Войти через eMaktab" : "Войти через EMIS"} style={styles.btnWrap}>
          <LinearGradient
            colors={s === "emaktab" ? [BRAND.emaktab, BRAND.emaktabDeep] : [BRAND.emis, BRAND.emis]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.btn, s === "emis" && { borderWidth: 2, borderColor: BRAND.emisGold }]}
          >
            <SystemMark system={s} />
            <View style={{ flex: 1 }}>
              <Txt v="title" style={{ color: "#fff" }}>{s === "emaktab" ? "Войти через eMaktab" : "Войти через EMIS"}</Txt>
              <Txt v="tiny" style={{ color: "rgba(255,255,255,0.85)" }}>{s === "emaktab" ? "электронный дневник школы" : "система академических лицеев"}</Txt>
            </View>
            <Glyph name="chevron" size={18} color="rgba(255,255,255,0.85)" />
          </LinearGradient>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute" },
  btnWrap: { borderRadius: 18, shadowColor: "#0a1238", shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  btn: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, overflow: "hidden" },
});
