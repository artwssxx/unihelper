import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import type { Diary } from "@/lib/diary";
import { fmtNum } from "@/lib/format";
import { NON_ACADEMIC, gradesSummary } from "@/lib/grades";
import { SOURCE_LABEL, removeGrades, setUseForGpa, type AccountData, type SchoolSystem } from "@/lib/gradesEdit";
import { majorsLabel } from "@/lib/majorsLabel";
import { profileMajors } from "@/lib/profileConst";
import type { Profile } from "@/lib/types";
import { tr, trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { patchMe, saveData, type UserData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { openSchoolConnect } from "~/features/school/ConnectSheet";
import { SYSTEM_NAME, SystemMark } from "~/features/school/marks";
import type { SchoolLink } from "~/features/school/api";
import { unlinkSchool } from "~/features/school/api";
import { Glyph } from "./glyphs";
import { Check, Notice, Section, Small, Stat } from "./kit";

// Оценки по предметам — как GradesCard сайта: сводка (средний, профильные, спецпредметы), предметы, «Считать GPA по этим оценкам»,
// загрузка (eMaktab, EMIS, фото, таблица) и ручная правка — на отдельных экранах.

const day = (iso: string) => fmtDate(iso, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" });

export function GradesCard({ profile }: { profile: Profile }) {
  const { t } = useTheme();
  const g = profile.grades;
  const s = gradesSummary(g, profileMajors(profile));
  const [err, setErr] = useState<string | null>(null);

  const toggleGpa = async (on: boolean) => {
    setErr(null);
    patchMe((d) => setUseForGpa(d as AccountData, on) as UserData);
    if (!(await saveData((d) => setUseForGpa(d, on)))) setErr("Не сохранилось — проверь интернет.");
  };
  const remove = () =>
    Alert.alert(tr("Удалить оценки по предметам?"), tr("GPA снова будет браться из анкеты."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Удалить"), style: "destructive", onPress: async () => {
          setErr(null);
          if (!(await saveData(removeGrades))) setErr("Не сохранилось — проверь интернет.");
          else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        },
      },
    ]);

  return (
    <Section
      icon="book"
      title="Оценки по предметам"
      sub={g ? trf("Загружено # · #", `${tr(SOURCE_LABEL[g.source])}${g.period ? ` · ${g.period}` : ""}`, day(g.updatedAt)) : "Загрузи оценки из eMaktab, EMIS или по фото табеля — GPA посчитается сам, а профильные предметы и спецпредметы повлияют на силу профиля и подбор вузов."}
    >
      {s && g ? (
        <>
          <View style={styles.stats}>
            <Stat label="Средний балл" value={`${fmtNum(s.average, 2)} ${tr("из")} ${s.scale}`} hint={trf("Предметов: #, без физкультуры и музыки", s.count)} />
            <Stat
              label={trf("Профильные: #", majorsLabel(profile))}
              value={s.core.average100 == null ? tr("нет оценок") : `${Math.round(s.core.average100)} ${tr("из")} 100`}
              hint={s.core.items.length ? s.core.items.map((i) => i.subject).join(", ") : tr("добавь профильные предметы")}
              hintRaw={s.core.items.length > 0}
              tone={s.weakCore.length ? "warn" : s.core.average100 != null && s.core.average100 >= 90 ? "good" : undefined}
            />
          </View>
          <Stat label="Спецпредметы" value={s.special.length ? String(s.special.length) : tr("не отмечены")} hint={s.special.length ? s.special.map((i) => i.subject).join(", ") : tr("отметь углублённые предметы в «Изменить»")} hintRaw={s.special.length > 0} />
          {s.weakCore.length > 0 ? (
            <Notice tone="warn" title={trf("Профильный предмет ниже 3,5 из 5: #", s.weakCore.map((i) => i.subject).join(", "))} text="Пока он такой, «Высокое соответствие» вузам не ставим — подтяни его в этом полугодии." />
          ) : null}
          <View style={styles.chips}>
            {g.items.map((i) => {
              const core = s.core.keys.includes(i.key);
              return (
                <View key={i.subject} style={[styles.chip, { backgroundColor: core ? t.infoBg : t.fill, opacity: NON_ACADEMIC.has(i.key) ? 0.6 : 1 }]}>
                  <Txt v="small" style={{ color: core ? t.accent : t.ink }} noTranslate>{i.subject} </Txt>
                  <Txt v="small" style={{ color: core ? t.accent : t.ink, fontFamily: FONT.heavy }} noTranslate>{fmtNum(i.grade, 2)}</Txt>
                  {i.special ? <Txt v="tiny" color="faint"> · спец</Txt> : null}
                </View>
              );
            })}
          </View>
          <Check on={g.useForGpa !== false} onChange={(v) => void toggleGpa(v)} title="Считать GPA по этим оценкам" sub={trf("Сейчас ≈ # по 100-балльной шкале. Сняв галочку, вводишь GPA вручную в анкете.", Math.round(s.average100))} />
        </>
      ) : null}
      <View style={styles.actions}>
        <Button title={g ? "Обновить оценки" : "Загрузить оценки"} onPress={() => openSchoolConnect(undefined, { after: "review" })} style={{ flex: 1 }} icon={<Glyph name="refresh" size={18} color={t.onCta} />} />
      </View>
      <View style={styles.actions}>
        <Small title={g ? "Изменить" : "Ввести вручную"} glyph="pen" onPress={() => router.push("/profile/grades")} />
        {g ? <Small title="Удалить оценки" glyph="trash" tone="danger" onPress={remove} /> : null}
      </View>
      {err ? <Notice tone="bad" text={err} /> : null}
    </Section>
  );
}

/** Подключённый дневник: автообновление (сервер хранит сессию, не пароль), повторный вход, отключение. */
export function SchoolCard({ diary, links, onChanged }: { diary: Diary | null; links: SchoolLink[] | null; onChanged: () => void }) {
  const { t } = useTheme();
  const [busy, setBusy] = useState<SchoolSystem | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const sources: SchoolSystem[] = [...new Set([...(links ?? []).map((l) => l.source), ...(diary ? [diary.source] : [])])];
  if (!sources.length) {
    return (
      <Section icon="school" title="Электронный дневник" sub="Подключи eMaktab или EMIS: расписание, домашка, оценки и пропуски — в приложении, GPA — в профиле.">
        <Button title="Подключить дневник" kind="ghost" onPress={() => openSchoolConnect(undefined, { after: "save" })} icon={<Glyph name="link" size={18} color={t.ink} />} />
      </Section>
    );
  }
  const off = (source: SchoolSystem) =>
    Alert.alert(tr("Выключить автообновление?"), tr("Сервер удалит сохранённую сессию. Дневник останется, но обновлять его нужно будет входом с паролем."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Выключить"), style: "destructive", onPress: async () => {
          setBusy(source);
          setErr(null);
          const ok = await unlinkSchool(source);
          if (ok && diary?.source === source) await saveData((d) => (d.diary ? { ...d, diary: { ...(d.diary as Diary), auto: false } } : d));
          setBusy(null);
          if (!ok) setErr("Не получилось — проверь интернет и попробуй ещё раз.");
          onChanged();
        },
      },
    ]);
  return (
    <Section icon="school" title="Электронный дневник" sub="UniHelper не хранит пароль. Для автообновления сервер держит только зашифрованную сессию — с твоего согласия.">
      {sources.map((src) => {
        const link = links?.find((l) => l.source === src) ?? null;
        const auto = Boolean(link) || (diary?.source === src && diary.auto);
        return (
          <View key={src} style={[styles.link, { borderColor: t.line, backgroundColor: t.fill }]}>
            <View style={styles.linkHead}>
              <SystemMark system={src} size={38} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="title" noTranslate>{SYSTEM_NAME[src]}</Txt>
                <Txt v="tiny" style={{ color: auto ? t.good : t.faint }}>{auto ? "Автообновление включено" : "Автообновление выключено"}</Txt>
                {link?.lastSync ? <Txt v="tiny" color="faint" noTranslate>{trf("Обновлено: #", day(link.lastSync))}</Txt> : null}
              </View>
            </View>
            <View style={styles.actions}>
              {diary?.source === src ? <Small title="Дневник" glyph="book" onPress={() => router.push("/diary")} /> : null}
              <Small title="Войти снова" glyph="lock" onPress={() => openSchoolConnect(src, { after: "save" })} />
              {link ? <Small title="Выключить" glyph="unlink" tone="danger" busy={busy === src} onPress={() => off(src)} /> : null}
            </View>
          </View>
        );
      })}
      {err ? <Notice tone="bad" text={err} /> : null}
      <Press onPress={() => router.push("/diary")} haptic="select" style={{ alignSelf: "flex-start", minHeight: 40, justifyContent: "center" }}>
        <Txt v="small" color="accent">Отключить дневник целиком — в настройках дневника</Txt>
      </Press>
    </Section>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  link: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 10 },
  linkHead: { flexDirection: "row", alignItems: "center", gap: 12 },
});
