import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fmtNum } from "@/lib/format";
import { IELTS_SECTIONS, ieltsOverall, parseScoreDate, type IeltsScores, type SatScores, type ScoreExam, type ScoreRecord } from "@/lib/scores";
import { tr } from "~/i18n";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Segmented } from "~/ui/Segmented";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { historyOf } from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { nav } from "~/features/mocks/nav";
import { Toast } from "~/features/mocks/screens";
import { Dialog } from "~/features/mocks/Sheet";
import { RoundButton } from "~/features/mocks/ui";
import { PICK_ERROR, analyze, deleteScore, pickDocument, pickImage, saveScore, scoresOf, targetOf, type Analysis, type PickedFile } from "~/features/report/api";
import { AnalysisCard, AnalysisSkeleton, DateField, FileBox, MyScores, ScoreField, bandOk, parseNum, satOk } from "~/features/report/parts";
import { IeltsTrend } from "~/features/report/Trend";
import { speakingHistory } from "~/features/speaking/api";
import { SGlyph } from "~/features/speaking/glyphs";

// Разбор своего результата IELTS или SAT — как у сайта (app/(app)/mocks/report/page.tsx): отчёт файлом (PDF,
// скриншот, фото), описанием или баллами вручную → /api/scores/analyze → баллы, дата, разбор и план;
// сохранение в store.scores (и по желанию — в анкету). Файл нигде не хранится: ИИ берёт только баллы и дату.

const LETTER = require("../../../assets/renders/letter.webp");
const SAT_FIELDS = [["math", "Math"], ["rw", "Reading & Writing"], ["total", "Total"]] as const;

const todayIso = () => new Date().toISOString().slice(0, 10);
const toDots = (iso: string) => iso.split("-").reverse().join(".");

export default function ReportScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me, content } = useData();
  const scroll = useRef<ScrollViewInstance>(null);
  const resultY = useRef(0);
  const [exam, setExam] = useState<ScoreExam>("ielts");
  const [ielts, setIelts] = useState<Record<string, string>>({});
  const [sat, setSat] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState(() => toDots(todayIso()));
  const [dateTouched, setDateTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Analysis | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [del, setDel] = useState<ScoreRecord | null>(null);
  const [source, setSource] = useState<ScoreRecord["source"]>("manual");

  const scores = scoresOf(me);
  const target = targetOf(me, content?.programs ?? []);
  const iv = Object.fromEntries(["listening", "reading", "writing", "speaking", "overall"].map((k) => [k, parseNum(ielts[k] ?? "")])) as Record<string, number | null>;
  const sv = Object.fromEntries(SAT_FIELDS.map(([k]) => [k, parseNum(sat[k] ?? "")])) as Record<string, number | null>;
  const autoOverall = ieltsOverall(Object.fromEntries(IELTS_SECTIONS.map((x) => [x.id, bandOk(iv[x.id]) ? iv[x.id] : null])) as IeltsScores);
  const iso = parseScoreDate(date);
  const dateBad = date.length >= 10 && (!iso || iso > todayIso());

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);

  async function pick(kind: "image" | "doc") {
    setPicking(true);
    setErr(null);
    const r = kind === "image" ? await pickImage() : await pickDocument();
    setPicking(false);
    if (!r) return;
    if (r.error) return setErr(PICK_ERROR[r.error]);
    if (r.file) { setFile(r.file); setRes(null); setSaved(false); }
  }

  async function run() {
    setErr(null);
    setRes(null);
    setSaved(false);
    const manual: { ielts?: IeltsScores; sat?: SatScores } = {};
    if (exam === "ielts") {
      const m: IeltsScores = {};
      for (const x of IELTS_SECTIONS) if (bandOk(iv[x.id])) m[x.id] = iv[x.id];
      const overall = bandOk(iv.overall) ? iv.overall : autoOverall;
      if (overall != null) m.overall = overall;
      manual.ielts = m;
    } else {
      const m: SatScores = {};
      if (satOk(sv.math)) m.math = sv.math;
      if (satOk(sv.rw)) m.rw = sv.rw;
      if (satOk(sv.total, true)) m.total = sv.total;
      manual.sat = m;
    }
    const hasManual = Object.keys(manual.ielts ?? manual.sat ?? {}).length > 0;
    if (!file && !text.trim() && !hasManual) return setErr("Загрузи файл, опиши результат или введи баллы.");
    setBusy(true);
    try {
      const src: ScoreRecord["source"] = file ? "file" : text.trim() ? "text" : "manual";
      const out = await analyze({ exam, text: text.slice(0, 4000), manual, file: file ? { mime: file.mime, base64: file.base64 } : undefined, target });
      setRes(out);
      setSource(src);
      // Дату из отчёта подставляем; если её нет — не тащим дату прошлого разбора.
      if (out.date) setDate(toDots(out.date));
      else if (!dateTouched) setDate(toDots(todayIso()));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      // Файл после разбора не нужен — убираем его и из памяти.
      setFile(null);
      setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, resultY.current - 12), animated: true }), 250);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Не получилось разобрать результат.");
    } finally {
      setBusy(false);
    }
  }

  async function save(updateProfile: boolean) {
    if (!res) return;
    const day = parseScoreDate(date) ?? todayIso();
    const rec: ScoreRecord = {
      id: Math.random().toString(36).slice(2, 10), exam: res.exam, date: day > todayIso() ? todayIso() : day, kind: res.kind,
      source,
      ...(res.exam === "ielts" ? { ielts: res.ielts } : { sat: res.sat }), analysis: res.analysis,
    };
    setSaving(true);
    const ok = await saveScore(rec, updateProfile);
    setSaving(false);
    if (ok) {
      setSaved(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else setToast("Не удалось сохранить. Проверь интернет и попробуй ещё раз.");
  }

  async function remove() {
    const s = del;
    setDel(null);
    if (!s) return;
    if (!(await deleteScore(s.id))) setToast("Не удалось удалить. Проверь интернет.");
  }

  const placeholder = exam === "ielts"
    ? "Например: в Reading не успел третий текст, в Writing Task 2 написал 230 слов, путаюсь в True/False/Not Given…"
    : "Например: в Math не успел второй модуль, ошибки в процентах и квадратичных функциях…";

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView ref={scroll} contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: ins.bottom + 40, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <RoundButton glyph="back" label="Назад" onPress={nav.hub} />
          <View>
            <Animated.View entering={FadeInDown.duration(520)} style={{ gap: 8, maxWidth: 290 }}>
              <Txt v="eyebrow">Разбор результата</Txt>
              <Txt v="h1">Мой результат{"\n"}<Txt v="h1" serif style={{ color: t.acc, fontSize: 40, lineHeight: 42 }}>IELTS или SAT</Txt></Txt>
              <Txt color="muted">Загрузи отчёт, опиши, где терял баллы, или просто впиши баллы. Сравним с требованиями твоих вузов и соберём план по неделям.</Txt>
            </Animated.View>
            <View style={styles.letter} pointerEvents="none"><Floating source={LETTER} w={96} h={86} amp={6} /></View>
          </View>

          <Animated.View entering={FadeInDown.delay(100).duration(500)}>
            <Card style={{ gap: 16 }}>
              <Segmented items={[{ key: "ielts", label: "IELTS" }, { key: "sat", label: "SAT" }]} value={exam} onChange={(k) => { setExam(k); setRes(null); setSaved(false); setErr(null); }} noTranslate />

              <View style={{ gap: 8 }}>
                <Txt v="title">Файл с результатом <Txt v="small" color="faint">— необязательно</Txt></Txt>
                <FileBox file={file} busy={picking} onImage={() => pick("image")} onDoc={() => pick("doc")} onClear={() => setFile(null)} />
                <View style={styles.privacy}>
                  <SGlyph name="shield" size={15} color={t.faint} />
                  <Txt v="tiny" color="faint" style={{ flex: 1 }}>Файл отправляется ИИ только для распознавания баллов и нигде не сохраняется. Имя, номер кандидата и дату рождения можно обрезать — они не нужны.</Txt>
                </View>
              </View>

              <View style={{ gap: 8 }}>
                <Txt v="title">Баллы</Txt>
                {exam === "ielts" ? (
                  <View style={{ gap: 10 }}>
                    <View style={styles.grid}>
                      {IELTS_SECTIONS.map((x) => (
                        <ScoreField key={x.id} label={x.label} value={ielts[x.id] ?? ""} onChange={(v) => setIelts({ ...ielts, [x.id]: v })} decimal ok={bandOk(iv[x.id])} />
                      ))}
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
                      <View style={{ width: 110 }}>
                        <ScoreField label="Overall" value={ielts.overall ?? ""} onChange={(v) => setIelts({ ...ielts, overall: v })} placeholder={autoOverall != null ? fmtNum(autoOverall) : "—"} decimal ok={bandOk(iv.overall)} />
                      </View>
                      <Txt v="tiny" color="faint" style={{ flex: 1, marginBottom: 6 }}>{autoOverall != null ? `По секциям выходит ${fmtNum(autoOverall)} — по правилу округления IELTS.` : "Шаг — 0,5. Overall посчитаем сами по 4 секциям."}</Txt>
                    </View>
                  </View>
                ) : (
                  <View style={styles.grid}>
                    {SAT_FIELDS.map(([k, l]) => (
                      <ScoreField key={k} label={l} value={sat[k] ?? ""} onChange={(v) => setSat({ ...sat, [k]: v })} placeholder={k === "total" && satOk(sv.math) && satOk(sv.rw) ? String(sv.math! + sv.rw!) : "—"} decimal={false} ok={satOk(sv[k], k === "total")} />
                    ))}
                  </View>
                )}
              </View>

              <View style={{ gap: 6 }}>
                <Txt v="small" color="muted">Опиши, как прошло (необязательно)</Txt>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  multiline
                  maxLength={4000}
                  placeholder={tr(placeholder)}
                  placeholderTextColor={t.faint}
                  textAlignVertical="top"
                  style={[styles.text, { color: t.ink, backgroundColor: t.fill, borderColor: t.line }]}
                  accessibilityLabel={tr("Опиши, как прошло")}
                />
              </View>

              <DateField value={date} onChange={(v) => { setDate(v); setDateTouched(true); }} bad={dateBad} />

              {(exam === "ielts" ? target.ielts : target.sat) ? (
                <Txt v="small" color="faint">{exam === "ielts" ? `Сравним с целью из твоего списка вузов: IELTS ${fmtNum(target.ielts)}.` : `Сравним с целью из твоего списка вузов: SAT ${target.sat}.`}</Txt>
              ) : null}

              {err ? (
                <View style={[styles.err, { backgroundColor: t.badBg }]}>
                  <Glyph name="xCircle" size={18} color={t.bad} />
                  <Txt v="small" style={{ flex: 1, color: t.ink }}>{err}</Txt>
                </View>
              ) : null}
              <Button title={busy ? "Разбираем… до 30 секунд" : "Разобрать"} loading={busy} onPress={run} icon={<SGlyph name="spark" size={18} color={t.onCta} />} />
            </Card>
          </Animated.View>

          <View onLayout={(e) => { resultY.current = e.nativeEvent.layout.y; }}>
            {busy ? <AnalysisSkeleton /> : res ? (
              <Animated.View entering={FadeInDown.duration(480)}>
                <AnalysisCard res={res} date={iso ? toDots(iso) : ""} saved={saved} saving={saving} canProfile={Boolean(me?.data.profile)} onSave={save} />
              </Animated.View>
            ) : (
              <Card style={{ gap: 10 }}>
                <Txt v="h3">Что получишь</Txt>
                {["Баллы по секциям — даже из фото отчёта", "Где теряешь баллы и что подтянуть первым", "Сравнение с требованиями вузов из твоего списка", "План на 4–12 недель с моками и уроками"].map((x) => (
                  <View key={x} style={styles.li}>
                    <Glyph name="check" size={16} color={t.good} width={2.6} />
                    <Txt v="small" style={{ flex: 1 }}>{x}</Txt>
                  </View>
                ))}
              </Card>
            )}
          </View>

          <Card style={{ gap: 12 }}>
            <View style={styles.head}>
              <Txt v="h3" style={{ flex: 1 }}>Динамика IELTS</Txt>
              <View style={[styles.pill, { backgroundColor: t.fill }]}><Txt v="tiny" color="muted">моки и твои результаты</Txt></View>
            </View>
            <IeltsTrend mocks={historyOf(me)} scores={scores} speaking={speakingHistory(me)} />
          </Card>

          {scores.length ? <MyScores scores={scores} onDelete={setDel} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <Dialog
        open={Boolean(del)}
        onClose={() => setDel(null)}
        title="Удалить этот результат?"
        text={del ? `${del.exam === "ielts" ? "IELTS" : "SAT"} · ${toDots(del.date)}. Из динамики он тоже пропадёт.` : undefined}
        tone="warn"
        icon="xCircle"
        actions={[
          { label: "Оставить", onPress: () => setDel(null) },
          { label: "Удалить", kind: "danger", onPress: remove },
        ]}
      />
      {toast ? <Toast text={toast} top={ins.top + 64} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  letter: { position: "absolute", right: -4, top: 10 },
  privacy: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  text: { minHeight: 110, borderRadius: 16, borderWidth: 1, padding: 12, fontFamily: FONT.regular, fontSize: 15, lineHeight: 21 },
  err: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 14, padding: 12 },
  li: { flexDirection: "row", gap: 10, alignItems: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
