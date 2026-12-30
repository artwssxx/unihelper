import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { cardDraft, cardPayload } from "@/lib/communityView";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { C, errText } from "./api";
import { go } from "./format";
import { Glyph } from "./glyphs";
import { Avatar, Meta, Note } from "./kit";
import { paths } from "./nav";
import { loadMe, useCommunity } from "./store";

// Моя карточка участника над вкладками: как её видят другие, видна ли в поиске; нет карточки — создать в одно нажатие
// (имя и первая буква фамилии, класс, город и направление — из анкеты; телефон и почта не показываются).

export function MyCard() {
  const { t } = useTheme();
  const c = useCommunity();
  const { me: account } = useData();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!c.me) {
    if (c.meError) {
      return (
        <Note kind="bad" glyph="alert" action={
          <Press onPress={() => void loadMe()} haptic="select" style={[styles.retry, { borderColor: t.bad }]}><Txt v="small" style={{ color: t.bad }}>Попробовать снова</Txt></Press>
        }>{c.meError}</Note>
      );
    }
    return (
      <Card enamel="navy" style={{ gap: 12 }}>
        <View style={styles.row}><Skeleton w={52} h={52} r={26} /><View style={{ flex: 1, gap: 8 }}><Skeleton w="55%" h={16} /><Skeleton w="40%" h={11} /></View></View>
      </Card>
    );
  }

  const p = c.me.profile;
  if (p) {
    return (
      <Animated.View entering={FadeInDown.duration(420)}>
        <Press onPress={() => go(paths.card())} scale={0.985} haptic="select" accessibilityRole="button" accessibilityLabel="Моя карточка участника">
          <Card enamel="navy" style={{ gap: 14 }}>
            <View style={styles.row}>
              <Avatar name={p.name} id={p.userId} avatar={p.avatar} size={54} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)" }}>Моя карточка</Txt>
                <Txt v="h3" color="white" noTranslate numberOfLines={1}>{p.name}</Txt>
                <Meta p={p} color="white" style={{ opacity: 0.75 }} />
              </View>
              <View style={styles.edit}><Glyph name="pen" size={17} color="#fff" /></View>
            </View>
            <View style={styles.wrap}>
              <View style={[styles.pill, { backgroundColor: p.visible ? NIGHT.goodBg : "rgba(255,255,255,0.1)" }]}>
                <Glyph name={p.visible ? "eye" : "eyeOff"} size={14} color={p.visible ? NIGHT.good : "rgba(255,255,255,0.7)"} width={2.2} />
                <Txt v="tiny" style={{ color: p.visible ? NIGHT.good : "rgba(255,255,255,0.75)" }}>{p.visible ? "видна в поиске" : "скрыта из поиска"}</Txt>
              </View>
              {c.blocked.length > 0 && (
                <View style={[styles.pill, { backgroundColor: "rgba(255,255,255,0.1)" }]}>
                  <Glyph name="ban" size={13} color="rgba(255,255,255,0.75)" width={2.2} />
                  <Txt v="tiny" style={{ color: "rgba(255,255,255,0.75)" }}>{`заблокировано: ${c.blocked.length}`}</Txt>
                </View>
              )}
            </View>
            {p.hiddenByAdmin && <Txt v="small" style={{ color: NIGHT.bad }}>Карточка скрыта модератором.</Txt>}
          </Card>
        </Press>
      </Animated.View>
    );
  }

  // Карточки нет — короткий блок вместо формы: данные из анкеты уже подставлены.
  const d = cardDraft(null, account?.data.profile, account?.data.contact?.fullName || account?.user.name);
  const ok = d.name.trim().length >= 2;
  async function create() {
    setBusy(true);
    setMsg(null);
    const r = await C.saveCard(cardPayload(d));
    setBusy(false);
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      void loadMe();
    } else setMsg(errText(r, "Не удалось сохранить."));
  }
  return (
    <Animated.View entering={FadeInDown.duration(420)}>
      <Card enamel="blue" style={{ gap: 14 }}>
        <View style={styles.row}>
          <Avatar name={d.name || "U"} id="me" size={54} />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="h3" color="white">Создай карточку участника</Txt>
            {ok ? (
              <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }}>
                <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }}>Так тебя увидят: </Txt>
                <Txt v="small" color="white" noTranslate>{d.name}</Txt>
              </Txt>
            ) : (
              <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }}>Укажи имя — остальное подставим из анкеты.</Txt>
            )}
            {ok && <Meta p={{ grade: d.grade, city: d.city || null, major: d.major || null }} color="white" style={{ opacity: 0.75 }} />}
          </View>
        </View>
        <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }}>Телефон и почта не показываются. Без карточки можно смотреть, но нельзя писать и публиковать.</Txt>
        <View style={styles.row}>
          <Press onPress={() => go(paths.card())} haptic="select" accessibilityRole="button" style={[styles.btn, { backgroundColor: "rgba(255,255,255,0.14)" }]}>
            <Txt v="small" color="white">Изменить</Txt>
          </Press>
          {ok && (
            <Press onPress={create} disabled={busy} haptic="medium" accessibilityRole="button" style={[styles.btn, { backgroundColor: NIGHT.ink, flex: 1 }]}>
              <Txt v="small" style={{ color: NIGHT.bg }}>{busy ? "Создаём…" : "Создать карточку"}</Txt>
            </Press>
          )}
        </View>
        {msg && <Txt v="small" style={{ color: NIGHT.bad }}>{msg}</Txt>}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  wrap: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  edit: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  btn: { minHeight: 44, borderRadius: 14, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  retry: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, minHeight: 36, justifyContent: "center", marginLeft: 26 },
});
