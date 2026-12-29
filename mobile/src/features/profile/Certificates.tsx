import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { applyCertificate, certificateOutcome, type CertOutcome } from "@/lib/certUpload";
import { fmtNum } from "@/lib/format";
import type { ScoreExam } from "@/lib/scores";
import type { Profile } from "@/lib/types";
import { tr, trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { saveData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Txt } from "~/ui/Txt";
import { pickUpload, type PickSource } from "~/features/school/pick";
import { analyzeCertificate } from "./api";
import { Glyph } from "./glyphs";
import { Notice, Section, Small } from "./kit";

// Сертификаты IELTS (TRF) и SAT (College Board): PDF, фото или скриншот → автопроверка как у сайта (certificateCheck):
// официальный ли отчёт, есть ли дата, не просрочен ли, сходятся ли секции. Файл не сохраняется — ни на телефоне
// (временная копия удаляется сразу), ни на сервере; в профиль идут только балл и дата, и только по кнопке «Сохранить».

const NAME: Record<ScoreExam, { title: string; total: string; scale: string }> = {
  ielts: { title: "IELTS", total: "Overall", scale: "из 9" },
  sat: { title: "SAT", total: "Total", scale: "из 1600" },
};
const monthYear = (iso: string) => fmtDate(iso, { month: "long", year: "numeric", timeZone: "UTC" });
const dayMonthYear = (iso: string) => fmtDate(iso, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const score = (exam: ScoreExam, v: number) => (exam === "ielts" ? fmtNum(v) : String(v));

export function Certificates({ profile }: { profile: Profile }) {
  const { t } = useTheme();
  return (
    <Section icon="award" title="Сертификаты" sub="Загрузи отчёт IELTS или SAT — проверим и подставим балл. Файл не сохраняется.">
      <ExamRow exam="ielts" profile={profile} />
      <View style={{ height: 1, backgroundColor: t.line }} />
      <ExamRow exam="sat" profile={profile} />
      <Small title="Ввести балл вручную — в анкете" glyph="pen" onPress={() => router.push("/quiz")} />
    </Section>
  );
}

function ExamRow({ exam, profile }: { exam: ScoreExam; profile: Profile }) {
  const { t } = useTheme();
  const n = NAME[exam];
  const value = profile[exam];
  const proof = profile.testProof?.[exam];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [out, setOut] = useState<CertOutcome | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function upload(from: PickSource) {
    setErr(null);
    setOut(null);
    setSaved(false);
    const p = await pickUpload(from);
    if (!p) return;
    if (!p.ok) { setErr(p.error); return; }
    setBusy(true);
    const r = await analyzeCertificate(exam, p.picked.file);
    setBusy(false);
    if (!r.ok) { setErr(r.message); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); return; }
    const o = certificateOutcome(exam, r.reply);
    setOut(o);
    Haptics.notificationAsync(o.check.status === "verified" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
  }

  async function save() {
    if (!out) return;
    setSaving(true);
    const ok = await saveData((d) => applyCertificate(d, exam, out));
    setSaving(false);
    if (!ok) { setErr("Не сохранилось — проверь интернет и попробуй ещё раз."); return; }
    setSaved(true);
    setOut(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: t.fill, borderColor: t.line }]}>
          <Txt v="title" noTranslate>{n.title}</Txt>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h3">{value == null ? tr("не сдавал(а)") : `${score(exam, value)} ${tr(n.scale)}`}</Txt>
          {proof ? (
            <View style={styles.proof}>
              <Glyph name={proof.official ? "checkCircle" : "warn"} size={14} color={proof.official ? t.good : t.warn} />
              <Txt v="tiny" style={{ color: proof.official ? t.good : t.warn }} noTranslate>
                {tr(proof.official ? "подтверждено сертификатом" : "сертификат с замечаниями")}{proof.date ? ` · ${monthYear(proof.date)}` : ""}
              </Txt>
            </View>
          ) : value != null ? (
            <Txt v="tiny" color="faint">со слов, без сертификата</Txt>
          ) : null}
        </View>
      </View>

      {busy ? (
        <View style={[styles.busy, { backgroundColor: t.fill, borderColor: t.line2 }]} accessibilityLiveRegion="polite">
          <ActivityIndicator color={t.accent} />
          <Txt v="title" color="muted">Проверяем сертификат…</Txt>
        </View>
      ) : !out ? (
        <View style={styles.actions}>
          <Small title="Фото или скриншот" glyph="image" tone="accent" onPress={() => void upload("gallery")} a11y={trf("Загрузить сертификат #: фото или скриншот", n.title)} />
          <Small title="PDF" glyph="file" tone="accent" onPress={() => void upload("files")} a11y={trf("Загрузить сертификат #: PDF из файлов", n.title)} />
        </View>
      ) : null}

      {out && (
        <Animated.View entering={FadeInDown.duration(300)} style={{ gap: 10 }}>
          {out.check.score != null ? (
            <Notice
              tone={out.check.status === "verified" ? "good" : "warn"}
              title={out.check.status === "verified" ? trf("Проверено: официальный отчёт, # #", n.total, score(exam, out.check.score)) : trf("Балл # найден, но есть замечания", score(exam, out.check.score))}
            >
              {out.check.date ? <Txt v="tiny" color="muted" noTranslate>{`${tr("Дата экзамена")}: ${dayMonthYear(out.check.date)}`}</Txt> : null}
              {out.check.notes.map((x) => <Txt key={x} v="tiny" color="muted">{x}</Txt>)}
              {out.note ? <Txt v="tiny" color="muted">{out.note}</Txt> : null}
            </Notice>
          ) : (
            <Notice tone="bad" text={out.check.notes[0]} />
          )}
          {out.check.score != null ? (
            <View style={{ gap: 8 }}>
              <Button
                title={saving ? "Сохраняем…" : trf(out.official ? "Сохранить # в профиль" : "Сохранить # как «со слов»", score(exam, out.check.score))}
                onPress={() => void save()}
                loading={saving}
                icon={<Glyph name="check" size={18} color={t.onCta} />}
              />
              <Button title="Не сохранять" kind="ghost" onPress={() => setOut(null)} />
            </View>
          ) : (
            <Small title="Выбрать другой файл" glyph="refresh" onPress={() => setOut(null)} />
          )}
        </Animated.View>
      )}
      {saved ? <Notice tone="good" text="Балл сохранён — сила профиля и подбор пересчитаются." /> : null}
      {err ? <Notice tone="bad" text={err} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  badge: { minWidth: 58, height: 44, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  proof: { flexDirection: "row", alignItems: "center", gap: 5 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  busy: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 16, borderWidth: 1, paddingHorizontal: 16 },
});
