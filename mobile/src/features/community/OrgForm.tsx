import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { ORG_KINDS, type OrgKind } from "@/lib/community";
import { hasContact, myOrgs } from "@/lib/communityView";
import { LIMITS } from "@/lib/plans";
import { tr } from "~/i18n";
import { useData } from "~/lib/data";
import { Txt } from "~/ui/Txt";
import { C, errText } from "./api";
import { toast } from "./format";
import { Btn, Choice, Field, Note, Panel, PlanLimit } from "./kit";
import { paths } from "./nav";
import { Shell } from "./Shell";
import { loadChats, useCommunity } from "./store";
import { needCardAlert } from "./tabs";

// Новая организация: клуб, олимпиадная команда, волонтёрство… — со своим общим чатом. Сколько своих — по тарифу.

export function OrgFormScreen() {
  const { me: account } = useData();
  const c = useCommunity();
  const pro = account?.plan === "pro";
  const limit = LIMITS[pro ? "pro" : "free"].communityOrgs;
  const [name, setName] = useState("");
  const [kind, setKind] = useState<OrgKind>("club");
  const [city, setCity] = useState("");
  const [description, setDescription] = useState("");
  const [used, setUsed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [limitMsg, setLimitMsg] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    C.orgs().then((r) => { if (!off && r.ok) setUsed(myOrgs(r.data.items)); });
    return () => { off = true; };
  }, []);

  const full = used != null && used >= limit;
  const contact = hasContact(name, city, description);
  const ok = name.trim().length >= 3 && description.trim().length >= 10 && !full;

  async function create(force = false) {
    if (!ok) return;
    if (!c.hasCard) return needCardAlert();
    if (contact && !force) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return Alert.alert(tr("Похоже на контакт"), tr("В описании телефон, адрес, почта или ник в мессенджере? Организацию видят все участники — общайтесь в её общем чате."), [
        { text: tr("Исправить"), style: "cancel" },
        { text: tr("Всё равно создать"), onPress: () => void create(true) },
      ]);
    }
    setBusy(true);
    setMsg(null);
    const r = await C.createOrg({ name: name.trim(), kind, city: city.trim() || null, description: description.trim() });
    setBusy(false);
    if (!r.ok) {
      if (r.status === 402 || r.error === "limit") return setLimitMsg(r.message ?? `Можно создать до ${limit} организаций на вашем тарифе.`);
      if (r.error === "no_profile") return needCardAlert(r.message);
      return setMsg(errText(r, "Не удалось создать."));
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    toast("Организация создана");
    void loadChats();
    router.replace(paths.org(r.data.id) as Href);
  }

  return (
    <Shell>
      <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 8 }}>
        <Txt v="eyebrow">Комьюнити</Txt>
        <Txt v="h1">Новая организация</Txt>
        <Txt v="small" color="muted">Клуб, олимпиадная команда, волонтёрский или медиа-проект — со своим общим чатом участников.</Txt>
      </Animated.View>

      <Panel>
        <Field label="Название" value={name} onChangeText={setName} max={80} placeholder={tr("Клуб робототехники школы №110")}
          hint={name.trim().length > 0 && name.trim().length < 3 ? "Название — от 3 символов." : undefined} />
        <View style={{ gap: 8 }}>
          <Txt v="small">Тип</Txt>
          <Choice items={ORG_KINDS.map((k) => ({ key: k.id as OrgKind, label: k.label }))} value={kind} onChange={setKind} />
        </View>
        <Field label="Город" value={city} onChangeText={setCity} max={60} placeholder={tr("Ташкент или «онлайн»")} />
        <Field label="Чем занимаетесь" value={description} onChangeText={setDescription} max={1500} multiline minHeight={130} placeholder={tr("Цель, как часто встречаетесь, кого ждёте")}
          hint={description.trim().length > 0 && description.trim().length < 10 ? "Описание — от 10 символов." : undefined} />
      </Panel>

      {contact && <Note kind="warn">Похоже, в тексте телефон, адрес или контакт. Организацию видят все — общайтесь в её чате.</Note>}
      {limitMsg || full ? (
        <PlanLimit pro={pro} text={limitMsg ?? `Можно создать до ${limit} организаций на вашем тарифе.`} />
      ) : (
        <Txt v="tiny" color="faint">{`На твоём тарифе можно создать до ${limit}. Модератор может отметить организацию как проверенную.`}</Txt>
      )}
      {msg && <Note kind="bad">{msg}</Note>}
      <Btn title={busy ? "Создаём…" : "Создать"} glyph="plus" loading={busy} disabled={!ok} onPress={() => void create()} />
    </Shell>
  );
}
