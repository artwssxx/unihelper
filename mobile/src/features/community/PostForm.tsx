import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { POST_KINDS, type PostKind } from "@/lib/community";
import { hasContact, myOpenPosts, splitList } from "@/lib/communityView";
import { LIMITS } from "@/lib/plans";
import { tr } from "~/i18n";
import { useData } from "~/lib/data";
import { Txt } from "~/ui/Txt";
import { C, errText } from "./api";
import { goBack, toast } from "./format";
import { Btn, Chips, Choice, Field, Note, Panel, PlanLimit } from "./kit";
import { Shell } from "./Shell";
import { rememberPosts, useCommunity } from "./store";
import { needCardAlert } from "./tabs";

// Новый проект «ищу команду», «учимся вместе» или вопрос (как форма на /community). Открытых проектов — по тарифу.

const TITLE_HINT: Record<PostKind, string> = {
  team: "Например: приложение для школьной библиотеки",
  study: "Например: готовимся к IELTS вместе, цель 7.0",
  question: "Твой вопрос",
};

export function PostFormScreen() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const { me: account } = useData();
  const c = useCommunity();
  const pro = account?.plan === "pro";
  const limit = LIMITS[pro ? "pro" : "free"].communityOpenPosts;
  const [kind, setKind] = useState<PostKind>(POST_KINDS.some((k) => k.id === params.kind) ? (params.kind as PostKind) : "team");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [roles, setRoles] = useState("");
  const [used, setUsed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [limitMsg, setLimitMsg] = useState<string | null>(null);

  // Сколько своих открытых проектов уже есть — для лимита тарифа (сервер проверит ещё раз).
  useEffect(() => {
    let off = false;
    C.posts().then((r) => {
      if (off || !r.ok) return;
      rememberPosts(r.data.items);
      setUsed(myOpenPosts(r.data.items));
    });
    return () => { off = true; };
  }, []);

  const full = used != null && used >= limit;
  const roleList = kind === "question" ? [] : splitList(roles);
  const contact = hasContact(title, body, roles);
  const ok = title.trim().length >= 4 && body.trim().length > 0 && !full;

  async function publish(force = false) {
    if (!ok) return;
    if (!c.hasCard) return needCardAlert();
    if (contact && !force) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return Alert.alert(tr("Похоже на контакт"), tr("В тексте телефон, адрес, почта или ник в мессенджере? Публикацию видят все участники — пусть тебе пишут здесь, в UniHelper."), [
        { text: tr("Исправить"), style: "cancel" },
        { text: tr("Всё равно опубликовать"), onPress: () => void publish(true) },
      ]);
    }
    setBusy(true);
    setMsg(null);
    const r = await C.createPost({ kind, title: title.trim(), body: body.trim(), roles: roleList });
    setBusy(false);
    if (!r.ok) {
      if (r.status === 402 || r.error === "limit") return setLimitMsg(r.message ?? `Открытых проектов может быть до ${limit}. Закрой старый или перейди на Pro.`);
      if (r.error === "no_profile") return needCardAlert(r.message);
      return setMsg(errText(r, "Не удалось опубликовать."));
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    toast("Опубликовано");
    goBack();
  }

  return (
    <Shell>
      <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 8 }}>
        <Txt v="eyebrow">Комьюнити</Txt>
        <Txt v="h1">Новая публикация</Txt>
        <Txt v="small" color="muted">Опиши идею и кого не хватает — программиста, дизайнера, спикера. Тебе напишут прямо здесь.</Txt>
      </Animated.View>

      <Panel>
        <View style={{ gap: 8 }}>
          <Txt v="small">Что публикуем</Txt>
          <Choice items={POST_KINDS.map((k) => ({ key: k.id as PostKind, label: k.label }))} value={kind} onChange={setKind} />
        </View>
        <Field label={kind === "question" ? "Вопрос" : "Заголовок"} value={title} onChangeText={setTitle} max={120} placeholder={TITLE_HINT[kind]}
          hint={title.trim().length > 0 && title.trim().length < 4 ? "Заголовок — от 4 символов." : undefined} />
        <Field label="Описание" value={body} onChangeText={setBody} max={2000} multiline minHeight={140} placeholder={tr("Что за идея, что уже есть, сколько времени нужно в неделю")} />
        {kind !== "question" && (
          <>
            <Field label="Кого ищем, через запятую" value={roles} onChangeText={setRoles} max={400} placeholder={tr("frontend, дизайнер, спикер")} />
            {roleList.length > 0 && <Chips items={roleList} tone="accent" />}
          </>
        )}
      </Panel>

      {contact && <Note kind="warn">Похоже, в тексте телефон, адрес или контакт. Публикацию видят все — пусть тебе пишут внутри UniHelper.</Note>}
      {limitMsg || full ? (
        <PlanLimit pro={pro} text={limitMsg ?? `Открытых проектов может быть до ${limit}. Закрой старый или перейди на Pro.`} />
      ) : (
        <Txt v="tiny" color="faint">{used == null ? `Открытых проектов на твоём тарифе: до ${limit}.` : `Открытых проектов на твоём тарифе: ${used} из ${limit}.`}</Txt>
      )}
      {!c.hasCard && c.me && <Note kind="plain" glyph="user">Чтобы публиковать, нужна карточка участника.</Note>}
      {msg && <Note kind="bad">{msg}</Note>}
      <Btn title={busy ? "Публикуем…" : "Опубликовать"} glyph="send" loading={busy} disabled={!ok} onPress={() => void publish()} />
    </Shell>
  );
}
