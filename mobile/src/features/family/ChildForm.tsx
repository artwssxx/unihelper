import * as Haptics from "expo-haptics";
import { usePreventRemove } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ALL_COUNTRIES, POPULAR_COUNTRIES } from "@/lib/countries";
import { CHILD_EMPTY, childFormError, childProfile } from "@/lib/familyForm";
import { ru } from "@/lib/i18n/ru";
import { parseDecimal, typingDecimal } from "@/lib/num";
import { MAJORS, MAX_MAJORS, profileMajors } from "@/lib/profileConst";
import type { AchievementLevel, CountryCode, Major, Profile } from "@/lib/types";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Segmented } from "~/ui/Segmented";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { cname, norm } from "~/features/quiz/countryNames";
import { Pill, Sheet, Slider } from "~/features/quiz/kit";
import { Glyph } from "~/features/profile/glyphs";
import { Input } from "~/features/profile/Input";
import { Notice, Title, TopBar, back } from "~/features/profile/kit";
import { addChild } from "./api";
import { putInvite } from "./model";

// Родитель регистрирует ребёнка — как ChildForm сайта: имя, город, класс, средний балл, тесты, страны, направления,
// лучшее достижение, бюджет, достижения. Ребёнку уйдёт ссылка-приглашение; после его входа родитель увидит прогресс.

const GRADES = [8, 9, 10, 11, 12, 13];
const LEVELS: { v: AchievementLevel; label: string }[] = [
  { v: "none", label: "Пока нет" }, { v: "school", label: "Школа" }, { v: "city", label: "Город / область" }, { v: "national", label: "Республика" }, { v: "international", label: "Международный" },
];
const CITIES = ["Ташкент", "Самарканд", "Бухара", "Андижан", "Наманган", "Фергана"];
const gradeLabel = (g: number) => (g <= 11 ? `${g} класс` : `${g - 11} курс`);
const money = (n: number) => `$${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${n >= 60000 ? "+" : ""}`;

export function ChildFormScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [p, setP] = useState<Profile>(CHILD_EMPTY);
  const [raw, setRaw] = useState({ gpa: "", ielts: "", sat: "" });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [countries, setCountries] = useState(false);
  const [lock, setLock] = useState(false);
  const set = (patch: Partial<Profile>) => setP((x) => ({ ...x, ...patch }));
  const problem = childFormError(name, p);
  const dirty = Boolean(name.trim() || p.city.trim() || p.gpa != null || p.targetCountries.length);

  usePreventRemove(dirty && !leaving, ({ repeat }) => {
    Alert.alert(tr("Выйти без сохранения?"), tr("Анкета ребёнка не сохранится."), [
      { text: tr("Остаться"), style: "cancel" },
      { text: tr("Выйти"), style: "destructive", onPress: () => { setLeaving(true); repeat(); } },
    ]);
  });

  const num = (key: "gpa" | "ielts" | "sat", v: string, int = false) => {
    if (!typingDecimal(v) || (int && /[.,]/.test(v))) return;
    setRaw((r) => ({ ...r, [key]: v }));
    set({ [key]: parseDecimal(v) } as Partial<Profile>);
  };
  const majors = profileMajors(p);
  const toggleMajor = (m: Major) => {
    const on = majors.includes(m);
    if (on && majors.length === 1) return;
    if (!on && majors.length >= MAX_MAJORS) return;
    const next = on ? majors.filter((x) => x !== m) : [...majors, m];
    set({ major: next[0], majors: next });
  };
  const toggleCountry = (c: CountryCode) => set({ targetCountries: p.targetCountries.includes(c) ? p.targetCountries.filter((x) => x !== c) : [...p.targetCountries, c].slice(0, 12) });
  const extra = p.targetCountries.filter((c) => !POPULAR_COUNTRIES.includes(c));

  async function submit() {
    setTried(true);
    if (problem || busy) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); return; }
    setBusy(true);
    setErr(null);
    const r = await addChild({ mode: "new", name: name.trim(), profile: childProfile(p) });
    setBusy(false);
    if (!r.ok) { setErr(r.message ?? tr("Не получилось. Попробуйте ещё раз.")); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); return; }
    if (r.inviteUrl) putInvite(r.inviteUrl);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setLeaving(true);
    setTimeout(() => back("/parent"), 0);
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <ScrollView scrollEnabled={!lock} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: 28, paddingHorizontal: 18, gap: 16 }}>
        <TopBar label="Отмена" />
        <Title eyebrow="Кабинет родителя" a="Регистрация " em="ребёнка" lead="Короткая анкета за ребёнка: сразу увидите силу профиля и подходящие вузы, а ребёнок получит ссылку для входа." />

        <Card style={{ gap: 14 }}>
          <Input label={tr("Имя ребёнка")} value={name} onChangeText={setName} placeholder={tr("Например: Азиз")} maxLength={60} autoCapitalize="words" invalid={tried && !name.trim()} />
          <Input label={tr("Город")} value={p.city} onChangeText={(v) => set({ city: v })} placeholder={tr("Ташкент")} maxLength={60} autoCapitalize="words" invalid={tried && !p.city.trim()} />
          <View style={styles.wrap}>{CITIES.map((c) => <Pill key={c} small on={p.city.trim() === c} label={c} onPress={() => set({ city: c })} />)}</View>
        </Card>

        <Card style={{ gap: 12 }}>
          <Txt v="small" color="muted">Класс или курс</Txt>
          <View style={styles.wrap}>{GRADES.map((g) => <Pill key={g} small on={p.grade === g} label={gradeLabel(g)} onPress={() => set({ grade: g })} />)}</View>
          <Txt v="small" color="muted" style={{ marginTop: 4 }}>Средний балл</Txt>
          <Segmented items={[{ key: "5", label: "Шкала 1–5" }, { key: "100", label: "Шкала 0–100" }]} value={String(p.gpaScale) as "5" | "100"} onChange={(k) => { const s = k === "100" ? 100 : 5; if (s !== p.gpaScale) { set({ gpaScale: s, gpa: null }); setRaw((r) => ({ ...r, gpa: "" })); } }} />
          <View style={styles.row3}>
            <View style={{ flex: 1 }}><Input label={trf("GPA из #", p.gpaScale)} value={raw.gpa} onChangeText={(v) => num("gpa", v)} keyboardType="decimal-pad" placeholder={p.gpaScale === 5 ? "4,6" : "88"} maxLength={5} invalid={tried && (p.gpa == null || p.gpa <= 0 || p.gpa > p.gpaScale)} /></View>
            <View style={{ flex: 1 }}><Input label="IELTS" value={raw.ielts} onChangeText={(v) => num("ielts", v)} keyboardType="decimal-pad" placeholder={tr("нет")} maxLength={3} /></View>
            <View style={{ flex: 1 }}><Input label="SAT" value={raw.sat} onChangeText={(v) => num("sat", v, true)} keyboardType="number-pad" placeholder={tr("нет")} maxLength={4} /></View>
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <Txt v="title">Куда хочет поступать</Txt>
          <View style={styles.wrap}>
            {POPULAR_COUNTRIES.map((c) => <Pill key={c} small on={p.targetCountries.includes(c)} label={cname(c)} onPress={() => toggleCountry(c)} />)}
            {extra.map((c) => <Pill key={c} small on label={cname(c)} onPress={() => toggleCountry(c)} />)}
            <Pill small label={tr("Другая страна…")} onPress={() => setCountries(true)} trail={<Glyph name="plus" size={14} color={t.accent} />} />
          </View>
          {tried && !p.targetCountries.length ? <Txt v="tiny" style={{ color: t.bad }}>Выберите хотя бы одну страну.</Txt> : null}
        </Card>

        <Card style={{ gap: 12 }}>
          <Txt v="title">Направления</Txt>
          <Txt v="tiny" color="faint">{trf("До # — первое станет основным.", MAX_MAJORS)}</Txt>
          <View style={styles.wrap}>{MAJORS.map((m) => <Pill key={m} small on={majors.includes(m)} label={ru.majors[m]} onPress={() => toggleMajor(m)} />)}</View>
        </Card>

        <Card style={{ gap: 12 }}>
          <Txt v="title">Лучшее достижение</Txt>
          <View style={styles.wrap}>{LEVELS.map((l) => <Pill key={l.v} small on={p.bestAchievementLevel === l.v} label={l.label} onPress={() => set({ bestAchievementLevel: l.v })} />)}</View>
          <Txt v="title" style={{ marginTop: 6 }}>{trf("Бюджет семьи в год без гранта: #", money(p.budgetUsd))}</Txt>
          <Slider value={p.budgetUsd} min={0} max={60000} step={500} onChange={(v) => set({ budgetUsd: v })} label={tr("Бюджет семьи в год")} valueText={money(p.budgetUsd)} onActive={setLock} />
          <Input
            label={tr("Достижения и занятия (по желанию)")}
            value={p.achievementsText}
            onChangeText={(v) => set({ achievementsText: v })}
            placeholder={tr("Олимпиады, кружки, волонтёрство, проекты…")}
            multiline
            maxLength={2000}
          />
        </Card>

        {tried && problem ? <Notice tone="warn" text={problem} /> : null}
        {err ? <Notice tone="bad" text={err} /> : null}
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: ins.bottom + 12, borderTopColor: t.line, backgroundColor: t.bg }]}>
        <Button title={busy ? "Создаём…" : "Зарегистрировать и получить ссылку"} onPress={() => void submit()} loading={busy} icon={<Glyph name="link" size={18} color={t.onCta} />} />
      </View>
      <CountrySheet open={countries} onClose={() => setCountries(false)} value={p.targetCountries} onToggle={toggleCountry} />
    </KeyboardAvoidingView>
  );
}

function CountrySheet({ open, onClose, value, onToggle }: { open: boolean; onClose: () => void; value: CountryCode[]; onToggle: (c: CountryCode) => void }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = norm(q);
    return [...ALL_COUNTRIES].map((c) => ({ c, n: cname(c) })).filter((x) => !s || norm(x.n).includes(s)).sort((a, b) => (norm(a.n) < norm(b.n) ? -1 : 1));
  }, [q]);
  return (
    <Sheet open={open} onClose={onClose} title="Страны" tall>
      <View style={{ paddingHorizontal: 18, paddingBottom: 10 }}>
        <Input value={q} onChangeText={setQ} placeholder={tr("Поиск страны")} autoCorrect={false} accessibilityLabel={tr("Поиск страны")} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(x) => x.c}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 18, gap: 8, paddingBottom: 12 }}
        renderItem={({ item }) => <Pill small on={value.includes(item.c)} label={item.n} onPress={() => onToggle(item.c)} />}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row3: { flexDirection: "row", gap: 8 },
  bar: { paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1 },
});
