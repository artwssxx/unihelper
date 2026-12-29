import * as Haptics from "expo-haptics";
import { router, usePreventRemove } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View, type TextInputInstance } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SCALES, SUBJECT_CHOICES, draftCheck, draftFromGrades, gradeChange, saveGradesDraft, type DraftItem, type GradesDraft } from "@/lib/gradesEdit";
import { subjectKey, to100, type GradeScale } from "@/lib/grades";
import { parseDecimal, typingDecimal } from "@/lib/num";
import type { Profile } from "@/lib/types";
import { tr, trf } from "~/i18n";
import { saveData, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Sheet } from "~/features/quiz/kit";
import { clearDraft, peekDraft } from "~/features/school/ConnectSheet";
import { Glyph } from "./glyphs";
import { Check, Notice, Small, Title, TopBar, back } from "./kit";

// Правка оценок по предметам — как Editor в GradesCard сайта: шкала, предмет, оценка, «спец», убрать/добавить,
// после импорта — обновить класс. Сохраняется в аккаунт целиком (оценки, класс, дневник из eMaktab/EMIS).

type Row = DraftItem & { rid: number };
let seq = 0;
const withIds = (items: DraftItem[]): Row[] => items.map((i) => ({ ...i, rid: ++seq }));
const gradeLabel = (g: number) => (g <= 11 ? `${g} класс` : `${g - 11} курс`);
const comma = (n: number) => String(n).replace(".", ",");

export function GradesEditor() {
  const { me } = useData();
  const profile = (me?.data.profile ?? null) as Profile | null;
  // Черновик из импорта (забираем один раз) или свои оценки.
  const [imported] = useState(() => peekDraft());
  useEffect(() => { clearDraft(); }, []);
  if (!me) return <Loading />;
  if (!profile) return <NoProfile />;
  return <Editor initial={imported ?? draftFromGrades(profile.grades)} fromImport={Boolean(imported)} profile={profile} />;
}

function Editor({ initial, fromImport, profile }: { initial: GradesDraft; fromImport: boolean; profile: Profile }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[]>(() => withIds(initial.items));
  const [scale, setScale] = useState<GradeScale>(initial.scale);
  const [updGrade, setUpdGrade] = useState(true);
  const [dirty, setDirty] = useState(fromImport);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const focusRid = useRef<number | null>(null);
  const inputs = useRef(new Map<number, TextInputInstance>());

  const draft: GradesDraft = useMemo(() => ({ ...initial, scale, items: rows.map(({ rid: _rid, ...i }) => i) }), [initial, scale, rows]);
  const check = draftCheck(draft);
  const nextGrade = gradeChange(draft, profile);

  usePreventRemove(dirty && !leaving, ({ repeat }) => {
    Alert.alert(tr("Выйти без сохранения?"), tr(fromImport ? "Загруженные оценки не сохранятся в профиль." : "Изменения в оценках пропадут."), [
      { text: tr("Остаться"), style: "cancel" },
      { text: tr("Выйти"), style: "destructive", onPress: () => { setLeaving(true); repeat(); } },
    ]);
  });

  // Добавили свой предмет — фокус в его поле.
  useEffect(() => {
    const id = focusRid.current;
    if (id == null) return;
    focusRid.current = null;
    setTimeout(() => inputs.current.get(id)?.focus(), 200);
  }, [rows]);

  const change = (fn: (r: Row[]) => Row[]) => { setRows(fn); setDirty(true); setErr(null); };
  const patch = (rid: number, p: Partial<DraftItem>) => change((rs) => rs.map((r) => (r.rid === rid ? { ...r, ...p } : r)));
  const add = (subject: string) => {
    const rid = ++seq;
    if (!subject) focusRid.current = rid;
    change((rs) => [...rs, { subject, key: subject ? subjectKey(subject) : "other", grade: null, rid }]);
    setAdding(false);
  };
  const used = new Set(rows.map((r) => r.subject.trim().toLowerCase()));

  async function save() {
    if (!check.ok || busy) return;
    setBusy(true);
    setErr(null);
    const ok = await saveData((d) => saveGradesDraft(d, draft, { updateGrade: updGrade }));
    setBusy(false);
    if (!ok) {
      setErr("Не сохранилось — проверь интернет и попробуй ещё раз.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setLeaving(true);
    setTimeout(() => back("/profile"), 0);
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: 28, paddingHorizontal: 18, gap: 16 }}>
        <TopBar label={fromImport ? "Отмена" : "Назад"} />
        <Title
          eyebrow={fromImport ? "Проверь перед сохранением" : "Профиль"}
          a="Оценки по "
          em="предметам"
          lead="Средний балл, профильные предметы и спецпредметы влияют на силу профиля и подбор вузов."
        />
        {initial.note ? <Notice tone="info" icon="spark" text={initial.note} /> : null}
        {initial.diary ? (
          <Notice tone="good" icon="book" title="Заодно обновится дневник" text={initial.diary.auto ? "Расписание, домашка и пропуски. Автообновление включено: сервер хранит сессию, не пароль." : "Расписание, домашка и пропуски."} />
        ) : null}

        <View style={{ gap: 8 }}>
          <Txt v="small" color="muted">Шкала оценок</Txt>
          <Segmented<string> items={SCALES.map((s) => ({ key: String(s), label: `из ${s}` }))} value={String(scale)} onChange={(k) => { setScale(Number(k) as GradeScale); setDirty(true); }} />
          <Txt v="tiny" color="faint">Отметь «спец» у предметов, которые учишь углублённо (профильный класс, спецпредмет лицея).</Txt>
        </View>

        <View style={{ gap: 8 }}>
          {rows.map((r) => (
            <Animated.View key={r.rid} entering={FadeInDown.duration(260)} exiting={FadeOut.duration(140)} layout={LinearTransition.springify().damping(18)}>
              <GradeRow
                row={r}
                scale={scale}
                inputRef={(el) => { if (el) inputs.current.set(r.rid, el); else inputs.current.delete(r.rid); }}
                onSubject={(subject) => patch(r.rid, { subject, key: subjectKey(subject) })}
                onGrade={(grade) => patch(r.rid, { grade })}
                onSpecial={() => patch(r.rid, { special: !r.special })}
                onRemove={() => change((rs) => rs.filter((x) => x.rid !== r.rid))}
              />
            </Animated.View>
          ))}
          <Animated.View layout={LinearTransition}>
            <Press onPress={() => setAdding(true)} haptic="select" scale={0.97} accessibilityRole="button" accessibilityLabel="Добавить предмет" style={[styles.add, { borderColor: t.accent, backgroundColor: t.infoBg }]}>
              <Glyph name="plus" size={18} color={t.accent} />
              <Txt v="title" color="accent" style={{ fontSize: 15 }}>Предмет</Txt>
            </Press>
          </Animated.View>
        </View>

        {nextGrade ? <Check on={updGrade} onChange={(v) => { setUpdGrade(v); setDirty(true); }} title={trf("Обновить класс в профиле: #", tr(gradeLabel(nextGrade)))} sub={trf("Сейчас в профиле: #.", tr(gradeLabel(profile.grade)))} /> : null}
        {check.bad ? <Notice tone="bad" text={trf("Оценка должна быть от 1 до #.", scale)} /> : null}
        {err ? <Notice tone="bad" text={err} /> : null}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: ins.bottom + 12, borderTopColor: t.line, backgroundColor: t.bg }]}>
        <Button
          title={busy ? "Сохраняем…" : trf("Сохранить оценки (#)", check.filled)}
          onPress={() => void save()}
          loading={busy}
          disabled={!check.ok}
          icon={<Glyph name="check" size={18} color={t.onCta} />}
        />
      </View>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Добавить предмет">
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 8, gap: 8 }} keyboardShouldPersistTaps="handled">
          <Small title="Свой предмет" glyph="pen" tone="accent" onPress={() => add("")} />
          <View style={styles.wrap}>
            {SUBJECT_CHOICES.filter((s) => !used.has(s.toLowerCase())).map((s) => (
              <Press key={s} onPress={() => add(s)} haptic="select" scale={0.95} accessibilityRole="button" accessibilityLabel={s} style={[styles.choice, { borderColor: t.line2, backgroundColor: t.surface }]}>
                <Txt v="small">{s}</Txt>
              </Press>
            ))}
          </View>
        </ScrollView>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

function GradeRow({ row, scale, inputRef, onSubject, onGrade, onSpecial, onRemove }: {
  row: Row; scale: GradeScale; inputRef: (el: TextInputInstance | null) => void;
  onSubject: (s: string) => void; onGrade: (g: number | null) => void; onSpecial: () => void; onRemove: () => void;
}) {
  const { t } = useTheme();
  const [raw, setRaw] = useState(row.grade == null ? "" : comma(row.grade));
  // Оценку строки меняет только это поле — текст ввода («4,» в процессе) держим сами.
  const [focus, setFocus] = useState<"s" | "g" | null>(null);
  const pct = row.grade != null ? to100(row.grade, scale) : null;
  const bad = row.grade != null && (row.grade <= 0 || row.grade > scale);
  const low = !bad && pct != null && pct < 70;
  return (
    <View style={[styles.row, { backgroundColor: t.surface, borderColor: bad ? t.bad : focus ? t.accent : t.line }]}>
      <TextInput
        ref={inputRef}
        value={row.subject}
        onChangeText={onSubject}
        placeholder={tr("Предмет")}
        placeholderTextColor={t.faint}
        selectionColor={t.accent}
        cursorColor={t.accent}
        maxLength={80}
        autoCorrect={false}
        onFocus={() => setFocus("s")}
        onBlur={() => setFocus(null)}
        accessibilityLabel={tr("Предмет")}
        style={[styles.subject, { color: t.ink }]}
      />
      <TextInput
        value={raw}
        onChangeText={(v) => {
          if (!typingDecimal(v)) return;
          setRaw(v);
          onGrade(parseDecimal(v));
        }}
        keyboardType="decimal-pad"
        maxLength={5}
        placeholder="—"
        placeholderTextColor={t.faint}
        selectionColor={t.accent}
        cursorColor={t.accent}
        onFocus={() => setFocus("g")}
        onBlur={() => setFocus(null)}
        accessibilityLabel={trf("Оценка: #", row.subject || tr("предмет"))}
        style={[styles.grade, { color: bad ? t.bad : low ? t.acc : t.ink, backgroundColor: t.fill, borderColor: focus === "g" ? t.accent : t.line2 }]}
      />
      <Press onPress={onSpecial} haptic="select" scale={0.92} accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(row.special) }} accessibilityLabel={trf("Спецпредмет: #", row.subject || tr("предмет"))}
        style={[styles.spec, { borderColor: row.special ? t.accent : t.line2, backgroundColor: row.special ? t.infoBg : "transparent" }]}>
        <Txt v="tiny" color={row.special ? "accent" : "faint"}>спец</Txt>
      </Press>
      <Press onPress={onRemove} haptic="select" scale={0.9} hitSlop={4} accessibilityRole="button" accessibilityLabel={trf("Убрать предмет: #", row.subject || tr("пустой"))} style={styles.del}>
        <Glyph name="close" size={18} color={t.faint} />
      </Press>
    </View>
  );
}

function Loading() {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ paddingTop: ins.top + 60, paddingHorizontal: 18, gap: 12 }}>
        <Skeleton w="60%" h={34} />
        <Skeleton h={44} r={16} />
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={56} r={18} />)}
      </View>
    </View>
  );
}

function NoProfile() {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 18, gap: 16 }}>
        <TopBar />
        <Card enamel="navy" style={{ gap: 12 }}>
          <Txt v="h3" color="white">Сначала анкета</Txt>
          <Txt style={{ color: "rgba(255,255,255,0.8)" }}>Оценки по предметам дополняют анкету: класс, направления и страны. Заполни её — это пара минут.</Txt>
          <Button title="Заполнить анкету" onPress={() => router.replace("/quiz")} />
        </Card>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 58, borderRadius: 18, borderWidth: 1.5, paddingLeft: 14, paddingRight: 4 },
  subject: { flex: 1, minWidth: 0, minHeight: 48, fontFamily: FONT.semi, fontSize: 15, paddingVertical: 0 },
  grade: { width: 62, height: 42, borderRadius: 12, borderWidth: 1, textAlign: "center", fontFamily: FONT.heavy, fontSize: 17, paddingVertical: 0 },
  spec: { minWidth: 50, height: 40, borderRadius: 999, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  del: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 52, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed" },
  bar: { paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { minHeight: 44, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
});
