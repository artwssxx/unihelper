import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { countryName } from "@/lib/countries";
import { freshDeadlines } from "@/lib/deadlines";
import { t as RU } from "@/lib/i18n/ru";
import { DEFAULT_LOCAL_MIN, LANG_NAME, langCertificates, programLangsFromText } from "@/lib/languages";
import { safeLink, type UniProfile, type UniRef } from "@/lib/uniProfile";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { useUniProfile } from "./api";
import { KV, LinkLine, Note, Section, Tag } from "./kit";

// Полная карточка вуза из общего кеша (собирает ИИ один раз для всех) — как components/programs/UniDetails.tsx.
// Всегда с пометкой «собрано ИИ, не проверено экспертом». compact — блок «О вузе» в подробностях программы.

const ERR: Record<string, string> = {
  unknown: "Про этот вуз пока мало проверенных данных. Открой официальный сайт — там требования и стоимость.",
  ai_unavailable: "Не получилось собрать данные — ИИ сейчас перегружен. Попробуй через минуту.",
  login_required: "Войди, чтобы собрать карточку вуза.",
};
const money = (v: number | null) => (v == null ? "нет данных" : `$${v.toLocaleString("ru-RU")}`);
const dateRu = (iso: string) => {
  try { return new Date(iso).toLocaleDateString("ru-RU"); } catch { return iso.slice(0, 10); }
};

export function UniAbout({ uni, compact = false }: { uni: UniRef; compact?: boolean }) {
  const { t } = useTheme();
  const { data, error, loading, retry } = useUniProfile(uni);
  if (loading) {
    return (
      <Card style={{ gap: 12 }}>
        <Txt v="small" color="muted">{retry ? "Сервис ИИ сейчас занят — пробуем ещё раз, это займёт ещё немного времени…" : "Собираем данные о вузе — до 30 секунд, один раз для всех учеников…"}</Txt>
        {[0, 1, 2].map((i) => <Skeleton key={i} h={56} r={16} />)}
      </Card>
    );
  }
  if (error || !data) {
    return (
      <View style={{ gap: 8 }}>
        <Note tone="orange" icon="info">{ERR[error ?? ""] ?? ERR.ai_unavailable}</Note>
        {safeLink(uni.web) ? <LinkLine title="Официальный сайт" url={uni.web!} /> : null}
      </View>
    );
  }
  const p: UniProfile = data.profile;
  // Языки обучения из карточки: нет английского — IELTS и SAT не показываем как требования.
  const tracks = programLangsFromText(p.languages);
  const english = !tracks || tracks.some((x) => x.lang === "en");
  const local = (tracks ?? []).filter((x) => x.lang !== "en");
  const typical = [english && p.typical.ielts && `IELTS ${p.typical.ielts}`, p.typical.sat && `SAT ${p.typical.sat}`, p.typical.gpa100 && `GPA ${p.typical.gpa100}/100`].filter(Boolean).join(" · ");
  const deadlines = freshDeadlines(p.deadlines);
  const satText = p.requirements.satPolicy === "required" ? "обязателен" : p.requirements.satPolicy === "optional" ? "по желанию" : p.requirements.satPolicy === "not_considered" ? "не нужен" : "нет данных";
  return (
    <Card style={{ gap: 18 }}>
      <Note tone="muted" icon="sparkle">
        <Txt v="tiny" color="muted">Собрано ИИ {dateRu(data.updatedAt)}, не проверено экспертом{p.confidence === "low" ? " · уверенность низкая" : ""}. Цифры и сроки сверь на официальном сайте.</Txt>
      </Note>
      {p.summary ? <Txt noTranslate color="muted">{p.summary}</Txt> : null}

      <Section title="Коротко">
        <KV first k="Страна, город" v={<Txt v="small" style={{ textAlign: "right" }}>{countryName(uni.country)}{p.city ? <Txt v="small" noTranslate>{`, ${p.city}`}</Txt> : null}</Txt>} />
        {p.type ? <KV k="Тип" v={p.type === "public" ? "государственный" : "частный"} /> : null}
        {p.qsRank ? <KV k="QS World Ranking" v={`#${p.qsRank}`} /> : null}
        {p.theRank ? <KV k="Times Higher Education" v={`#${p.theRank}`} /> : null}
        {p.acceptanceRate != null ? <KV k="Принимают" v={`≈ ${Math.round(p.acceptanceRate * 100)}% заявок`} /> : null}
        {p.students ? <KV k="Студентов" v={`≈ ${p.students.toLocaleString("ru-RU")}`} /> : null}
        {p.languages.length ? <KV k="Язык обучения" v={p.languages.join(", ")} noTranslate /> : null}
      </Section>

      <Section title="Стоимость в год">
        <KV first k="Обучение для иностранцев" v={money(p.tuitionUsd)} />
        <KV k="Проживание и жизнь" v={money(p.livingUsd)} />
        {p.applicationFeeUsd != null ? <KV k="Сбор за заявку" v={money(p.applicationFeeUsd)} /> : null}
      </Section>

      <Section title="Требования">
        {english ? (
          <>
            <KV first k="IELTS" v={p.requirements.minIelts ? `от ${p.requirements.minIelts}` : "нет данных"} />
            {p.requirements.minToefl ? <KV k="TOEFL iBT" v={`от ${p.requirements.minToefl}`} /> : null}
          </>
        ) : (
          // Обучения на английском нет: вместо IELTS — язык обучения и экзамены этого языка.
          local.map((x, i) => {
            const certs = langCertificates(x.lang).slice(0, 3);
            return <KV key={x.lang} first={i === 0} k={`Язык: ${LANG_NAME[x.lang]}`} v={`обычно ${DEFAULT_LOCAL_MIN}–C1${certs.length ? ` · ${certs.join(", ")}` : ""}`} />;
          })
        )}
        {english || p.requirements.satPolicy === "required" ? <KV k="SAT" v={satText} /> : null}
        {typical ? <KV k="Типично у поступивших" v={typical} /> : null}
        {p.requirements.documents.length ? <Bullets items={p.requirements.documents} /> : null}
      </Section>

      {!compact || p.scholarships.length ? (
        <Section title="Гранты и стипендии">
          {p.scholarships.length ? (
            <View style={{ gap: 8 }}>
              {p.scholarships.map((s, i) => (
                <View key={i} style={[styles.box, { borderColor: t.line2 }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <Txt v="title" noTranslate style={{ flex: 1, fontSize: 15 }}>{s.name}</Txt>
                    <Tag text={s.type === "full" ? "полная" : "частичная"} tone={s.type === "full" ? "good" : "accent"} />
                  </View>
                  <Txt v="small" color="muted" noTranslate>{s.coverage}</Txt>
                  <Txt v="tiny" color="faint">
                    {s.basis === "need" ? "по финансовой ситуации" : s.basis === "merit" ? "за успехи" : "государственная"}
                    {s.forUzbekistan === true ? " · доступна гражданам Узбекистана" : s.forUzbekistan === false ? " · недоступна гражданам Узбекистана" : ""}
                  </Txt>
                </View>
              ))}
            </View>
          ) : (
            <Txt v="small" color="muted">Известных стипендий для иностранцев нет — проверь раздел финансирования на сайте вуза.</Txt>
          )}
        </Section>
      ) : null}

      <Section title="Сроки">
        {p.intakes.length ? <KV first k="Начало учёбы" v={p.intakes.join(", ")} noTranslate /> : null}
        {/* Прошедшие наборы и «сверить» без даты не показываем как действующие сроки. */}
        {deadlines.length ? (
          deadlines.map((d, i) => <KV key={i} first={!p.intakes.length && i === 0} k={d.round} v={d.date} noTranslate />)
        ) : (
          <Txt v="small" color="muted">Уточни сроки на сайте вуза.</Txt>
        )}
      </Section>

      {p.howToApply.platform || p.howToApply.steps.length ? (
        <Section title="Как подавать">
          {p.howToApply.platform ? <KV first k="Платформа" v={p.howToApply.platform} noTranslate /> : null}
          {p.howToApply.steps.length ? <Bullets items={p.howToApply.steps} ordered /> : null}
        </Section>
      ) : null}

      {p.strongMajors.length ? (
        <Section title="Сильные направления">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {p.strongMajors.map((m) => <Tag key={m} text={m} noTranslate />)}
          </View>
          {p.majorsOffered.length ? <Txt v="tiny" color="faint" style={{ marginTop: 8 }}>Есть твои направления: {p.majorsOffered.map((m) => RU.majors[m]).join(", ")}</Txt> : null}
        </Section>
      ) : null}

      {p.links.length || safeLink(p.website) ? (
        <Section title="Официальные страницы">
          {safeLink(p.website) ? <LinkLine title="Сайт вуза" url={p.website!} /> : null}
          {p.links.filter((l) => safeLink(l.url)).map((l) => <LinkRow key={l.url} label={l.label} url={l.url} />)}
        </Section>
      ) : null}
      {p.caveats ? <Txt v="tiny" color="faint">Проверить: <Txt v="tiny" color="faint" noTranslate>{p.caveats}</Txt></Txt> : null}
    </Card>
  );
}

function LinkRow({ label, url }: { label: string; url: string }) {
  return <View><LinkLine title={label} url={url} noTranslate /></View>;
}

function Bullets({ items, ordered }: { items: string[]; ordered?: boolean }): ReactNode {
  const { t } = useTheme();
  return (
    <View style={{ gap: 6, marginTop: 6 }}>
      {items.map((x, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 8 }}>
          {ordered ? <Txt v="small" style={{ color: t.accent, minWidth: 16 }}>{`${i + 1}.`}</Txt> : <View style={[styles.dot, { backgroundColor: t.accent }]} />}
          <Txt v="small" color="muted" noTranslate style={{ flex: 1 }}>{x}</Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 4 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
});
