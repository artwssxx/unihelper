import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { CEFR, LANG_CODES, LANG_NAME, LANG_TESTS, certName, skillLevel, type Cefr, type LangCode, type LangSkill } from "@/lib/languages";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";
import { QIcon } from "./icons";
import { Ask, Option, PickerRow, Pill, Rise, RoundBtn, Sheet } from "./kit";
import { MAX_LANGS } from "./model";
import type { StepProps } from "./steps";

// Другие языки — как LanguageSkills сайта: язык, уровень A1–C2 или «родной», по желанию сертификат (он сам задаёт уровень).

/** Языки, которые чаще всего нужны ученикам из Узбекистана. */
const QUICK: LangCode[] = ["ru", "de", "ko", "tr", "ja", "zh", "fr", "it", "hu"];
const LEVELS: (Cefr | "native")[] = [...CEFR, "native"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function LanguagesStep({ p, set }: StepProps) {
  const { t } = useTheme();
  const value = p.languages ?? [];
  const used = new Set(value.map((s) => s.lang));
  const [langSheet, setLangSheet] = useState(false);
  const [certFor, setCertFor] = useState<LangCode | null>(null);
  const put = (v: LangSkill[]) => set({ languages: v });
  const add = (lang: LangCode) => {
    if (used.has(lang) || value.length >= MAX_LANGS) return;
    put([...value, { lang, level: lang === "ru" ? "native" : "A2" }]);
  };
  const patch = (lang: LangCode, s: Partial<LangSkill>) => put(value.map((x) => (x.lang === lang ? { ...x, ...s } : x)));
  const others = LANG_CODES.filter((l) => !used.has(l) && !QUICK.includes(l));
  const certSkill = certFor ? value.find((s) => s.lang === certFor) ?? null : null;

  return (
    <View style={{ gap: 22 }}>
      <Ask
        section="Языки"
        optional
        a="Другие "
        em="языки"
        hint="Немецкий, корейский, турецкий… Учтём в подборе: программы на языке страны откроются, если уровня хватает. Английский — через IELTS."
      />
      {value.map((s) => (
        <Animated.View key={s.lang} entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(150)} layout={LinearTransition}>
          <LangCard s={s} onPatch={(x) => patch(s.lang, x)} onRemove={() => put(value.filter((x) => x.lang !== s.lang))} onCert={() => setCertFor(s.lang)} />
        </Animated.View>
      ))}
      {value.length < MAX_LANGS && (
        <Animated.View layout={LinearTransition}>
          <Rise i={3} style={{ gap: 10 }}>
            <Txt v="small" color="muted">{value.length ? "Добавить ещё язык" : "Какие языки ты знаешь?"}</Txt>
            <View style={styles.wrap}>
              {QUICK.filter((l) => !used.has(l)).map((l) => (
                <Pill key={l} small label={cap(LANG_NAME[l])} a11y={`Добавить: ${LANG_NAME[l]}`} onPress={() => add(l)} trail={<QIcon name="plus" size={14} color={t.accent} />} />
              ))}
              {others.length > 0 && <Pill small label="Другой язык…" onPress={() => setLangSheet(true)} />}
            </View>
          </Rise>
        </Animated.View>
      )}

      <Sheet open={langSheet} onClose={() => setLangSheet(false)} title="Другой язык">
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8, paddingBottom: 8 }}>
          {others.map((l) => (
            <Option key={l} on={false} multi title={cap(LANG_NAME[l])} onPress={() => { add(l); setLangSheet(false); }} />
          ))}
        </ScrollView>
      </Sheet>

      <Sheet open={certSkill != null} onClose={() => setCertFor(null)} title={certSkill ? `Сертификат: ${LANG_NAME[certSkill.lang]}` : "Сертификат"}>
        {certSkill && (
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 14, paddingBottom: 8 }}>
            <Option on={!certSkill.cert} title="Нет сертификата" sub="Уровень — самооценка" onPress={() => { patch(certSkill.lang, { cert: null }); setCertFor(null); }} />
            {(LANG_TESTS[certSkill.lang] ?? []).map((test) => (
              <View key={test.id} style={{ gap: 8 }}>
                <Txt v="title">{test.name}</Txt>
                <View style={styles.wrap}>
                  {test.results.map((r) => {
                    const on = certSkill.cert?.test === test.id && certSkill.cert.result === r.label;
                    return (
                      <Pill
                        key={r.label}
                        small
                        on={on}
                        label={r.label}
                        a11y={`${test.name}: ${r.label}`}
                        onPress={() => { patch(certSkill.lang, { cert: { test: test.id, result: r.label }, level: r.cefr }); setCertFor(null); }}
                      />
                    );
                  })}
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </Sheet>
    </View>
  );
}

function LangCard({ s, onPatch, onRemove, onCert }: { s: LangSkill; onPatch: (x: Partial<LangSkill>) => void; onRemove: () => void; onCert: () => void }) {
  const tests = LANG_TESTS[s.lang] ?? [];
  const lvl = skillLevel(s);
  const cert = certName(s);
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Txt v="h3" style={{ flex: 1 }}>{cap(LANG_NAME[s.lang])}</Txt>
        <RoundBtn q="trash" size={44} label={`Убрать: ${LANG_NAME[s.lang]}`} onPress={onRemove} />
      </View>
      <View style={{ gap: 8 }}>
        <Txt v="small" color="muted">{s.cert ? "Уровень по сертификату" : "Уровень"}</Txt>
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {LEVELS.map((l) => (
            <Pill key={l} small on={lvl === l} disabled={Boolean(s.cert) && lvl !== l} label={l === "native" ? "Родной / свободный" : l} onPress={() => onPatch({ level: l })} />
          ))}
        </View>
      </View>
      {tests.length > 0 && <PickerRow icon="check" text={cert ?? "Сертификат: нет"} label={`Сертификат по языку: ${LANG_NAME[s.lang]}`} onPress={onCert} />}
      <Txt v="small" color="faint">
        {s.cert
          ? `По сертификату — примерно ${lvl}. Вуз смотрит на свой порог.`
          : lvl === "native"
            ? "Родной язык: сертификат обычно не нужен, но вуз может попросить подтверждение."
            : "Самооценка. Для поступления на этом языке понадобится сертификат."}
      </Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
