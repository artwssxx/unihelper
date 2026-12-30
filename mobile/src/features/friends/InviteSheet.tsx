import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Share, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { personMetaParts } from "@/lib/communityView";
import type { EventItem } from "@/lib/content/events";
import { eventShareUrl } from "@/lib/eventLinks";
import { matchPerson, namesLine, type EventPerson, type FriendsOnEvents, type InviteCandidate } from "@/lib/friends";
import { tr, trf, useLang } from "~/i18n";
import { track } from "~/lib/analytics";
import { SITE } from "~/lib/config";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Avatar } from "~/ui/Avatar";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { errText } from "~/features/community/api";
import { Sheet } from "~/features/events/Sheet";
import { F } from "./api";

// «Позвать друзей» на ивент (как InviteFriends сайта): друзья с галочками и поиском. Каждому выбранному — уведомление
// («<имя> зовёт тебя на ивент …») и сообщение в бот, если Telegram подключён. Одного друга на ивент зовём один раз,
// до 20 приглашений в сутки (сервер). Кто ещё не в UniHelper — ссылка на ивент.

type Status = "loading" | "ready" | "not_ready" | "no_card" | "error";

export function InviteSheet({ e, open, onClose }: { e: Pick<EventItem, "id" | "title">; open: boolean; onClose: () => void }) {
  const { t } = useTheme();
  const lang = useLang();
  const [data, setData] = useState<{ friends: InviteCandidate[]; left: number } | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Открыли заново — список с сервера заново, без прошлого выбора и итога.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStatus("loading");
      setResult(null);
      setErr(null);
      setPicked([]);
    }
  }
  useEffect(() => {
    if (!open) return;
    let off = false;
    F.inviteList(e.id).then((r) => {
      if (off) return;
      if (r.ok) { setData(r.data); setStatus("ready"); }
      else setStatus(r.error === "not_ready" ? "not_ready" : "error");
    });
    return () => { off = true; };
  }, [open, e.id]);

  const friends = data?.friends ?? [];
  const list = friends.filter((p) => matchPerson(p, q));
  const left = data?.left ?? 0;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= left ? p : [...p, id]));

  async function send() {
    setBusy(true);
    setErr(null);
    const r = await F.invite(e.id, picked);
    setBusy(false);
    if (!r.ok) {
      if (r.error === "no_profile") setStatus("no_card");
      return setErr(errText(r, "Не получилось позвать. Попробуй ещё раз."));
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    track("event_invite", { cards: r.data.sent });
    setResult(r.data.sent);
    setData((d) => (d ? { left: r.data.left, friends: d.friends.map((f) => (picked.includes(f.userId) ? { ...f, invited: true } : f)) } : d));
    setPicked([]);
  }
  const toFriends = () => { onClose(); setTimeout(() => router.push("/community/friends" as Href), 260); };
  const shareLink = () => Share.share({ message: `${e.title}\n${eventShareUrl(SITE, e.id)}`, title: e.title }).catch(() => {});

  return (
    <Sheet open={open} onClose={onClose} title="Позвать друзей">
      <Txt v="small" color="muted" noTranslate numberOfLines={2} style={{ marginTop: -10 }}>{e.title}</Txt>

      {result != null && (
        <Animated.View entering={FadeIn.duration(250)} style={[styles.note, { backgroundColor: t.goodBg }]}>
          <Icon name="check" size={16} color={t.good} />
          <Txt v="small" style={{ flex: 1, color: t.good }}>
            {result ? trf("Готово: позвали друзей — #. Им придёт уведомление в UniHelper и в Telegram, если он подключён.", result) : "Этих друзей ты уже звал(а) на этот ивент."}
          </Txt>
        </Animated.View>
      )}

      {status === "loading" && [0, 1, 2].map((i) => (
        <View key={i} style={styles.row}><Skeleton w={24} h={24} r={7} /><Skeleton w={42} h={42} r={21} /><View style={{ flex: 1, gap: 6 }}><Skeleton w="55%" h={14} /><Skeleton w="35%" h={10} /></View></View>
      ))}
      {status === "error" && <Txt v="small" style={{ color: t.bad }}>Не получилось загрузить друзей. Проверь интернет.</Txt>}
      {status === "not_ready" && <Txt v="small">Друзья появятся совсем скоро. Пока позови по ссылке — она ниже.</Txt>}
      {status === "no_card" && (
        <View style={{ gap: 10 }}>
          <Txt v="small">Сначала создай карточку участника — по ней друзья поймут, кто зовёт.</Txt>
          <Button kind="ghost" title="Открыть «Друзья»" onPress={toFriends} />
        </View>
      )}
      {status === "ready" && !friends.length && (
        <View style={[styles.empty, { borderColor: t.line2 }]}>
          <Txt v="title">Друзей пока нет</Txt>
          <Txt v="small" color="muted">Добавь одноклассников в разделе «Друзья» — и зови их на ивенты в пару касаний.</Txt>
          <Button kind="ghost" title="Найти друзей" icon={<Icon name="people" size={18} color={t.ink} />} onPress={toFriends} />
        </View>
      )}

      {status === "ready" && friends.length > 0 && (
        <View style={{ gap: 4 }}>
          {friends.length > 6 && (
            <View style={[styles.search, { backgroundColor: t.fill, borderColor: t.line2 }]}>
              <Icon name="search" size={17} color={t.faint} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr("Найти друга", lang)} placeholderTextColor={t.faint} style={[styles.input, { color: t.ink }]} autoCorrect={false} />
            </View>
          )}
          {list.map((p) => {
            const off = p.invited || p.going;
            const on = picked.includes(p.userId);
            const full = !on && !off && picked.length >= left;
            const meta = personMetaParts(p).map((x) => (x.user ? x.text : tr(x.text, lang))).join(" · ");
            return (
              <Press key={p.userId} onPress={() => toggle(p.userId)} disabled={off || full} haptic="select" scale={0.98} accessibilityRole="checkbox" accessibilityState={{ checked: on || off, disabled: off || full }}
                style={[styles.row, { opacity: off || full ? 0.55 : 1, backgroundColor: on ? t.infoBg : "transparent" }]}>
                <View style={[styles.box, { borderColor: on || off ? t.accent : t.line2, backgroundColor: on || off ? t.accent : "transparent" }]}>
                  {(on || off) && <Icon name="check" size={14} color={t.dark ? t.bg : "#fff"} width={3} />}
                </View>
                <Avatar avatar={p.avatar} name={p.name} size={42} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="title" noTranslate numberOfLines={1}>{p.name}</Txt>
                  <Txt v="tiny" color="faint" numberOfLines={1} noTranslate>{p.going ? tr("уже записан(а)", lang) : p.invited ? tr("уже позван(а)", lang) : meta}</Txt>
                </View>
              </Press>
            );
          })}
          {!list.length && <Txt v="small" color="muted" style={{ paddingVertical: 8 }}>Никого не нашли.</Txt>}
        </View>
      )}

      <View style={[styles.share, { backgroundColor: t.fill }]}>
        <Icon name="send" size={18} color={t.accent} />
        <Txt v="small" style={{ flex: 1 }}>Друг ещё не в UniHelper? Отправь ссылку — после входа он сразу попадёт на запись.</Txt>
        <Press onPress={shareLink} haptic="select" accessibilityRole="button" style={[styles.shareBtn, { borderColor: t.line2 }]}>
          <Txt v="small" color="accent">Ссылка</Txt>
        </Press>
      </View>

      {status === "ready" && friends.length > 0 && (
        <View style={{ gap: 8 }}>
          {err && <Txt v="small" style={{ color: t.bad }}>{err}</Txt>}
          <Button title={busy ? "Зовём…" : picked.length ? trf("Позвать: #", picked.length) : "Выбери друзей"} onPress={() => void send()} loading={busy} disabled={!picked.length} />
          <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>{left ? trf("Сегодня можно позвать ещё #", left) : "На сегодня приглашения закончились — продолжи завтра."}</Txt>
        </View>
      )}
    </Sheet>
  );
}

/** На экране ивента: кто из друзей позвал меня и кто из друзей записан — аватарами и именами (только друзья). */
export function EventFriends({ invitedBy, going }: { invitedBy?: EventPerson[]; going?: EventPerson[] }) {
  const { t } = useTheme();
  const rows = [
    invitedBy?.length ? { label: "Зовёт тебя", people: invitedBy } : null,
    going?.length ? { label: "Из друзей идут", people: going } : null,
  ].filter(Boolean) as { label: string; people: EventPerson[] }[];
  if (!rows.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r) => (
        <View key={r.label} style={styles.friendsRow}>
          <View style={{ flexDirection: "row" }}>
            {r.people.slice(0, 3).map((p, i) => (
              <View key={p.userId} style={[styles.stack, { marginLeft: i ? -10 : 0, borderColor: t.bg }]}>
                <Avatar avatar={p.avatar} name={p.name} size={28} />
              </View>
            ))}
          </View>
          <Txt v="small" style={{ flex: 1 }}>
            <Txt v="small" style={{ fontFamily: FONT.heavy }}>{`${r.label}: `}</Txt>
            <Txt v="small" noTranslate>{namesLine(r.people.map((p) => p.name))}</Txt>
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** Друзья на ивентах (/api/friends/events) — один запрос на экран; до миграции и без друзей — пусто. */
export function useFriendsOnEvents(): FriendsOnEvents | null {
  const [d, setD] = useState<FriendsOnEvents | null>(null);
  useEffect(() => {
    let off = false;
    F.onEvents().then((r) => { if (!off && r.ok) setD({ invitedBy: r.data.invitedBy ?? {}, going: r.data.going ?? {} }); });
    return () => { off = true; };
  }, []);
  return d;
}

const styles = StyleSheet.create({
  note: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 14, padding: 11 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, borderRadius: 16, paddingHorizontal: 8 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  empty: { borderWidth: 1, borderStyle: "dashed", borderRadius: 20, padding: 16, gap: 8 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, minHeight: 46, marginBottom: 6 },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 15, paddingVertical: 10 },
  share: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, padding: 12 },
  shareBtn: { borderWidth: 1, borderRadius: 12, minHeight: 38, paddingHorizontal: 12, justifyContent: "center" },
  friendsRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stack: { borderWidth: 2, borderRadius: 16 },
});
