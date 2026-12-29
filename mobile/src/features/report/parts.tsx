import { ActivityIndicator, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { fmtNum } from "@/lib/format";
import { IELTS_SECTIONS, type ScoreExam, type ScoreRecord } from "@/lib/scores";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import { SGlyph } from "~/features/speaking/glyphs";
import type { Analysis, PickedFile } from "./api";

// Части экрана «Разбор результата»: поля баллов, дата, файл, итог разбора и список своих результатов.

export const EXAM_NAME: Record<ScoreExam, string> = { ielts: "IELTS", sat: "SAT" };
/** Балл для подписи: IELTS — с запятой («6,5»), SAT — целым. */
export const scoreLabel = (exam: ScoreExam, v: number | null | undefined) => (v == null ? "—" : exam === "ielts" ? fmtNum(v) : String(v));

/** Число из поля: «6,5» и «6.5»; пусто или не число — null. */
export const parseNum = (s: string): number | null => {
  const v = Number(s.replace(",", ".").trim());
  return s.trim() && Number.isFinite(v) ? v : null;
};
export const bandOk = (v: number | null) => v != null && v >= 0 && v <= 9 && Math.abs(v * 2 - Math.round(v * 2)) < 1e-9;
export const satOk = (v: number | null, total = false) => v != null && v % 10 === 0 && (total ? v >= 400 && v <= 1600 : v >= 200 && v <= 800);

/** Поле балла: подсвечивается, если значение не похоже на балл экзамена. */
export function ScoreField({ label, value, onChange, placeholder, decimal, ok }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; decimal: boolean; ok: boolean }) {
  const { t } = useTheme();
  const bad = value.trim() !== "" && !ok;
  return (
    <View style={styles.field}>
      <Txt v="tiny" color="muted" noTranslate numberOfLines={1}>{label}</Txt>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(v.replace(decimal ? /[^\d.,]/g : /\D/g, "").slice(0, decimal ? 3 : 4))}
        keyboardType={decimal ? "decimal-pad" : "number-pad"}
        placeholder={placeholder ?? "—"}
        placeholderTextColor={t.faint}
        accessibilityLabel={label}
        style={[styles.num, { color: t.ink, backgroundColor: t.fill, borderColor: bad ? t.bad : t.line }]}
      />
    </View>
  );
}

/** Дата экзамена: «ДД.ММ.ГГГГ», точки ставятся сами. */
export function DateField({ value, onChange, bad }: { value: string; onChange: (v: string) => void; bad: boolean }) {
  const { t } = useTheme();
  const mask = (s: string) => {
    const d = s.replace(/\D/g, "").slice(0, 8);
    return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join(".");
  };
  return (
    <View style={{ gap: 6 }}>
      <Txt v="small" color="muted">Дата экзамена</Txt>
      <View style={[styles.date, { backgroundColor: t.fill, borderColor: bad ? t.bad : t.line }]}>
        <SGlyph name="calendar" size={18} color={t.faint} />
        <TextInput
          value={value}
          onChangeText={(v) => onChange(mask(v))}
          keyboardType="number-pad"
          placeholder={tr("ДД.ММ.ГГГГ")}
          placeholderTextColor={t.faint}
          accessibilityLabel={tr("Дата экзамена")}
          style={[styles.dateInput, { color: t.ink }]}
        />
      </View>
      {bad ? <Txt v="tiny" style={{ color: t.bad }}>Дата в формате ДД.ММ.ГГГГ и не позже сегодняшней.</Txt> : null}
    </View>
  );
}

/** Выбранный файл: что это и «убрать»; иначе — две кнопки выбора. */
export function FileBox({ file, busy, onImage, onDoc, onClear }: { file: PickedFile | null; busy: boolean; onImage: () => void; onDoc: () => void; onClear: () => void }) {
  const { t } = useTheme();
  if (file) {
    const kb = file.bytes >= 1024 * 1024 ? `${(file.bytes / 1024 / 1024).toFixed(1).replace(".", ",")} МБ` : `${Math.max(1, Math.round(file.bytes / 1024))} КБ`;
    return (
      <Animated.View entering={FadeIn.duration(220)} style={[styles.file, { backgroundColor: t.infoBg, borderColor: t.accent }]}>
        <SGlyph name={file.mime === "application/pdf" ? "file" : "image"} size={22} color={t.accent} />
        <View style={{ flex: 1 }}>
          <Txt v="title" numberOfLines={1} noTranslate>{file.name}</Txt>
          <Txt v="tiny" color="muted">{`${file.mime === "application/pdf" ? "PDF" : "Картинка"} · ${kb}`}</Txt>
        </View>
        <Press onPress={onClear} haptic="select" accessibilityLabel="Убрать файл" style={[styles.x, { backgroundColor: t.surface }]}>
          <Glyph name="close" size={16} color={t.muted} />
        </Press>
      </Animated.View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <PickButton glyph="image" title="Фото или скриншот" busy={busy} onPress={onImage} />
      <PickButton glyph="file" title="PDF или файл" busy={busy} onPress={onDoc} />
    </View>
  );
}

function PickButton({ glyph, title, busy, onPress }: { glyph: "image" | "file"; title: string; busy: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} disabled={busy} haptic="select" scale={0.97} accessibilityRole="button" style={[styles.pick, { backgroundColor: t.fill, borderColor: t.line2 }]}>
      {busy ? <ActivityIndicator color={t.accent} /> : <SGlyph name={glyph} size={22} color={t.accent} />}
      <Txt v="small" style={{ textAlign: "center" }}>{title}</Txt>
    </Press>
  );
}

/** Итог разбора: баллы, сильные и слабые места, план по неделям, сравнение с целью. */
export function AnalysisCard({ res, date, saved, saving, canProfile, onSave }: { res: Analysis; date: string; saved: boolean; saving: boolean; canProfile: boolean; onSave: (profile: boolean) => void }) {
  const { t } = useTheme();
  const main = res.exam === "ielts" ? res.ielts?.overall : res.sat?.total;
  const ai = res.analysis.ai;
  const chips = res.exam === "ielts"
    ? IELTS_SECTIONS.filter((x) => res.ielts?.[x.id] != null).map((x) => `${x.label} ${fmtNum(res.ielts![x.id])}`)
    : ([["math", "Math"], ["rw", "RW"]] as const).filter(([k]) => res.sat?.[k] != null).map(([k, l]) => `${l} ${res.sat![k]}`);
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.pills}>
        <Pill text={EXAM_NAME[res.exam]} tone="accent" />
        <Pill text={res.kind === "official" ? "официальный отчёт" : "со слов / вручную"} tone={res.kind === "official" ? "good" : "plain"} />
        <Pill text={ai ? "разбор ИИ" : "разбор по правилам"} tone="plain" />
      </View>
      {main != null ? (
        <Animated.View entering={ZoomIn.springify().damping(14)} style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
          <Txt style={{ fontFamily: FONT.heavy, fontSize: 52, lineHeight: 56, letterSpacing: -1.5, color: t.ink }}>{scoreLabel(res.exam, main)}</Txt>
          <Txt v="small" color="faint" style={{ marginBottom: 9 }}>{res.exam === "ielts" ? "Overall" : "Total"}{date ? ` · ${date}` : ""}</Txt>
        </Animated.View>
      ) : null}
      {chips.length ? (
        <View style={styles.pills}>
          {chips.map((c) => <View key={c} style={[styles.chip, { backgroundColor: t.fill }]}><Txt v="small" noTranslate>{c}</Txt></View>)}
        </View>
      ) : null}
      {res.note ? (
        <View style={[styles.note, { backgroundColor: t.warnBg }]}>
          <SGlyph name="warn" size={16} color={t.warn} />
          <Txt v="small" style={{ flex: 1 }}>{res.note}</Txt>
        </View>
      ) : null}
      <Txt noTranslate={ai}>{res.analysis.summary}</Txt>
      {res.analysis.strengths.length ? <List title="Сильные стороны" items={res.analysis.strengths} color={t.good} ai={ai} /> : null}
      {res.analysis.weaknesses.length ? <List title="Где теряешь баллы" items={res.analysis.weaknesses} color={t.acc} ai={ai} /> : null}
      <View style={{ gap: 8 }}>
        <Txt v="eyebrow">План</Txt>
        {res.analysis.plan.map((p, i) => (
          <Animated.View key={i} entering={FadeInDown.delay(150 + i * 90).duration(380)} style={[styles.step, { borderColor: t.line }]}>
            <View style={styles.stepHead}>
              <View style={[styles.stepNum, { backgroundColor: t.infoBg }]}><Txt v="tiny" color="accent">{String(i + 1)}</Txt></View>
              <Txt v="title" noTranslate={ai} style={{ flex: 1 }}>{p.title}</Txt>
              <Txt v="tiny" color="faint">{`${p.weeks} нед.`}</Txt>
            </View>
            {p.actions.map((a, j) => (
              <View key={j} style={styles.act}>
                <View style={[styles.dot, { backgroundColor: t.line2 }]} />
                <Txt v="small" color="muted" noTranslate={ai} style={{ flex: 1 }}>{a}</Txt>
              </View>
            ))}
          </Animated.View>
        ))}
      </View>
      <View style={[styles.note, { backgroundColor: t.infoBg }]}>
        <SGlyph name="target" size={16} color={t.accent} />
        <Txt v="small" noTranslate={ai} style={{ flex: 1 }}>{res.analysis.targetNote}</Txt>
      </View>
      {saved ? (
        <Animated.View entering={FadeIn.duration(220)} style={styles.saved}>
          <Glyph name="checkCircle" size={18} color={t.good} />
          <Txt v="small" style={{ color: t.good, flex: 1 }}>Сохранено — смотри динамику ниже.</Txt>
        </Animated.View>
      ) : (
        <View style={{ gap: 8 }}>
          {canProfile && main != null ? (
            <Press onPress={() => onSave(true)} disabled={saving} haptic="medium" style={[styles.save, { backgroundColor: t.cta[1] }]}>
              {saving ? <ActivityIndicator color={t.onCta} /> : null}
              <Txt v="title" color="onCta">{`Сохранить и обновить профиль: ${EXAM_NAME[res.exam]} ${scoreLabel(res.exam, main)}`}</Txt>
            </Press>
          ) : null}
          <Press onPress={() => onSave(false)} disabled={saving} haptic="light" style={[styles.save, { backgroundColor: t.fill, borderWidth: 1, borderColor: t.line2 }]}>
            <Txt v="title">Сохранить в мои результаты</Txt>
          </Press>
        </View>
      )}
    </Card>
  );
}

function List({ title, items, color, ai }: { title: string; items: string[]; color: string; ai: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt v="eyebrow">{title}</Txt>
      {items.map((x, i) => (
        <View key={i} style={styles.act}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Txt v="small" noTranslate={ai} style={{ flex: 1 }}>{x}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Мои результаты: экзамен, балл, дата, официальный или со слов; удалить. */
export function MyScores({ scores, onDelete }: { scores: ScoreRecord[]; onDelete: (s: ScoreRecord) => void }) {
  const { t } = useTheme();
  return (
    <Card style={{ gap: 4 }}>
      <Txt v="h3" style={{ marginBottom: 4 }}>Мои результаты</Txt>
      {[...scores].reverse().map((s, i) => (
        <View key={s.id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
          <View style={[styles.badge, { backgroundColor: s.exam === "ielts" ? t.fill : t.infoBg }]}>
            <Txt v="tiny" style={{ color: s.exam === "ielts" ? t.acc : t.accent }}>{EXAM_NAME[s.exam]}</Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="title">{scoreLabel(s.exam, s.exam === "ielts" ? s.ielts?.overall : s.sat?.total)}</Txt>
            <Txt v="tiny" color="faint">{`${s.date.split("-").reverse().join(".")} · ${s.kind === "official" ? "официальный" : "со слов"}`}</Txt>
          </View>
          <Press onPress={() => onDelete(s)} haptic="select" accessibilityLabel="Удалить результат" style={[styles.x, { backgroundColor: t.fill }]}>
            <SGlyph name="trash" size={16} color={t.muted} />
          </Press>
        </View>
      ))}
    </Card>
  );
}

function Pill({ text, tone }: { text: string; tone: "accent" | "good" | "plain" }) {
  const { t } = useTheme();
  const bg = tone === "accent" ? t.infoBg : tone === "good" ? t.goodBg : t.fill;
  const fg = tone === "accent" ? t.accent : tone === "good" ? t.good : t.muted;
  return <View style={[styles.pill, { backgroundColor: bg }]}><Txt v="tiny" style={{ color: fg }}>{text}</Txt></View>;
}

/** Скелетон разбора, пока ждём сервер. */
export function AnalysisSkeleton() {
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Skeleton w={60} h={22} r={11} /><Skeleton w={110} h={22} r={11} /><Skeleton w={90} h={22} r={11} />
      </View>
      <Skeleton w={90} h={50} r={12} />
      <Skeleton w="90%" h={14} r={7} />
      <Skeleton w="75%" h={14} r={7} />
      <Skeleton w="82%" h={14} r={7} />
      <Txt v="small" color="faint">Разбираем… до 30 секунд</Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, minWidth: 64, gap: 6 },
  num: { minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, fontFamily: FONT.bold, fontSize: 18, textAlign: "center" },
  date: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, maxWidth: 240 },
  dateInput: { flex: 1, minHeight: 48, fontFamily: FONT.bold, fontSize: 17 },
  file: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1.5, padding: 12 },
  x: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  pick: { flex: 1, minHeight: 86, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center", gap: 8, padding: 10 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  note: { flexDirection: "row", gap: 9, alignItems: "flex-start", borderRadius: 14, padding: 12 },
  step: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 6 },
  stepHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepNum: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  act: { flexDirection: "row", gap: 9, alignItems: "flex-start" },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 6 },
  saved: { flexDirection: "row", alignItems: "center", gap: 8 },
  save: { minHeight: 50, borderRadius: 16, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5, minWidth: 48, alignItems: "center" },
});
