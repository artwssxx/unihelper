import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, Switch, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ALL_COUNTRIES, POPULAR_COUNTRIES, countryName } from "@/lib/countries";
import { costMetaOf, programCost } from "@/lib/costs";
import { t as RU } from "@/lib/i18n/ru";
import { MAJORS } from "@/lib/profileConst";
import type { Major, Program } from "@/lib/types";
import { emptyCustom } from "@/lib/uniList";
import { programFromProfile } from "@/lib/uniProfile";
import { tr, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { loadUniProfileRetry } from "./api";
import { Glyph } from "./glyphs";
import { ChipBtn, Empty, Mono, Note, SearchBox, Sheet, SmallBtn, TopBar } from "./kit";
import { alertCustomLimit, alertNotSaved, saveCustomUni, useUnis } from "./model";

// Свой вуз вручную или правка своего (как components/programs/AddUniversity.tsx): данные можно подтянуть из общей базы
// («Обновить данные»), цифры, которые ученик вписал сам, помечаются «введено тобой»; неизвестное — «нет данных».
// Ручная форма нужна, только если данных о вузе нет: обычно вуз добавляют из «Все вузы мира» в одно нажатие.

const num = (s: string): number | null => {
  const v = Number(s.replace(",", ".").replace(/\s/g, ""));
  return s.trim() === "" || !Number.isFinite(v) ? null : v;
};
const str = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "" : String(v).replace(".", ","));

export function AddForm({ id, name, country, web }: { id?: string; name?: string; country?: string; web?: string }) {
  const u = useUnis();
  const initial = useMemo(() => (id ? u.customUnis.find((x) => x.id === id) ?? null : null), [id, u.customUnis]);
  // Новый вуз создаём один раз (у него случайный id): иначе форма начиналась бы заново при каждом обновлении данных.
  const [fresh] = useState(() => emptyCustom(name?.trim() || "", (country || "UZ").toUpperCase(), web || null, u.profile?.major ?? "cs"));
  if (id && !initial) {
    return (
      <Shell title="Свой вуз">
        {u.me ? <Empty icon="building" title="Вуз не найден" text="Возможно, его уже удалили." /> : <ActivityIndicator />}
      </Shell>
    );
  }
  const start = initial ?? fresh;
  return <Form key={start.id} initial={start} editing={Boolean(initial)} />;
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }} showsVerticalScrollIndicator={false}>
          <TopBar />
          <Txt v="h1">{title}</Txt>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Form({ initial, editing }: { initial: Program; editing: boolean }) {
  const { t } = useTheme();
  const u = useUnis();
  const [p, setP] = useState<Program>(initial);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<string | null>(null);
  const [countryOpen, setCountryOpen] = useState(false);
  const set = (patch: Partial<Program>) => setP((x) => ({ ...x, ...patch }));
  const meta = costMetaOf(p);
  // Проживание по стране (официальное) — подсказкой, поле остаётся пустым.
  const countryLiving = programCost(p).living;
  const major: Major = u.profile?.major ?? "cs";

  /** Ученик ввёл сумму сам — это его цифра («введено тобой»); стёр — «нет данных». */
  const setCost = (part: "tuition" | "living", v: string) => {
    const n = num(v);
    const origin = n != null ? "user" : "unknown";
    setP((x) => {
      const m = costMetaOf(x);
      return part === "tuition"
        ? { ...x, tuitionUsd: n != null ? Math.max(0, n) : NaN, costMeta: { ...m, tuition: origin, tuitionSource: null } }
        : { ...x, livingUsd: n != null ? Math.max(0, n) : 0, costMeta: { ...m, living: origin } };
    });
  };

  /** Подтянуть данные вуза из общей базы UniHelper (ИИ собирает один раз для всех). */
  async function autoFill() {
    if (!p.university.trim()) return;
    setBusy(true);
    setMsg(null);
    const ref = { name: p.university.trim(), country: p.country, web: p.url };
    const r = await loadUniProfileRetry(ref);
    setBusy(false);
    if ("error" in r) return setMsg("Данных об этом вузе пока нет — заполни главное по официальному сайту: стоимость и требования.");
    const filled = programFromProfile(ref, r.profile, major);
    setConfidence(r.profile.confidence);
    setP({ ...filled, id: p.id, name: p.name || filled.name, tuitionUsd: filled.costMeta?.tuition === "unknown" ? NaN : filled.tuitionUsd });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  // Плата за обучение не обязательна: лучше «нет данных», чем выдуманная сумма.
  const valid = Boolean(p.university.trim() && /^[A-Z]{2}$/.test(p.country) && (!Number.isFinite(p.tuitionUsd) || p.tuitionUsd >= 0));

  async function save() {
    if (!valid || !u.lists) return;
    setSaving(true);
    const r = await saveCustomUni(u.lists, { ...p, university: p.university.trim(), city: p.city.trim() }, u.limits);
    setSaving(false);
    if ("limit" in r) return alertCustomLimit(u.limits);
    if ("error" in r) return alertNotSaved();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const note = r.note === "dup" ? "Этот вуз уже был в твоих вузах — обновили его данные, второй копии нет." : r.note === "updated" ? "Вуз обновлён, оценка пересчитана." : "Вуз добавлен и оценён по твоему профилю.";
    router.navigate({ pathname: "/programs", params: { tab: "custom", note, at: String(Date.now()) } } as unknown as Href);
  }

  const majorKey = Array.isArray(p.majors) ? p.majors[0] : "any";

  return (
    <Shell title={editing ? "Изменить свой вуз" : "Добавить свой вуз"}>
      <Animated.View entering={FadeInDown.duration(380)}>
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Mono name={p.university || "?"} country={p.country} />
            <View style={{ flex: 1 }}>
              <Txt v="title" noTranslate numberOfLines={2}>{p.university || tr("Название вуза")}</Txt>
              <Txt v="tiny" color="faint">{countryName(p.country) || p.country}{p.url ? <Txt v="tiny" color="faint" noTranslate>{` · ${p.url.replace(/^https?:\/\//, "")}`}</Txt> : null}</Txt>
            </View>
          </View>
          <SmallBtn
            title={busy ? "Собираем данные…" : "Обновить данные из базы UniHelper"}
            icon={busy ? <ActivityIndicator size="small" color={t.accent} /> : <Glyph name="refresh" size={16} color={t.ink} />}
            disabled={busy || !p.university.trim()}
            onPress={() => void autoFill()}
          />
        </Card>
      </Animated.View>
      {p.aiDraft ? (
        <Note tone="orange" icon="sparkle">
          {`Данные собраны ИИ${confidence ? ` (уверенность: ${confidence === "high" ? "высокая" : confidence === "medium" ? "средняя" : "низкая"})` : ""} и не проверены экспертом. Можно сохранить как есть или поправить цифры по официальному сайту.`}
        </Note>
      ) : null}
      {msg ? <Note icon="info">{msg}</Note> : null}

      <Card style={{ gap: 14 }}>
        {!editing ? <Field label="Название вуза"><Input value={p.university} onChange={(v) => set({ university: v })} placeholder={tr("Например: Kyoto University")} /></Field> : null}
        <Field label="Страна">
          <SmallBtn title={`${countryName(p.country) || p.country} (${p.country})`} icon={<Glyph name="chevD" size={16} color={t.ink} />} onPress={() => setCountryOpen(true)} style={{ flexGrow: 0, alignSelf: "flex-start" }} />
        </Field>
        <Field label="Город"><Input value={p.city} onChange={(v) => set({ city: v })} placeholder={tr("нет данных")} /></Field>
        <Field label="Программа"><Input value={p.name} onChange={(v) => set({ name: v })} placeholder={tr("Бакалавриат")} /></Field>
        <Field label="Специальность">
          <View style={styles.wrap}>
            <ChipBtn label="любая" on={majorKey === "any"} onPress={() => set({ majors: "any" })} />
            {MAJORS.map((m) => <ChipBtn key={m} label={RU.majors[m]} on={majorKey === m} onPress={() => set({ majors: [m] })} />)}
          </View>
        </Field>
      </Card>

      <Card style={{ gap: 14 }}>
        <Txt v="h3">Стоимость в год</Txt>
        <Field label="Плата за обучение, $ в год" hint={meta.tuition !== "unknown" && meta.tuition !== "user" ? `сейчас: ${meta.tuition === "official" ? "официальные данные" : "оценка ИИ, не проверено"}` : undefined}>
          <Input value={Number.isFinite(p.tuitionUsd) && meta.tuition !== "unknown" ? str(p.tuitionUsd) : ""} onChange={(v) => setCost("tuition", v)} placeholder={tr("нет данных — впиши с сайта вуза")} numeric />
        </Field>
        <Field label="Проживание в стране, $ в год">
          <Input
            value={meta.living === "unknown" || (meta.living !== "user" && countryLiving.origin === "official") ? "" : str(p.livingUsd)}
            onChange={(v) => setCost("living", v)}
            placeholder={countryLiving.origin === "official" && countryLiving.usd != null ? `по данным страны ≈ $${countryLiving.usd.toLocaleString("ru-RU")}` : "нет данных"}
            numeric
          />
        </Field>
        <Field label="Финансирование">
          <View style={styles.wrap}>
            {([["none", "нет / неизвестно"], ["partial", "частичное"], ["full", "полное"]] as const).map(([k, l]) => (
              <ChipBtn key={k} label={l} on={p.funding.type === k} onPress={() => set({ funding: { ...p.funding, type: k, basis: k === "none" ? "none" : p.funding.basis === "none" ? "merit" : p.funding.basis }, isFullGrant: k === "full" })} />
            ))}
          </View>
        </Field>
      </Card>

      <Card style={{ gap: 14 }}>
        <Txt v="h3">Требования</Txt>
        <View style={styles.two}>
          <Field label="Мин. IELTS" flex><Input value={str(p.requirements.minIelts)} onChange={(v) => set({ requirements: { ...p.requirements, minIelts: num(v) } })} placeholder={tr("нет данных")} numeric /></Field>
          <Field label="Доля принятых, %" flex><Input value={p.acceptanceRate == null ? "" : String(Math.round(p.acceptanceRate * 100))} onChange={(v) => { const n = num(v); set({ acceptanceRate: n == null ? null : Math.min(100, Math.max(0, n)) / 100 }); }} placeholder={tr("нет данных")} numeric /></Field>
        </View>
        <View style={styles.two}>
          <Field label="Типичный IELTS" flex><Input value={str(p.typical.ielts)} onChange={(v) => set({ typical: { ...p.typical, ielts: num(v) } })} placeholder={tr("нет данных")} numeric /></Field>
          <Field label="Типичный GPA (из 100)" flex><Input value={str(p.typical.gpa100)} onChange={(v) => set({ typical: { ...p.typical, gpa100: num(v) } })} placeholder={tr("нет данных")} numeric /></Field>
        </View>
        <View style={[styles.switchRow, { borderColor: t.line2 }]}>
          <Txt v="small" style={{ flex: 1 }}>SAT обязателен</Txt>
          <Switch value={p.requirements.satRequired} onValueChange={(v) => set({ requirements: { ...p.requirements, satRequired: v } })} trackColor={{ true: t.blue, false: t.fill }} thumbColor="#fff" />
        </View>
        <Field label="Сроки и примечания"><Input value={p.deadlineNote} onChange={(v) => set({ deadlineNote: v.slice(0, 290) })} placeholder={tr("уточни сроки на сайте вуза")} multiline /></Field>
      </Card>

      <View style={{ gap: 10 }}>
        <Button title={saving ? "Сохраняем…" : "Сохранить и оценить"} loading={saving} disabled={!valid || !u.lists} onPress={() => void save()} />
        <Button title="Отмена" kind="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace("/programs" as Href))} />
        <Txt v="tiny" color="faint">Оценку поставит код подбора по этим данным. Свои вузы не проверены экспертом — сверяй цифры на официальном сайте.</Txt>
      </View>
      <CountrySheet open={countryOpen} onClose={() => setCountryOpen(false)} value={p.country} onPick={(c) => { set({ country: c, isLocal: c === "UZ" }); setCountryOpen(false); }} />
    </Shell>
  );
}

function Field({ label, hint, children, flex }: { label: string; hint?: string; children: ReactNode; flex?: boolean }) {
  return (
    <View style={[{ gap: 6 }, flex && { flex: 1 }]}>
      <Txt v="small" color="muted">{label}</Txt>
      {children}
      {hint ? <Txt v="tiny" color="faint">{hint}</Txt> : null}
    </View>
  );
}

function Input({ value, onChange, placeholder, numeric, multiline }: { value: string; onChange: (v: string) => void; placeholder?: string; numeric?: boolean; multiline?: boolean }) {
  const { t } = useTheme();
  useLang();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder ? tr(placeholder) : undefined}
      placeholderTextColor={t.faint}
      keyboardType={numeric ? "decimal-pad" : "default"}
      multiline={multiline}
      style={[styles.input, { borderColor: t.line2, backgroundColor: t.fill, color: t.ink }, multiline && { minHeight: 76, textAlignVertical: "top", paddingTop: 12 }]}
    />
  );
}

function CountrySheet({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: string; onPick: (c: string) => void }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const all = [...POPULAR_COUNTRIES, ...ALL_COUNTRIES.filter((c) => !POPULAR_COUNTRIES.includes(c))];
    return s ? all.filter((c) => countryName(c).toLowerCase().includes(s) || c.toLowerCase() === s) : all;
  }, [q]);
  return (
    <Sheet open={open} onClose={onClose} title="Страна">
      <SearchBox value={q} onChange={setQ} placeholder={tr("Найти страну")} />
      <View style={styles.wrap}>
        {list.map((c) => <ChipBtn key={c} label={countryName(c) || c} on={value === c} onPress={() => onPick(c)} />)}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  two: { flexDirection: "row", gap: 12 },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontFamily: FONT.semi, fontSize: 15 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 52 },
});
