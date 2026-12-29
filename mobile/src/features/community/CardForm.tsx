import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, Switch, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { cardDraft, cardPayload, hasContact, majorLabel, splitList, type CardDraft } from "@/lib/communityView";
import { MAJORS } from "@/lib/profileConst";
import { tr } from "~/i18n";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { C, errText } from "./api";
import { goBack, toast } from "./format";
import { Glyph } from "./glyphs";
import { Avatar, Btn, Chips, Choice, Field, Meta, Note, Panel } from "./kit";
import { confirmUnblock } from "./safety";
import { Shell } from "./Shell";
import { getCommunity, loadMe, useCommunity } from "./store";

// Моя карточка участника (как форма на /community): только поля сайта — имя, класс, город, направление, навыки,
// кого ищу, о себе, видна ли в поиске. Контактов нет; похожее на телефон или адрес — предупреждение до сохранения.

const GRADES: { key: number; label: string }[] = [
  { key: 0, label: "не указывать" },
  ...[8, 9, 10, 11].map((g) => ({ key: g, label: `${g} класс` })),
  { key: 12, label: "1 курс" },
  { key: 13, label: "2 курс" },
];

export function CardFormScreen() {
  const c = useCommunity();
  useEffect(() => { if (!getCommunity().me) void loadMe(); }, []);
  if (!c.me) {
    return (
      <Shell>
        {c.meError ? <Note kind="bad">{c.meError}</Note> : (
          <>
            <Skeleton w="60%" h={28} />
            <Card style={{ gap: 14 }}><Skeleton h={50} r={15} /><Skeleton h={50} r={15} /><Skeleton h={110} r={15} /></Card>
          </>
        )}
      </Shell>
    );
  }
  return <Form key={c.me.profile?.userId ?? "new"} />;
}

function Form() {
  const { t } = useTheme();
  const c = useCommunity();
  const { me: account } = useData();
  const p = c.me?.profile ?? null;
  const [f, setF] = useState<CardDraft>(() => cardDraft(p, account?.data.profile, account?.data.contact?.fullName || account?.user.name));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (patch: Partial<CardDraft>) => setF((x) => ({ ...x, ...patch }));
  const skills = splitList(f.skills);
  const contact = hasContact(f.name, f.city, f.skills, f.lookingFor, f.bio);
  const ok = f.name.trim().length >= 2;
  const grades = f.grade && !GRADES.some((g) => g.key === f.grade) ? [...GRADES, { key: f.grade, label: f.grade <= 11 ? `${f.grade} класс` : `${f.grade - 11} курс` }] : GRADES;

  async function save(force = false) {
    if (!ok) return;
    if (contact && !force) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return Alert.alert(tr("Похоже на контакт"), tr("В карточке телефон, адрес, почта или ник в мессенджере? Её видят все участники комьюнити — лучше общаться внутри UniHelper."), [
        { text: tr("Исправить"), style: "cancel" },
        { text: tr("Всё равно сохранить"), onPress: () => void save(true) },
      ]);
    }
    setBusy(true);
    setMsg(null);
    const r = await C.saveCard(cardPayload(f));
    setBusy(false);
    if (!r.ok) return setMsg(errText(r, "Не удалось сохранить."));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await loadMe();
    toast("Карточка сохранена");
    goBack();
  }

  return (
    <Shell>
      <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 8 }}>
        <Txt v="eyebrow">Комьюнити</Txt>
        <Txt v="h1">{p ? "Моя карточка" : "Карточка участника"}</Txt>
        <Txt v="small" color="muted">Так тебя увидят другие. Достаточно имени и первой буквы фамилии. Телефон и почта здесь не нужны и не показываются.</Txt>
      </Animated.View>

      {/* Живой предпросмотр: так карточка выглядит в разделе «Люди». */}
      <Card enamel="navy" style={{ gap: 10 }}>
        <View style={styles.row}>
          <Avatar name={f.name || "U"} id={p?.userId ?? "me"} size={50} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="title" color="white" noTranslate numberOfLines={1}>{f.name.trim() || tr("Твоё имя")}</Txt>
            <Meta p={{ grade: f.grade, city: f.city || null, major: f.major || null }} color="white" style={{ opacity: 0.75 }} />
          </View>
          <View style={[styles.vis, { backgroundColor: f.visible ? NIGHT.goodBg : "rgba(255,255,255,0.1)" }]}>
            <Glyph name={f.visible ? "eye" : "eyeOff"} size={15} color={f.visible ? NIGHT.good : "rgba(255,255,255,0.7)"} width={2.2} />
          </View>
        </View>
        {f.lookingFor.trim() ? <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }} numberOfLines={2}><Txt v="small" style={{ color: NIGHT.eyebrow }}>Ищет: </Txt><Txt v="small" noTranslate style={{ color: "rgba(255,255,255,0.85)" }}>{f.lookingFor}</Txt></Txt> : null}
      </Card>

      <Panel>
        <Field label="Имя" value={f.name} onChangeText={(v) => set({ name: v })} max={60} placeholder={tr("Азиз К.")} autoCapitalize="words" />
        <Field label="Город" value={f.city} onChangeText={(v) => set({ city: v })} max={60} placeholder={tr("Ташкент")} autoCapitalize="words" />
        <View style={{ gap: 8 }}>
          <Txt v="small">Класс или курс</Txt>
          <Choice items={grades} value={f.grade ?? 0} onChange={(k) => set({ grade: k || null })} />
        </View>
        <View style={{ gap: 8 }}>
          <Txt v="small">Направление</Txt>
          <Choice items={[{ key: "", label: "не указывать" }, ...MAJORS.map((m) => ({ key: m as string, label: majorLabel(m) ?? m }))]} value={f.major} onChange={(k) => set({ major: k })} />
        </View>
      </Panel>

      <Panel>
        <Field label="Навыки через запятую" value={f.skills} onChangeText={(v) => set({ skills: v })} max={400} placeholder={tr("Python, дизайн в Figma, дебаты, английский B2")}
          hint={skills.length ? undefined : "До 12 навыков — по ним тебя найдут в поиске."} />
        {skills.length > 0 && <Chips items={skills} />}
        <Field label="Кого или что ищу" value={f.lookingFor} onChangeText={(v) => set({ lookingFor: v })} max={200} placeholder={tr("Команду на хакатон, партнёра для подготовки к IELTS…")} />
        <Field label="О себе" value={f.bio} onChangeText={(v) => set({ bio: v })} max={600} multiline placeholder={tr("Чем занимаешься, что умеешь, чему хочешь научиться")} />
      </Panel>

      <Panel style={styles.switchRow}>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title">Показывать меня в поиске людей</Txt>
          <Txt v="tiny" color="faint">{f.visible ? "Тебя найдут по навыкам и интересам и смогут написать." : "Тебя не будет в разделе «Люди». Писать авторам проектов и вступать в организации — можно."}</Txt>
        </View>
        <Switch value={f.visible} onValueChange={(v) => set({ visible: v })} trackColor={{ true: t.blue, false: t.line2 }} thumbColor="#ffffff" accessibilityLabel={tr("Показывать меня в поиске людей")} />
      </Panel>

      {contact && <Note kind="warn">Похоже, в карточке телефон, адрес, почта или ник в мессенджере. Карточку видят все участники — лучше убрать.</Note>}
      {p?.hiddenByAdmin && <Note kind="bad">Карточка скрыта модератором: другие участники её не видят.</Note>}
      {msg && <Note kind="bad">{msg}</Note>}
      <Btn title={busy ? "Сохраняем…" : "Сохранить"} glyph="check" loading={busy} disabled={!ok} onPress={() => void save()} />

      {c.blocked.length > 0 && (
        <Panel>
          <View style={styles.row}>
            <Glyph name="ban" size={18} color={t.muted} />
            <Txt v="title" style={{ flex: 1 }}>Заблокированные</Txt>
            <Txt v="small" color="faint">{c.blocked.length}</Txt>
          </View>
          <Txt v="tiny" color="faint">Вы не видите друг друга в людях, проектах и чатах и не можете переписываться.</Txt>
          {c.blocked.map((id) => {
            const name = c.blockedNames[id] ?? c.profiles[id]?.name;
            return (
              <View key={id} style={[styles.blockedRow, { borderTopColor: t.line }]}>
                <Avatar name={name ?? "U"} id={id} size={36} />
                {name ? <Txt v="small" noTranslate numberOfLines={1} style={{ flex: 1 }}>{name}</Txt> : <Txt v="small" numberOfLines={1} style={{ flex: 1 }}>Участник</Txt>}
                <Btn small kind="ghost" title="Разблокировать" onPress={() => confirmUnblock(id, name ?? tr("Участник"))} />
              </View>
            );
          })}
        </Panel>
      )}
    </Shell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  vis: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  blockedRow: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, paddingTop: 10 },
});
