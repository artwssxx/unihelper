import Constants from "expo-constants";
import { Image } from "expo-image";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { KIND_HINT, KIND_LABEL, REPLY_MAX, STATUS_LABEL, SUPPORT_KINDS, supportError, TEXT_MAX, ticketNo, type SupportKind, type SupportTicket } from "@/lib/support";
import { tr, useLang } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Screen } from "~/ui/Screen";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";
import { loadTickets, pickShot, sendFollowUp, sendTicket, type Shot } from "./api";

// «Сообщить о проблеме» — как /support сайта: тип, текст, скриншот по желанию; к обращению прикладываются экран,
// версия приложения и язык. Ниже — мои обращения с ответами команды; в открытое можно дописать.

const TZ = "Asia/Tashkent";
const when = (iso: string) => fmtDate(iso, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: TZ });

export default function SupportScreen() {
  const { t } = useTheme();
  const lang = useLang();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [kind, setKind] = useState<SupportKind>("bug");
  const [text, setText] = useState("");
  const [shot, setShot] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [items, setItems] = useState<SupportTicket[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pulling, setPulling] = useState(false);

  const apply = useCallback((list: SupportTicket[] | null) => {
    if (list) setItems(list);
    else setItems((cur) => cur ?? []);
    setFailed(!list);
  }, []);
  const load = useCallback(() => loadTickets().then(apply), [apply]);
  useEffect(() => {
    let off = false;
    loadTickets().then((list) => { if (!off) apply(list); });
    return () => { off = true; };
  }, [apply]);

  const pick = async () => {
    const r = await pickShot();
    if (!r) return;
    if (r.error) return setError(r.error);
    setError("");
    setShot(r.shot ?? null);
  };
  const submit = async () => {
    if (busy) return;
    if (text.trim().length < 5) return setError(tr("Опиши подробнее — хотя бы пару слов."));
    setBusy(true);
    setError("");
    const r = await sendTicket({ kind, text, shot, from: typeof from === "string" && from.startsWith("/") ? from : "/more" });
    setBusy(false);
    if (!r.ok) return setError(tr(supportError(r.error)));
    setText("");
    setShot(null);
    setSent(true);
    setItems((cur) => [r.ticket, ...(cur ?? [])]);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace("/more" as Href));

  return (
    <Screen onRefresh={async () => { setPulling(true); await load(); setPulling(false); }} refreshing={pulling}>
      <View style={styles.head}>
        <Press onPress={back} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel="Назад" style={[styles.round, { backgroundColor: t.surface, borderColor: t.line2 }]}>
          <Icon name="back" size={21} color={t.ink} />
        </Press>
        <Txt v="h2" style={{ flex: 1 }} accessibilityRole="header">Поддержка</Txt>
      </View>
      <Txt v="small" color="muted">Нашёл ошибку, есть идея или вопрос по оплате — напиши нам. Ответ придёт сюда, в уведомления и в Telegram-бот, если он подключён.</Txt>

      {sent && (
        <Animated.View entering={FadeIn.duration(220)} style={[styles.note, { backgroundColor: t.goodBg }]}>
          <Icon name="check" size={18} color={t.good} />
          <Txt v="small" style={{ flex: 1, color: t.good }}>Обращение отправлено. Команда ответит здесь.</Txt>
        </Animated.View>
      )}

      <Card style={{ gap: 14 }}>
        <Txt v="h3">Сообщить о проблеме</Txt>
        <Segmented items={SUPPORT_KINDS.map((k) => ({ key: k, label: KIND_LABEL[k] }))} value={kind} onChange={setKind} />
        <View style={[styles.box, { backgroundColor: t.fill, borderColor: t.line2 }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={TEXT_MAX}
            textAlignVertical="top"
            placeholder={tr(KIND_HINT[kind], lang)}
            placeholderTextColor={t.faint}
            accessibilityLabel={tr("Текст обращения", lang)}
            selectionColor={t.accent}
            cursorColor={t.accent}
            style={[styles.input, { color: t.ink }]}
          />
          <Txt v="tiny" color="faint" noTranslate style={{ alignSelf: "flex-end" }}>{`${text.length} / ${TEXT_MAX}`}</Txt>
        </View>
        {shot ? (
          <View style={[styles.shot, { borderColor: t.line2 }]}>
            <Image source={{ uri: shot.uri }} style={styles.thumb} contentFit="cover" />
            <Txt v="small" numberOfLines={1} noTranslate style={{ flex: 1 }}>{shot.name}</Txt>
            <Press onPress={() => setShot(null)} haptic="select" accessibilityRole="button" accessibilityLabel="Убрать скриншот" style={styles.iconBtn}>
              <Icon name="close" size={18} color={t.muted} />
            </Press>
          </View>
        ) : (
          <Press onPress={() => void pick()} haptic="select" accessibilityRole="button" style={[styles.attach, { borderColor: t.line2, backgroundColor: t.fill }]}>
            <Icon name="plus" size={18} color={t.accent} />
            <Txt v="title" color="accent">Прикрепить скриншот</Txt>
          </Press>
        )}
        <Txt v="tiny" color="faint">{`Вместе с сообщением отправим экран, версию приложения ${Constants.expoConfig?.version ?? ""} и язык. Номер карты и пароли не пиши.`}</Txt>
        {error ? <Txt v="small" style={{ color: t.bad }}>{error}</Txt> : null}
        <Button title={busy ? "Отправляем…" : "Отправить"} loading={busy} onPress={() => void submit()} />
      </Card>

      <Txt v="h3" style={{ marginTop: 4 }}>Мои обращения</Txt>
      {items === null ? (
        <ActivityIndicator color={t.accent} />
      ) : items.length === 0 ? (
        <Txt v="small" color="muted">{failed ? "Не удалось загрузить обращения — потяни экран вниз, чтобы обновить." : "Обращений пока нет. Ответ команды на новое обращение появится здесь."}</Txt>
      ) : (
        items.map((x, i) => (
          <Animated.View key={x.id} entering={FadeInDown.delay(i * 40).duration(300)}>
            <TicketCard x={x} onChange={() => void load()} />
          </Animated.View>
        ))
      )}
    </Screen>
  );
}

function TicketCard({ x, onChange }: { x: SupportTicket; onChange: () => void }) {
  const { t } = useTheme();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tone = x.status === "open" ? { fg: t.warn, bg: t.warnBg } : x.status === "answered" ? { fg: t.good, bg: t.goodBg } : { fg: t.muted, bg: t.fill };
  const send = async () => {
    if (busy) return;
    if (reply.trim().length < 5) return setError(tr("Напиши хотя бы пару слов.", lang));
    setBusy(true);
    const r = await sendFollowUp(x.id, reply);
    setBusy(false);
    if (!r.ok) return setError(tr(supportError(r.error), lang));
    setReply("");
    setOpen(false);
    setError("");
    onChange();
  };
  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.row}>
        <View style={[styles.pill, { backgroundColor: t.infoBg }]}><Txt v="tiny" style={{ color: t.accent }}>{KIND_LABEL[x.kind]}</Txt></View>
        <View style={[styles.pill, { backgroundColor: tone.bg }]}><Txt v="tiny" style={{ color: tone.fg }}>{STATUS_LABEL[x.status]}</Txt></View>
        <Txt v="tiny" color="faint" style={{ marginLeft: "auto" }}>{`№${ticketNo(x.id)} · ${when(x.created_at)}`}</Txt>
      </View>
      <Txt noTranslate>{x.text}</Txt>
      {x.has_screenshot && <Txt v="tiny" color="faint">Скриншот приложен</Txt>}
      {x.replies.map((r) => (
        <View key={r.id} style={[styles.reply, { backgroundColor: r.author === "staff" ? t.infoBg : t.fill }]}>
          <Txt v="tiny" color={r.author === "staff" ? "accent" : "faint"}>{r.author === "staff" ? "Команда UniHelper" : "Ты"}</Txt>
          <Txt v="small" noTranslate>{r.text}</Txt>
        </View>
      ))}
      {x.status !== "closed" &&
        (open ? (
          <View style={{ gap: 8 }}>
            <View style={[styles.box, { backgroundColor: t.fill, borderColor: t.line2, minHeight: 96 }]}>
              <TextInput value={reply} onChangeText={setReply} multiline autoFocus maxLength={REPLY_MAX} textAlignVertical="top" placeholder={tr("Уточнение или ответ команде", lang)} placeholderTextColor={t.faint} selectionColor={t.accent} cursorColor={t.accent} style={[styles.input, { color: t.ink, minHeight: 72 }]} />
            </View>
            {error ? <Txt v="small" style={{ color: t.bad }}>{error}</Txt> : null}
            <View style={styles.row}>
              <Button title="Отправить" loading={busy} onPress={() => void send()} style={{ flex: 1 }} />
              <Button title="Отмена" kind="ghost" onPress={() => { setOpen(false); setError(""); }} style={{ flex: 1 }} />
            </View>
          </View>
        ) : (
          <Press onPress={() => setOpen(true)} haptic="select" accessibilityRole="button" style={styles.more}>
            <Icon name="pen" size={16} color={t.accent} />
            <Txt v="small" color="accent">Дописать</Txt>
          </Press>
        ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  note: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, padding: 14 },
  box: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 4 },
  input: { minHeight: 120, fontFamily: FONT.regular, fontSize: 16, lineHeight: 23, padding: 0 },
  shot: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 1, padding: 8 },
  thumb: { width: 56, height: 56, borderRadius: 12 },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  attach: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, borderRadius: 16, borderWidth: 1, borderStyle: "dashed" },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  reply: { borderRadius: 14, padding: 12, gap: 4 },
  more: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, alignSelf: "flex-start" },
});
