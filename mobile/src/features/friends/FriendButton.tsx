import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { tr } from "~/i18n";
import { track } from "~/lib/analytics";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "~/ui/Txt";
import { errText } from "~/features/community/api";
import { toast } from "~/features/community/format";
import { Glyph } from "~/features/community/glyphs";
import { Btn } from "~/features/community/kit";
import { needCardAlert } from "~/features/community/tabs";
import { friendAction, loadFriends, relationWith, useFriends } from "./api";

/** «В друзья» на карточке участника (как кнопка в «Людях» на сайте): по тому, кто мы друг другу — заявка, принять, вы друзья. */
export function FriendButton({ userId, hasCard }: { userId: string; hasCard: boolean }) {
  const { t } = useTheme();
  const st = useFriends();
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!st.data && !st.notReady) void loadFriends(); }, [st.data, st.notReady]);
  const rel = relationWith(st.data, userId);
  if (!rel || st.notReady) return null;

  const run = async (action: "request" | "accept") => {
    // Карточку участника сервер создаёт сам из анкеты; без имени в анкете — просит заполнить карточку.
    void hasCard;
    setBusy(true);
    const r = await friendAction(action, userId);
    setBusy(false);
    if (!r.ok && (r as { error?: string }).error === "no_profile") return needCardAlert("Сначала заполни карточку участника — по ней друг поймёт, кто ты.");
    if (!r.ok) return Alert.alert(tr("Не получилось"), tr(errText(r)));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    track(action === "request" ? "friend_request" : "friend_accept", { source: "card" });
    toast(action === "request" ? "Заявка отправлена" : "Теперь вы друзья");
  };

  if (rel === "friends" || rel === "outgoing") {
    const friends = rel === "friends";
    return (
      <View style={[styles.tag, { backgroundColor: friends ? t.goodBg : t.fill }]}>
        <Glyph name={friends ? "check" : "send"} size={15} color={friends ? t.good : t.muted} width={2.3} />
        <Txt v="small" style={{ color: friends ? t.good : t.muted }}>{friends ? "Вы друзья" : "Заявка в друзья отправлена"}</Txt>
      </View>
    );
  }
  return rel === "incoming"
    ? <Btn kind="soft" title="Принять заявку в друзья" glyph="check" loading={busy} onPress={() => void run("accept")} />
    : <Btn kind="soft" title="В друзья" glyph="plus" loading={busy} onPress={() => void run("request")} />;
}

const styles = StyleSheet.create({
  tag: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 44, borderRadius: 15, paddingHorizontal: 14 },
});
