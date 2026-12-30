import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import {
  addMajor, careerSummary, careerTemplate, DIRECTION_LEVEL_RU, INTEREST_LEVEL_RU, interestLevel, makeMainMajor, RIASEC, RIASEC_INFO,
  type CareerResult, type CareerState, type Direction,
} from "@/lib/career";
import { t as RU } from "@/lib/i18n/ru";
import { MAX_MAJORS, profileMajors } from "@/lib/profileConst";
import type { Profile } from "@/lib/types";
import { tr, trf } from "~/i18n";
import { track } from "~/lib/analytics";
import { api } from "~/lib/data";
import { openPath } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, type Theme } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { saveExplanation, saveMajors } from "./store";

// Результат профориентации (как CareerResultView сайта): код интересов, профиль по шести типам, объяснение
// (шаблон или Юни), сильные стороны, направления с причинами, профессиями и «что попробовать». Без процентов.

const FOX = require("../../../assets/renders/fox.webp");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const STRENGTH_RU = { strong: "сильная сторона", ok: "в порядке", weak: "стоит подтянуть" } as const;
const levelTone = (t: Theme, l: Direction["level"]) => (l === "strong" ? { fg: t.good, bg: t.goodBg } : l === "possible" ? { fg: t.accent, bg: t.infoBg } : { fg: t.muted, bg: t.fill });
const strengthTone = (t: Theme, l: keyof typeof STRENGTH_RU) => (l === "strong" ? { fg: t.good, bg: t.goodBg } : l === "weak" ? { fg: t.warn, bg: t.warnBg } : { fg: t.muted, bg: t.fill });

export function CareerResultView({ result: r, career, profile, onRestart }: { result: CareerResult; career: CareerState; profile: Profile; onRestart: () => void }) {
  const { t } = useTheme();
  const [more, setMore] = useState(false);
  const top = r.directions.slice(0, 3);
  const rest = r.directions.slice(3);
  return (
    <View style={{ gap: 16 }}>
      <Animated.View entering={FadeInDown.delay(60).duration(480)}>
        <Card enamel="navy" style={{ gap: 14 }}>
          <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)" }}>Твой код интересов</Txt>
          <View style={{ gap: 10 }}>
            {r.types.slice(0, 3).map((x, i) => (
              <View key={x} style={[styles.type, { backgroundColor: i === 0 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.06)", borderColor: i === 0 ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.1)" }]}>
                <View style={styles.row}>
                  <Txt noTranslate style={styles.letter}>{x}</Txt>
                  <Txt v="title" color="white">{RIASEC_INFO[x].name}</Txt>
                </View>
                <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }}>{RIASEC_INFO[x].about}</Txt>
              </View>
            ))}
          </View>
          {r.flat && (
            <View style={[styles.flat, { backgroundColor: "rgba(246,196,95,0.16)" }]}>
              <Txt v="small" style={{ color: "#f6c45f" }}>Интересы пока почти ровные — ни один тип заметно не выделяется. Так бывает: попробуй разные занятия и пройди тест снова через пару месяцев.</Txt>
            </View>
          )}
          <View style={{ gap: 10 }}>
            {RIASEC.map((x) => (
              <View key={x} style={{ gap: 5 }}>
                <View style={styles.between}>
                  <Txt v="small" color="white"><Txt v="small" color="white" noTranslate>{`${x} · `}</Txt>{RIASEC_INFO[x].name}</Txt>
                  <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>{INTEREST_LEVEL_RU[interestLevel(r.scores[x])]}</Txt>
                </View>
                <View style={[styles.track, { backgroundColor: "rgba(255,255,255,0.12)" }]}>
                  <View style={[styles.track, { width: `${Math.max(3, r.scores[x])}%`, backgroundColor: x === r.types[0] ? t.acc : "#8fa8ff" }]} />
                </View>
              </View>
            ))}
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(120).duration(480)}>
        <Explanation result={r} career={career} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(170).duration(480)}>
        <Card style={{ gap: 10 }}>
          <Txt v="h3">Сильные стороны</Txt>
          <Txt v="small" color="muted">Из того, что уже есть в аккаунте: оценки по предметам, SAT и IELTS (официальные и моки).</Txt>
          {r.strengths.length ? (
            r.strengths.map((s, i) => {
              const tone = strengthTone(t, s.level);
              return (
                <View key={s.skill} style={[styles.strength, i < r.strengths.length - 1 && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Txt v="title">{s.label}</Txt>
                    <Txt v="tiny" color="faint">{s.evidence.join(" · ")}</Txt>
                  </View>
                  <View style={[styles.pill, { backgroundColor: tone.bg }]}><Txt v="tiny" style={{ color: tone.fg }}>{STRENGTH_RU[s.level]}</Txt></View>
                </View>
              );
            })
          ) : (
            <Txt v="small">Оценок и результатов тестов пока нет — направления посчитаны только по интересам.</Txt>
          )}
          {(r.missing.includes("grades") || r.missing.includes("tests")) && (
            <View style={styles.wrap}>
              {r.missing.includes("grades") && <Small title="Добавить оценки" icon="book" onPress={() => router.push("/profile/grades" as Href)} />}
              {r.missing.includes("tests") && <Small title="Пройти мок" icon="timer" onPress={() => router.push("/mocks" as Href)} />}
            </View>
          )}
        </Card>
      </Animated.View>

      <View style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Txt v="h3">Направления для тебя</Txt>
          <Txt v="small" color="muted">Порядок считает код: интересы, профильные предметы и опыт. Причины — под каждым направлением.</Txt>
        </View>
        {top.map((d, i) => (
          <Animated.View key={d.major} entering={FadeInDown.delay(220 + i * 60).duration(480)}>
            <DirectionCard d={d} first={i === 0} profile={profile} />
          </Animated.View>
        ))}
        {rest.length > 0 && (
          <Animated.View layout={LinearTransition}>
            <Card style={{ gap: 12, paddingVertical: 6 }}>
              <Press onPress={() => setMore(!more)} haptic="select" accessibilityRole="button" accessibilityState={{ expanded: more }} style={styles.more}>
                <Txt v="title" style={{ flex: 1 }}>{trf("Другие направления: #", rest.length)}</Txt>
                <View style={{ transform: [{ rotate: more ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={18} color={t.muted} /></View>
              </Press>
              {more && (
                <Animated.View entering={FadeIn.duration(250)} style={{ gap: 12, paddingBottom: 12 }}>
                  {rest.map((d) => <DirectionCard key={d.major} d={d} profile={profile} compact />)}
                </Animated.View>
              )}
            </Card>
          </Animated.View>
        )}
      </View>

      <Card style={{ gap: 12 }}>
        <Txt v="small"><Txt v="small" style={{ fontFamily: FONT.heavy }}>Это ориентир, а не вердикт. </Txt>Тест показывает, что тебе интересно сейчас, — интересы меняются. Проверь направление делом: олимпиадой, кружком, своим проектом. Выбор и подбор вузов всегда можно поменять в профиле.</Txt>
        <Small title="Пройти тест заново" icon="refresh" onPress={onRestart} />
      </Card>
    </View>
  );
}

/** Объяснение: сразу — по шаблону (без ИИ), по кнопке — личное от Юни (5 в день, иначе шаблон). */
function Explanation({ result: r, career }: { result: CareerResult; career: CareerState }) {
  const { t } = useTheme();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const saved = career.explanation?.code === r.code && career.explanation.source === "ai" ? career.explanation : null;
  const ask = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await api("/api/ai/career", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ summary: careerSummary(r) }) });
      const j = (await res.json().catch(() => ({}))) as { source?: "ai" | "rules"; text?: string; limited?: boolean };
      if (j.source === "ai" && j.text) {
        if (!(await saveExplanation(j.text, r.code))) setNote("Объяснение не сохранилось — проверь интернет.");
        track("career_test", { kind: "explain", ai: true });
      } else setNote(j.limited ? "Юни уже объяснял результат 5 раз сегодня — ниже объяснение по шаблону." : "Юни сейчас недоступен — ниже объяснение по шаблону.");
    } catch {
      setNote("Не получилось связаться с Юни — ниже объяснение по шаблону.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.row}>
        <Image source={FOX} style={{ width: 46, height: 46 }} contentFit="contain" />
        <Txt v="h3" style={{ flex: 1 }}>Что это значит</Txt>
      </View>
      <Txt noTranslate={Boolean(saved)}>{saved ? saved.text : careerTemplate(r)}</Txt>
      <Txt v="tiny" color="faint">{saved ? "Объяснил Юни (ИИ) по итогам, которые посчитал код." : "Объяснение по шаблону: итоги посчитал код."}</Txt>
      {note && <Txt v="tiny" style={{ color: t.warn }}>{note}</Txt>}
      {!saved && <Small title={busy ? "Юни думает…" : "Попросить Юни объяснить"} icon="spark" onPress={() => void ask()} disabled={busy} />}
    </Card>
  );
}

function DirectionCard({ d, first = false, compact = false, profile }: { d: Direction; first?: boolean; compact?: boolean; profile: Profile }) {
  const { t } = useTheme();
  const [done, setDone] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = profileMajors(profile);
  const isMain = profile.major === d.major;
  const inList = chosen.includes(d.major);
  const canAdd = !inList && chosen.length < MAX_MAJORS;
  const tone = levelTone(t, d.level);

  const save = async (patch: Pick<Profile, "major" | "majors">, kind: "main" | "add", msg: string) => {
    setBusy(true);
    const ok = await saveMajors(patch, d.major);
    setBusy(false);
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      track("career_test", { kind, major: d.major });
    }
    setDone(ok ? { ok, text: msg } : { ok, text: "Не сохранилось — проверь интернет и попробуй ещё раз." });
  };
  const makeMain = () => {
    const { patch, dropped } = makeMainMajor(profile, d.major);
    const run = () => void save(patch, "main", "Теперь это основное направление — подбор вузов и план пересчитаны.");
    if (!dropped) return run();
    Alert.alert(trf("Направлений уже #", MAX_MAJORS), trf("«#» уберём из профиля, чтобы освободить место. Продолжить?", tr(RU.majors[dropped])), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Продолжить"), onPress: run },
    ]);
  };
  const add = () => {
    const patch = addMajor(profile, d.major);
    if (patch) void save(patch, "add", "Добавили в направления — подбор покажет и эти программы.");
  };

  const body = (
    <View style={{ gap: 10 }}>
      <View style={styles.headRow}>
        <Txt v="h3" style={{ flex: 1 }}>{d.label}</Txt>
      </View>
      <View style={styles.wrap}>
        {isMain ? <View style={[styles.pill, { backgroundColor: t.blue }]}><Txt v="tiny" color="white">основное</Txt></View>
          : inList ? <View style={[styles.pill, { backgroundColor: t.infoBg }]}><Txt v="tiny" color="accent">в профиле</Txt></View> : null}
        <View style={[styles.pill, { backgroundColor: tone.bg }]}><Txt v="tiny" style={{ color: tone.fg }}>{DIRECTION_LEVEL_RU[d.level]}</Txt></View>
      </View>
      <Txt v="title">{cap(d.reasons[0])}</Txt>
      {d.reasons.slice(1).map((x) => (
        <View key={x} style={styles.bullet}>
          <View style={[styles.dot, { backgroundColor: t.faint }]} />
          <Txt v="small" color="muted" style={{ flex: 1 }}>{cap(x)}</Txt>
        </View>
      ))}
      {d.cautions.map((c) => (
        <View key={c} style={styles.bullet}>
          <Icon name="help" size={16} color={t.warn} />
          <Txt v="small" style={{ flex: 1, color: t.warn }}>{c}</Txt>
        </View>
      ))}

      <Txt v="eyebrow" color="faint" style={{ marginTop: 4 }}>Профессии</Txt>
      <View style={styles.wrap}>
        {d.professions.map((p) => <View key={p.name} style={[styles.prof, { backgroundColor: t.fill }]}><Txt v="small">{p.name}</Txt></View>)}
      </View>

      {!compact && (
        <>
          <Txt v="eyebrow" color="faint" style={{ marginTop: 4 }}>Что попробовать</Txt>
          <View>
            {d.tries.map((x, i) => (
              <Press key={x.title} onPress={() => openPath(x.href, x.title)} haptic="select" scale={0.98} accessibilityRole="link"
                style={[styles.tryRow, i < d.tries.length - 1 && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="title">{x.title}</Txt>
                  <Txt v="tiny" color="faint">{x.text}</Txt>
                </View>
                <Icon name="chevron" size={16} color={t.faint} />
              </Press>
            ))}
          </View>
        </>
      )}

      <View style={{ gap: 8, marginTop: 4 }}>
        {!isMain && <Button title="Сделать основным направлением" onPress={makeMain} loading={busy} />}
        <View style={styles.wrap}>
          {canAdd && <Small title="Добавить направлением" icon="plus" onPress={add} disabled={busy} />}
          <Small title="Программы по направлению" icon="grad" onPress={() => router.push({ pathname: "/programs", params: { major: d.major } } as unknown as Href)} />
        </View>
      </View>
      {!isMain && !inList && !canAdd && <Txt v="tiny" color="faint">{trf("Выбрано уже # направления — лишнее можно убрать в профиле.", MAX_MAJORS)}</Txt>}
      {done && <Animated.View entering={FadeIn.duration(250)}><Txt v="small" style={{ color: done.ok ? t.good : t.bad, fontFamily: FONT.bold }}>{done.text}</Txt></Animated.View>}
    </View>
  );
  if (compact) return <View style={[styles.compact, { borderColor: t.line }]}>{body}</View>;
  return <Card style={first ? { borderColor: t.accent, borderWidth: 2 } : undefined}>{body}</Card>;
}

function Small({ title, icon, onPress, disabled }: { title: string; icon: "book" | "timer" | "refresh" | "spark" | "plus" | "grad"; onPress: () => void; disabled?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} haptic="select" scale={0.96} accessibilityRole="button"
      style={[styles.small, { borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface, opacity: disabled ? 0.55 : 1 }]}>
      <Icon name={icon} size={16} color={t.accent} />
      <Txt v="small" style={{ color: t.ink }}>{title}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  headRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  type: { borderRadius: 18, borderWidth: 1, padding: 13, gap: 5 },
  letter: { fontFamily: FONT.heavy, fontSize: 28, lineHeight: 32, color: "#ffb38a" },
  flat: { borderRadius: 14, padding: 11 },
  track: { height: 7, borderRadius: 4 },
  strength: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  bullet: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  prof: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  tryRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingVertical: 8 },
  more: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 },
  compact: { borderTopWidth: 1, paddingTop: 12 },
  small: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 42, paddingHorizontal: 13, borderRadius: 13, borderWidth: 1, alignSelf: "flex-start" },
});
