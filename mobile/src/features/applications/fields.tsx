import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useMemo, useState } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, LinearTransition, ZoomIn } from "react-native-reanimated";
import { rankNeed, type Answer, type FormField } from "@/lib/eventForms";
import { Sheet } from "~/features/events/Sheet";
import { tr, trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import type { PickSource } from "./api";
import { FileField, type ShownFile } from "./FileField";
import { AIcon } from "./icons";
import { Box, ChoiceRow, DocButton, ErrorLine, FieldLabel, OrgText, ToggleChip } from "./kit";

// Вопрос формы заявки по типу поля (lib/eventForms.ts): строка, длинный ответ, число, почта, телефон, Telegram, ссылка,
// дата, выбор одного (списком или большими кнопками), несколько, сетка, приоритет, галочка, файл, пояснение.

export type FileProps = { file: ShownFile | null; uploading: boolean; onPick: (s: PickSource) => void; onRemove?: () => void };

export function FieldView({ f, value, set, error, fileProps }: {
  f: FormField; value: Answer | undefined; set: (v: Answer) => void; error?: string; fileProps?: FileProps;
}) {
  const { t } = useTheme();
  const help = f.help && f.type !== "info" ? <OrgText v="small" color="muted">{f.help}</OrgText> : null;
  const doc = f.attachment?.url ? <DocButton a={f.attachment} /> : null;

  if (f.type === "info")
    return (
      <View style={[styles.info, { backgroundColor: t.infoBg, borderColor: t.line }]}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
          <View style={[styles.infoIcon, { backgroundColor: t.surface }]}><AIcon name="doc" size={17} color={t.accent} /></View>
          <OrgText v="title" style={{ flex: 1, paddingTop: 6 }}>{f.label}</OrgText>
        </View>
        {f.help ? <OrgText color="muted">{f.help}</OrgText> : null}
        {doc}
      </View>
    );

  if (f.type === "file")
    return (
      <View style={styles.q}>
        <FieldLabel f={f} />
        {help}
        {doc}
        {fileProps ? <FileField file={fileProps.file} uploading={fileProps.uploading} onPick={fileProps.onPick} onRemove={fileProps.onRemove} invalid={Boolean(error)} /> : null}
        <ErrorLine text={error} />
      </View>
    );

  if (f.type === "checkbox") {
    const on = value === true;
    return (
      <View style={styles.q}>
        <Press
          onPress={() => set(!on)}
          haptic="select"
          scale={0.98}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          accessibilityLabel={f.label}
          style={[styles.check, { backgroundColor: on ? t.infoBg : t.surface, borderColor: error ? t.bad : on ? t.accent : t.line }]}
        >
          <CheckMark on={on} />
          <View style={{ flex: 1 }}><FieldLabel f={f} /></View>
        </Press>
        {help}
        {doc}
        <ErrorLine text={error} />
      </View>
    );
  }

  return (
    <View style={styles.q}>
      <FieldLabel f={f} />
      {help}
      {doc}
      <Input f={f} value={value} set={set} invalid={Boolean(error)} />
      <ErrorLine text={error} />
    </View>
  );
}

function Input({ f, value, set, invalid }: { f: FormField; value: Answer | undefined; set: (v: Answer) => void; invalid: boolean }) {
  const s = typeof value === "string" ? value : "";
  const arr = Array.isArray(value) ? value : [];
  switch (f.type) {
    case "select":
      return f.display === "buttons" ? <BigButtons f={f} value={s} set={set} /> : (f.options ?? []).length > 6 ? <SelectSheet f={f} value={s} set={set} invalid={invalid} /> : <Radios f={f} value={s} set={set} />;
    case "multiselect":
      return <Multi f={f} value={arr} set={set} />;
    case "grid":
      return <Grid f={f} value={arr} set={set} invalid={invalid} />;
    case "rank":
      return <Rank f={f} value={arr} set={set} />;
    case "date":
      return <DateInput f={f} value={s} set={set} invalid={invalid} />;
    case "telegram":
      return (
        <Box
          value={s.replace(/^@/, "")}
          prefix="@"
          invalid={invalid}
          placeholder={f.placeholder ?? "username"}
          maxLength={40}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          onChangeText={(v) => { const u = v.trim().replace(/^@/, ""); set(u ? `@${u}` : ""); }}
          accessibilityLabel={f.label}
        />
      );
    case "textarea":
      return (
        <View style={{ gap: 6 }}>
          <Box value={s} multiline invalid={invalid} placeholder={f.placeholder ?? tr("Твой ответ")} maxLength={4000} onChangeText={set} accessibilityLabel={f.label} />
          {s.length > 3000 ? <Txt v="tiny" color="faint" style={{ alignSelf: "flex-end" }}>{`${s.length} из 4000`}</Txt> : null}
        </View>
      );
    default: {
      const kb = f.type === "email" ? "email-address" : f.type === "phone" ? "phone-pad" : f.type === "number" ? "numeric" : f.type === "url" ? "url" : "default";
      const plain = f.type === "email" || f.type === "url";
      return (
        <Box
          value={s}
          invalid={invalid}
          placeholder={f.placeholder ?? (f.type === "url" ? "https://" : f.type === "phone" ? "+998 90 123 45 67" : f.type === "email" ? "name@mail.com" : tr("Твой ответ"))}
          maxLength={300}
          keyboardType={kb}
          autoCapitalize={plain ? "none" : f.prefill === "name" ? "words" : "sentences"}
          autoCorrect={!plain && f.type !== "phone" && f.type !== "number"}
          autoComplete={f.prefill === "name" ? "name" : f.type === "phone" ? "tel" : f.type === "email" ? "email" : "off"}
          returnKeyType="done"
          onChangeText={set}
          accessibilityLabel={f.label}
        />
      );
    }
  }
}

function CheckMark({ on }: { on: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.box, { borderColor: on ? "transparent" : t.line2 }]}>
      {on && (
        <Animated.View entering={ZoomIn.springify().damping(13)} style={StyleSheet.absoluteFill}>
          <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, styles.boxFill]}>
            <AIcon name="check" size={17} color={t.onCta} width={3} />
          </LinearGradient>
        </Animated.View>
      )}
    </View>
  );
}

/** Выбор одного большими кнопками: «Есть команда» / «Участвую один». */
function BigButtons({ f, value, set }: { f: FormField; value: string; set: (v: Answer) => void }) {
  const { t } = useTheme();
  const opts = f.options ?? [];
  const two = opts.length === 2 || opts.length === 4;
  return (
    <View style={[styles.big, two && styles.bigTwo]} accessibilityRole="radiogroup">
      {opts.map((o) => {
        const on = value === o;
        return (
          <Press
            key={o}
            onPress={() => set(o)}
            haptic="select"
            scale={0.96}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={[styles.bigBtn, two && styles.bigBtnTwo, { borderColor: on ? "transparent" : t.line2, backgroundColor: t.surface }, on && { shadowColor: t.ctaGlow }, on && styles.glow]}
          >
            {on && <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 18 }]} />}
            <OrgText v="title" selectable={false} style={{ textAlign: "center", color: on ? t.onCta : t.ink }}>{o}</OrgText>
          </Press>
        );
      })}
    </View>
  );
}

function Radios({ f, value, set }: { f: FormField; value: string; set: (v: Answer) => void }) {
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup">
      {(f.options ?? []).map((o) => (
        <ChoiceRow key={o} title={o} on={value === o} onPress={() => set(value === o && !f.required ? "" : o)} />
      ))}
    </View>
  );
}

/** Длинный список — в листе снизу, с поиском. */
function SelectSheet({ f, value, set, invalid }: { f: FormField; value: string; set: (v: Answer) => void; invalid: boolean }) {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const opts = useMemo(() => f.options ?? [], [f.options]);
  const shown = useMemo(() => (q.trim() ? opts.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase())) : opts), [opts, q]);
  return (
    <>
      <Press
        onPress={() => { setQ(""); setOpen(true); }}
        haptic="select"
        scale={0.98}
        accessibilityRole="button"
        accessibilityLabel={value ? trf("#: #. Изменить", f.label, value) : trf("#: выбрать", f.label)}
        style={[styles.select, { backgroundColor: t.surface, borderColor: invalid ? t.bad : t.line2 }]}
      >
        {value ? <OrgText v="title" selectable={false} style={{ flex: 1, fontSize: 15.5 }}>{value}</OrgText> : <Txt v="title" color="faint" style={{ flex: 1, fontSize: 15.5 }}>Выбери…</Txt>}
        <AIcon name="chevronDown" size={20} color={t.muted} />
      </Press>
      <Sheet open={open} onClose={() => setOpen(false)} title={f.label}>
        {opts.length > 10 && (
          <View style={[styles.search, { backgroundColor: t.fill, borderColor: t.line2 }]}>
            <AIcon name="search" size={18} color={t.faint} />
            <TextInput value={q} onChangeText={setQ} placeholder={tr("Поиск")} placeholderTextColor={t.faint} style={[styles.searchInput, { color: t.ink }]} selectionColor={t.accent} />
          </View>
        )}
        <View style={{ gap: 8 }}>
          {shown.map((o) => (
            <ChoiceRow key={o} title={o} on={value === o} onPress={() => { set(value === o && !f.required ? "" : o); setTimeout(() => setOpen(false), 160); }} />
          ))}
          {!shown.length && <Txt v="small" color="faint">Ничего не нашлось</Txt>}
        </View>
      </Sheet>
    </>
  );
}

const longOpts = (f: FormField) => (f.options ?? []).some((o) => o.length > 26);

function Multi({ f, value, set }: { f: FormField; value: string[]; set: (v: Answer) => void }) {
  const toggle = (o: string) => set(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  if (longOpts(f))
    return <View style={{ gap: 8 }}>{(f.options ?? []).map((o) => <ChoiceRow key={o} multi title={o} on={value.includes(o)} onPress={() => toggle(o)} />)}</View>;
  return <View style={styles.chips}>{(f.options ?? []).map((o) => <ToggleChip key={o} label={o} on={value.includes(o)} onPress={() => toggle(o)} />)}</View>;
}

/**
 * Сетка: строки (например приоритеты 1–6), в каждой — один вариант. На телефоне — блоками, не таблицей.
 * «Один в столбце»: вариант, уже выбранный в другой строке, подписан номером той строки; нажатие переносит его сюда.
 */
function Grid({ f, value, set, invalid }: { f: FormField; value: string[]; set: (v: Answer) => void; invalid: boolean }) {
  const { t } = useTheme();
  const rows = f.rows ?? [];
  const opts = f.options ?? [];
  const cur = rows.map((_, i) => value[i] ?? "");
  const filled = cur.filter(Boolean).length;
  const pick = (i: number, o: string) =>
    set(rows.map((_, k) => (k === i ? (cur[k] === o ? "" : o) : f.oneColumn && cur[k] === o ? "" : cur[k])));
  const long = longOpts(f);
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.gridHead}>
        <Txt v="tiny" color="faint" style={{ flex: 1 }}>{f.oneColumn ? "В каждой строке — один вариант, каждый вариант — только в одной строке." : "В каждой строке — один вариант."}</Txt>
        <Txt v="tiny" color={filled === rows.length ? "accent" : "faint"}>{`${filled} из ${rows.length}`}</Txt>
      </View>
      {rows.map((r, i) => (
        <Animated.View key={i} layout={LinearTransition.duration(200)} style={[styles.gridRow, { backgroundColor: t.surface, borderColor: invalid && !cur[i] && f.required ? t.bad : cur[i] ? t.accent : t.line }]} accessibilityRole="radiogroup" accessibilityLabel={r}>
          <View style={styles.gridRowHead}>
            <View style={[styles.rowNum, { backgroundColor: cur[i] ? t.blue : t.fill }]}>
              <Txt v="tiny" style={{ color: cur[i] ? "#fff" : t.muted }}>{i + 1}</Txt>
            </View>
            <OrgText v="title" style={{ flex: 1, fontSize: 15 }}>{r}</OrgText>
          </View>
          {long ? (
            <View style={{ gap: 6 }}>
              {opts.map((o) => {
                const at = cur.findIndex((x, k) => k !== i && x === o);
                return <ChoiceRow key={o} title={o} on={cur[i] === o} dim={Boolean(f.oneColumn) && at >= 0} badge={f.oneColumn && at >= 0 ? <Corner n={at + 1} /> : undefined} onPress={() => pick(i, o)} />;
              })}
            </View>
          ) : (
            <View style={styles.chips}>
              {opts.map((o) => {
                const at = cur.findIndex((x, k) => k !== i && x === o);
                return <ToggleChip key={o} label={o} on={cur[i] === o} dim={Boolean(f.oneColumn) && at >= 0} corner={f.oneColumn && at >= 0 ? String(at + 1) : undefined} onPress={() => pick(i, o)} />;
              })}
            </View>
          )}
        </Animated.View>
      ))}
    </View>
  );
}

function Corner({ n }: { n: number }) {
  const { t } = useTheme();
  return (
    <View style={[styles.cornerBig, { backgroundColor: t.fill, borderColor: t.line2 }]} accessibilityLabel={trf("выбран в строке #", n)}>
      <Txt v="tiny" color="muted">{n}</Txt>
    </View>
  );
}

/** Приоритет: варианты нажимают по порядку — у варианта появляется номер места; повторное нажатие убирает его. */
function Rank({ f, value, set }: { f: FormField; value: string[]; set: (v: Answer) => void }) {
  const { t } = useTheme();
  const opts = f.options ?? [];
  const need = rankNeed(f);
  const toggle = (o: string) => set(value.includes(o) ? value.filter((x) => x !== o) : value.length < need ? [...value, o] : value);
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.gridHead}>
        <Txt v="tiny" color="faint" style={{ flex: 1 }}>
          {need < opts.length ? `Нажимай по порядку, начиная с самого желанного. Выбери ${need}.` : "Нажимай по порядку, начиная с самого желанного. Нажми ещё раз, чтобы убрать."}
        </Txt>
        <Txt v="tiny" color={value.length === need ? "accent" : "faint"}>{`${value.length} из ${need}`}</Txt>
      </View>
      {opts.map((o) => {
        const pos = value.indexOf(o);
        const full = pos < 0 && value.length >= need;
        return (
          <Press
            key={o}
            onPress={() => toggle(o)}
            disabled={full}
            haptic="select"
            scale={0.98}
            accessibilityRole="button"
            accessibilityState={{ selected: pos >= 0, disabled: full }}
            accessibilityLabel={pos >= 0 ? trf("#, место #. Нажми, чтобы убрать", o, pos + 1) : o}
            style={[styles.rank, { backgroundColor: pos >= 0 ? t.infoBg : t.surface, borderColor: pos >= 0 ? t.accent : t.line }, full && { opacity: 0.4 }]}
          >
            <View style={[styles.rankNum, { borderColor: pos >= 0 ? "transparent" : t.line2 }]}>
              {pos >= 0 && (
                <Animated.View key={pos} entering={ZoomIn.springify().damping(12)} style={StyleSheet.absoluteFill}>
                  <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, styles.rankFill]}>
                    <Txt v="title" style={{ color: t.onCta, fontFamily: FONT.heavy }}>{pos + 1}</Txt>
                  </LinearGradient>
                </Animated.View>
              )}
            </View>
            <OrgText v="title" selectable={false} style={{ flex: 1, fontSize: 15 }}>{o}</OrgText>
          </Press>
        );
      })}
      {value.length > 0 && (
        <Animated.View entering={FadeIn.duration(160)}>
          <Press onPress={() => set([])} haptic="select" style={styles.reset} accessibilityRole="button">
            <AIcon name="reset" size={16} color={t.accent} />
            <Txt v="small" color="accent">Сбросить порядок</Txt>
          </Press>
        </Animated.View>
      )}
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function fromIso(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return Number.isNaN(d.getTime()) ? null : d;
}
const human = (d: Date) => fmtDate(d, { day: "numeric", month: "long", year: "numeric" });

/** Дата: системный календарь (Material 3 на Android), значение — ГГГГ-ММ-ДД, как у сайта. */
function DateInput({ f, value, set, invalid }: { f: FormField; value: string; set: (v: Answer) => void; invalid: boolean }) {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  const cur = fromIso(value);
  const [temp, setTemp] = useState<Date>(cur ?? new Date());
  const android = Platform.OS === "android";
  return (
    <View style={{ gap: 8 }}>
      <Press
        onPress={() => { setTemp(cur ?? new Date()); setOpen(true); }}
        haptic="select"
        scale={0.98}
        accessibilityRole="button"
        accessibilityLabel={cur ? trf("#: #. Изменить", f.label, human(cur)) : trf("#: выбрать дату", f.label)}
        style={[styles.select, { backgroundColor: t.surface, borderColor: invalid ? t.bad : t.line2 }]}
      >
        <AIcon name="calendar" size={20} color={cur ? t.accent : t.faint} />
        {cur ? <Txt v="title" noTranslate style={{ flex: 1, fontSize: 15.5 }}>{human(cur)}</Txt> : <Txt v="title" color="faint" style={{ flex: 1, fontSize: 15.5 }}>Выбери дату</Txt>}
        {cur && !f.required ? (
          <Press onPress={() => set("")} haptic="select" hitSlop={8} accessibilityLabel={tr("Очистить дату")} style={styles.clear}>
            <AIcon name="close" size={16} color={t.muted} />
          </Press>
        ) : null}
      </Press>
      {open && android ? (
        <DateTimePicker
          value={temp}
          mode="date"
          presentation="dialog"
          style={styles.dialog}
          accentColor={t.blue}
          themeVariant={t.dark ? "dark" : "light"}
          positiveButton={{ label: tr("Готово") }}
          onValueChange={(_e, d) => { setOpen(false); set(toIso(d)); }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
      {!android ? (
        <Sheet open={open} onClose={() => setOpen(false)} title={f.label}>
          <DateTimePicker value={temp} mode="date" display="inline" accentColor={t.blue} themeVariant={t.dark ? "dark" : "light"} onValueChange={(_e, d) => setTemp(d)} />
          <Button title="Готово" onPress={() => { set(toIso(temp)); setOpen(false); }} />
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  q: { gap: 10 },
  dialog: { position: "absolute", width: 0, height: 0 },
  info: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 10 },
  infoIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  check: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, borderRadius: 18, borderWidth: 1.5, padding: 14 },
  box: { width: 28, height: 28, borderRadius: 9, borderWidth: 2 },
  boxFill: { borderRadius: 9, alignItems: "center", justifyContent: "center", margin: -2 },
  big: { gap: 10 },
  bigTwo: { flexDirection: "row", flexWrap: "wrap" },
  bigBtn: { minHeight: 64, borderRadius: 18, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, paddingVertical: 12 },
  bigBtnTwo: { flexBasis: "47%", flexGrow: 1 },
  glow: { shadowOffset: { width: 0, height: 8 }, shadowOpacity: 1, shadowRadius: 14, elevation: 6 },
  select: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14 },
  clear: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, minHeight: 48 },
  searchInput: { flex: 1, fontFamily: FONT.regular, fontSize: 15, minHeight: 44 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gridHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  gridRow: { borderRadius: 18, borderWidth: 1.5, padding: 12, gap: 10 },
  gridRowHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowNum: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  cornerBig: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  rank: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 10 },
  rankNum: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderStyle: "dashed" },
  rankFill: { borderRadius: 17, alignItems: "center", justifyContent: "center", margin: -2 },
  reset: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 40, paddingRight: 8 },
});
