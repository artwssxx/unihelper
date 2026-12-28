import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Alert, Modal, Pressable, Share, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, Extrapolation, FadeIn, FadeInDown, interpolate, runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FORMAT_LABEL, eventDescription, eventFormat, tagName, typeName, whenText, type EventItem } from "@/lib/content/events";
import { STATUS_LABEL, applicationsOpen, canEdit, canWithdraw, type ApplicationCfg } from "@/lib/eventForms";
import { eventJoinPath, eventShareUrl } from "@/lib/eventLinks";
import { profileMajors } from "@/lib/profileConst";
import { BadgeChip, eventBadges } from "~/features/events/EventCard";
import { EventCover, coverUrl } from "~/features/events/Cover";
import { EventText } from "~/features/events/EventText";
import { XIcon, type XIconName } from "~/features/events/icons";
import { RegisterSheet } from "~/features/events/RegisterSheet";
import { TicketSheet } from "~/features/events/TicketSheet";
import { cancelRegistration, loadRegs, useEventRegs, withdrawApplication, type EventRegistration, type Regs } from "~/features/events/regs";
import { eventPhase, isExample } from "~/features/events/when";
import { SITE } from "~/lib/config";
import { useData } from "~/lib/data";
import { openSite } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon, type IconName } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";

// Экран ивента: обложка на весь верх, когда/где/формат/организатор, описание и запись — строго как у ивента:
// у организатора (браузер), в UniHelper (билет с QR, отмена) или заявка (форма сайта внутри приложения).

type Action = { title: string; onPress: () => void; icon?: ReactNode };

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { me, content } = useData();
  const regs = useEventRegs();
  const e = content?.events.find((x) => x.id === id) ?? null;
  const [sheet, setSheet] = useState<"register" | "ticket" | null>(null);
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { void loadRegs(); }, []));

  const H = Math.round((width * 9) / 16) + ins.top + 24;
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (ev) => { scrollY.value = ev.contentOffset.y; } });
  const hero = useAnimatedStyle(() => {
    const y = scrollY.value;
    return { transform: [{ translateY: y < 0 ? y : y * 0.45 }, { scale: y < 0 ? 1 - y / H : 1 }] };
  });
  const coverProgress = useDerivedValue(() => interpolate(scrollY.value, [0, H], [0, -1], Extrapolation.CLAMP));
  const bar = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [H - 150, H - 90], [0, 1], Extrapolation.CLAMP) }));
  // Над обложкой значки строки состояния светлые; когда появилась шапка экрана — по теме.
  const [overHero, setOverHero] = useState(true);
  useAnimatedReaction(() => scrollY.value < H - 120, (v, prev) => { if (v !== prev) runOnJS(setOverHero)(v); });

  if (!e) {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 18, gap: 16 }}>
          <RoundButton icon="back" label="Назад" onPress={() => router.back()} plain />
          {!content ? (
            <>
              <Skeleton h={0} r={24} style={{ height: undefined, aspectRatio: 16 / 9 }} />
              <Skeleton w="40%" h={14} /><Skeleton w="90%" h={28} /><Skeleton w="70%" h={16} />
            </>
          ) : (
            <Card style={{ gap: 12 }}>
              <Txt v="h3">Ивент не найден</Txt>
              <Txt color="muted">Возможно, организатор убрал его из ленты. Посмотри другие ивенты.</Txt>
              <Button title="Все ивенты" onPress={() => router.replace("/events")} />
            </Card>
          )}
        </View>
      </View>
    );
  }

  const profile = me?.data.profile;
  const majors: string[] = profile ? profileMajors(profile) : [];
  const forYou = majors.some((m) => e.tags.includes(m));
  const badges = eventBadges(e, regs, forYou);
  const ph = eventPhase(e);
  const fmt = eventFormat(e);
  const reg = regs.regs[e.id];
  const activeReg = reg && reg.status !== "cancelled" ? reg : null;
  const attended = regs.attended.has(e.id);
  const app = regs.apps[e.id];
  const liveApp = app && app.status !== "cancelled" ? app : null;
  const cfg: ApplicationCfg | null = e.registrationMode === "application" && e.application ? e.application : null;
  const ticketReg: EventRegistration | null = activeReg ?? (regs.tickets[e.id] ? { status: "registered", ticket: regs.tickets[e.id], sharedFields: [], at: "" } : null);
  const shownTags = e.tags.filter((x) => x !== "any");
  const contact = (me?.data as { contact?: object } | undefined)?.contact;

  const openApplication = () => openSite(eventJoinPath(e.id), "Заявка");
  const share = () => Share.share({ message: `${e.title}\n${eventShareUrl(SITE, e.id)}`, title: e.title }).catch(() => {});

  const cancel = () =>
    Alert.alert("Отменить запись?", "Билет перестанет действовать. Записаться снова можно, пока есть места.", [
      { text: "Нет", style: "cancel" },
      {
        text: "Отменить запись",
        style: "destructive",
        onPress: async () => {
          if (!activeReg) return;
          setBusy(true);
          const ok = await cancelRegistration(e, activeReg);
          setBusy(false);
          Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error).catch(() => {});
          if (!ok) Alert.alert("Не получилось", "Проверь интернет и попробуй ещё раз.");
        },
      },
    ]);
  const withdraw = () =>
    Alert.alert("Отозвать заявку?", "Организатор увидит, что ты её отозвал(а).", [
      { text: "Нет", style: "cancel" },
      {
        text: "Отозвать",
        style: "destructive",
        onPress: async () => {
          if (!liveApp) return;
          setBusy(true);
          const ok = await withdrawApplication(liveApp.id);
          setBusy(false);
          if (!ok) Alert.alert("Не получилось", "Проверь интернет и попробуй ещё раз.");
        },
      },
    ]);

  // Главная кнопка внизу и подпись к ней — по способу записи (как карточка ивента на сайте).
  let action: Action | null = null;
  let note: string | null = null;
  if (attended) note = "Участие подтверждено организатором — ивент уже в твоём портфолио.";
  else if (ph.phase === "past") note = "Ивент уже прошёл.";
  else if (e.registrationMode === "external") {
    if (e.externalUrl) action = { title: "Регистрация у организатора", onPress: () => WebBrowser.openBrowserAsync(e.externalUrl as string).catch(() => {}), icon: <Icon name="external" size={18} color={t.onCta} /> };
    else note = "Регистрация — у организатора. Ссылку уточни в описании.";
  } else if (cfg) {
    const open = applicationsOpen(cfg, e.startsAt);
    if (liveApp?.status === "accepted" && ticketReg) action = { title: "Мой билет", onPress: () => setSheet("ticket"), icon: <XIcon name="ticket" size={18} color={t.onCta} /> };
    else if (liveApp && canEdit(liveApp.status)) {
      if (open) action = { title: liveApp.status === "needs_info" ? "Уточнить заявку" : "Изменить заявку", onPress: openApplication };
      else note = "Приём заявок закрыт — ждём решения организатора.";
    } else if (!liveApp) {
      if (open) action = { title: app?.status === "cancelled" ? "Подать заявку снова" : "Подать заявку", onPress: openApplication, icon: <XIcon name="doc" size={18} color={t.onCta} /> };
      else note = "Приём заявок закрыт.";
    }
  } else if (activeReg) action = { title: activeReg.status === "waitlist" ? "Моя запись" : "Мой билет", onPress: () => setSheet("ticket"), icon: <XIcon name="ticket" size={18} color={t.onCta} /> };
  else action = { title: e.registered >= e.capacity ? "В лист ожидания" : "Записаться", onPress: () => setSheet("register") };

  const until = cfg?.deadline ? new Date(cfg.deadline) : null;
  const deadlineText = until && !Number.isNaN(until.getTime()) ? until.toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Tashkent" }) : null;
  const showCapacity = !cfg && e.registrationMode === "unihelper" && e.capacity > 0 && ph.phase !== "past";
  const hasBottom = Boolean(action);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style={overHero || t.dark ? "light" : "dark"} />
      <Animated.View style={[styles.hero, { height: H }, hero]}>
        <EventCover e={e} progress={coverProgress} label={false} style={{ aspectRatio: undefined, height: H }} />
        <LinearGradient colors={["rgba(5,9,28,0.45)", "transparent"]} style={[styles.topShade, { height: ins.top + 70 }]} pointerEvents="none" />
        <LinearGradient colors={["transparent", t.bg]} style={styles.fade} pointerEvents="none" />
      </Animated.View>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: ins.bottom + (hasBottom ? 120 : 40), paddingHorizontal: 18, gap: 16 }}
      >
        {/* Прозрачная «крышка» над обложкой: нажатие открывает её крупно (сама обложка — под прокруткой). */}
        <Pressable onPress={() => setZoom(true)} disabled={!coverUrl(e)} accessibilityLabel="Открыть обложку крупно" style={{ height: H - 52, marginHorizontal: -18 }} />
        <Animated.View entering={FadeInDown.delay(60).duration(480)} style={{ gap: 10 }}>
          <View style={styles.chips}>
            <TypeChip e={e} />
            <View style={[styles.chip, { backgroundColor: t.fill, borderColor: t.line2 }]}>
              {fmt === "offline" ? <Icon name="pin" size={13} color={t.muted} /> : <XIcon name="wifi" size={13} color={t.muted} />}
              <Txt v="tiny" color="muted">{FORMAT_LABEL[fmt]}</Txt>
            </View>
          </View>
          <Txt v={e.title.length > 60 ? "h2" : "h1"}>{e.title}</Txt>
          {ph.phase !== "tba" && (
            <Txt v="title" style={{ color: ph.phase === "live" ? t.good : ph.phase === "past" ? t.faint : t.acc }}>{ph.label[0].toUpperCase() + ph.label.slice(1)}</Txt>
          )}
          {badges.length > 0 && <View style={styles.chips}>{badges.map((b) => <BadgeChip key={b.text} b={b} />)}</View>}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(130).duration(480)}>
          <Card style={{ gap: 14 }}>
            <Info icon="calendar" label="Когда" value={whenText(e)} />
            <Info xicon={fmt === "online" ? "wifi" : "building"} label="Где" value={fmt === "online" ? "Онлайн" : e.location || "Место уточняется"} />
            <Info icon="globe" label="Формат" value={FORMAT_LABEL[fmt]} />
            <Info xicon="users" label="Организатор" value={e.organizer} />
          </Card>
        </Animated.View>

        {showCapacity && <Animated.View entering={FadeInDown.delay(180).duration(480)}><Capacity e={e} /></Animated.View>}

        {(activeReg || attended || liveApp || cfg) && (
          <Animated.View entering={FadeInDown.delay(200).duration(480)}>
            <StatusCard e={e} regs={regs} cfg={cfg} activeReg={activeReg} past={ph.phase === "past"} busy={busy} onTicket={() => setSheet("ticket")} onCancel={cancel} onWithdraw={withdraw} deadline={deadlineText} />
          </Animated.View>
        )}

        {shownTags.length > 0 && (
          <Animated.View entering={FadeInDown.delay(230).duration(480)} style={{ gap: 10 }}>
            <Txt v="eyebrow">Направления</Txt>
            <View style={styles.chips}>
              {shownTags.map((x) => (
                <View key={x} style={[styles.chip, { backgroundColor: majors.includes(x) ? t.infoBg : t.fill, borderColor: t.line }]}>
                  <Txt v="tiny" style={{ color: majors.includes(x) ? t.accent : t.muted }}>{tagName(x)}</Txt>
                </View>
              ))}
            </View>
          </Animated.View>
        )}

        {eventDescription(e, "ru").trim() ? (
          <Animated.View entering={FadeInDown.delay(260).duration(480)} style={{ gap: 10 }}>
            <Txt v="eyebrow">Об ивенте</Txt>
            <EventText text={eventDescription(e, "ru")} />
          </Animated.View>
        ) : null}

        {isExample(e) && <Txt v="tiny" color="faint">Это демонстрационный ивент-пример, а не реальное мероприятие.</Txt>}

        <Animated.View entering={FadeIn.delay(320).duration(480)}>
          <Press onPress={share} haptic="select" scale={0.98} style={[styles.share, { borderColor: t.line2, backgroundColor: t.fill }]}>
            <XIcon name="share" size={18} color={t.accent} />
            <View style={{ flex: 1 }}>
              <Txt v="title" color="accent">Поделиться ивентом</Txt>
              <Txt v="tiny" color="faint">Друг откроет ссылку и сможет сразу записаться</Txt>
            </View>
          </Press>
        </Animated.View>
        {note && !hasBottom && <Txt v="small" color="faint" style={{ textAlign: "center" }}>{note}</Txt>}
      </Animated.ScrollView>

      <Animated.View style={[styles.bar, { paddingTop: ins.top, height: ins.top + 56, backgroundColor: t.bg, borderBottomColor: t.line }, bar]} pointerEvents="none">
        <Txt v="title" numberOfLines={1} style={{ marginHorizontal: 70, textAlign: "center" }}>{e.title}</Txt>
      </Animated.View>
      <View style={[styles.topButtons, { top: ins.top + 6 }]} pointerEvents="box-none">
        <RoundButton icon="back" label="Назад" onPress={() => router.back()} />
        <RoundButton xicon="share" label="Поделиться" onPress={share} />
      </View>

      {action && (
        <Animated.View entering={FadeInDown.delay(250).duration(500)} style={[styles.bottom, { paddingBottom: ins.bottom + 12 }]}>
          <LinearGradient colors={["transparent", t.bg, t.bg]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <Button title={action.title} onPress={action.onPress} icon={action.icon} loading={busy} />
          {note && <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>{note}</Txt>}
        </Animated.View>
      )}

      <RegisterSheet
        e={e}
        open={sheet === "register"}
        hasContact={Boolean(contact)}
        onClose={() => setSheet(null)}
        onDone={() => { setSheet(null); setTimeout(() => setSheet("ticket"), 320); }}
      />
      {ticketReg && <TicketSheet e={e} reg={ticketReg} open={sheet === "ticket"} onClose={() => setSheet(null)} />}
      <CoverZoom e={e} open={zoom} onClose={() => setZoom(false)} />
    </View>
  );
}

function TypeChip({ e }: { e: EventItem }) {
  const { t } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: t.infoBg, borderColor: "transparent" }]}>
      <Txt v="tiny" color="accent">{typeName(e)}</Txt>
    </View>
  );
}

function Info({ icon, xicon, label, value }: { icon?: IconName; xicon?: XIconName; label: string; value: string }) {
  const { t } = useTheme();
  return (
    <View style={styles.info}>
      <View style={[styles.infoIcon, { backgroundColor: t.infoBg }]}>
        {icon ? <Icon name={icon} size={19} color={t.accent} /> : xicon ? <XIcon name={xicon} size={19} color={t.accent} /> : null}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt v="tiny" color="faint">{label}</Txt>
        <Txt v="title">{value}</Txt>
      </View>
    </View>
  );
}

/** Места: полоска заполняется при появлении. */
function Capacity({ e }: { e: EventItem }) {
  const { t } = useTheme();
  const full = e.registered >= e.capacity;
  const pct = Math.min(1, e.registered / Math.max(1, e.capacity));
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(350, withTiming(pct, { duration: 900, easing: Easing.out(Easing.cubic) })); }, [pct, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Txt v="title">{full ? "Мест нет" : `Осталось мест: ${e.capacity - e.registered}`}</Txt>
        <Txt v="small" color="faint">{`${e.registered} из ${e.capacity}`}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.fill }]}>
        <Animated.View style={[styles.trackFill, { backgroundColor: full ? t.warn : t.blue }, fill]} />
      </View>
      {full && <Txt v="tiny" color="faint">Можно встать в лист ожидания: если кто-то отменит запись, ты перейдёшь в список участников.</Txt>}
    </Card>
  );
}

/** Состояние записи или заявки: статус, ответ организатора, билет, отмена и отзыв. */
function StatusCard({ e, regs, cfg, activeReg, past, busy, onTicket, onCancel, onWithdraw, deadline }: {
  e: EventItem; regs: Regs; cfg: ApplicationCfg | null; activeReg: EventRegistration | null; past: boolean; busy: boolean;
  onTicket: () => void; onCancel: () => void; onWithdraw: () => void; deadline: string | null;
}) {
  const { t } = useTheme();
  const attended = regs.attended.has(e.id);
  const app = regs.apps[e.id];
  const live = app && app.status !== "cancelled" ? app : null;
  if (attended)
    return (
      <Card style={[styles.status, { borderColor: t.good }]}>
        <View style={[styles.statusIcon, { backgroundColor: t.goodBg }]}><Icon name="check" size={20} color={t.good} width={2.6} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title">Участие подтверждено</Txt>
          <Txt v="small" color="muted">Организатор отметил тебя по билету — ивент появился в портфолио с пометкой «подтверждено».</Txt>
        </View>
      </Card>
    );
  if (cfg) {
    if (!live)
      return deadline && applicationsOpen(cfg, e.startsAt) ? (
        <Card style={styles.status}>
          <View style={[styles.statusIcon, { backgroundColor: t.infoBg }]}><XIcon name="doc" size={20} color={t.accent} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="title">Участие по заявке</Txt>
            <Txt v="small" color="muted">{`Заявки принимаются до ${deadline}. Организатор рассмотрит её и ответит здесь.`}</Txt>
          </View>
        </Card>
      ) : null;
    const good = live.status === "accepted", bad = live.status === "rejected";
    return (
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={[styles.statusIcon, { backgroundColor: good ? t.goodBg : bad ? t.badBg : t.infoBg }]}>
            {good ? <Icon name="check" size={20} color={t.good} width={2.6} /> : <XIcon name="doc" size={20} color={bad ? t.bad : t.accent} />}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="tiny" color="faint">Твоя заявка</Txt>
            <Txt v="title" style={{ color: good ? t.good : bad ? t.bad : t.ink }}>{STATUS_LABEL[live.status]}</Txt>
          </View>
          <Txt v="tiny" color="faint">{`обновлена ${new Date(live.updated_at).toLocaleDateString("ru-RU", { day: "numeric", month: "short", timeZone: "Asia/Tashkent" })}`}</Txt>
        </View>
        {live.reply ? (
          <View style={[styles.reply, { backgroundColor: t.fill, borderColor: t.line }]}>
            <Txt v="tiny" color="faint">Ответ организатора</Txt>
            <Txt v="small" selectable>{live.reply}</Txt>
          </View>
        ) : null}
        {good && <Txt v="tiny" color="faint">Покажи билет с QR на входе — организатор отметит присутствие, и участие появится в портфолио.</Txt>}
        {canWithdraw(live.status) && live.status !== "accepted" && (
          <Press onPress={onWithdraw} disabled={busy} haptic="select" style={styles.linkBtn}>
            <Txt v="small" style={{ color: t.bad }}>Отозвать заявку</Txt>
          </Press>
        )}
      </Card>
    );
  }
  if (!activeReg) return null;
  const wait = activeReg.status === "waitlist";
  return (
    <Card enamel="navy" style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.statusIcon, { backgroundColor: "rgba(246,196,95,0.14)" }]}><XIcon name="ticket" size={20} color={t.gold} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title" color="white">{wait ? "Ты в листе ожидания" : "Ты записан(а)"}</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.72)" }}>
            {past ? "Ивент прошёл. Когда организатор отметит присутствие, участие появится в портфолио." : wait ? "Освободится место — перейдёшь в участники автоматически." : "Билет с QR — покажи его на входе."}
          </Txt>
        </View>
      </View>
      {!past && <View style={{ flexDirection: "row", gap: 10 }}>
        <Press onPress={onTicket} haptic="select" style={[styles.enamelBtn, { backgroundColor: "rgba(255,255,255,0.14)" }]}>
          <XIcon name="ticket" size={16} color="#ffffff" />
          <Txt v="small" color="white">{wait ? "Моя запись" : "QR-билет"}</Txt>
        </Press>
        <Press onPress={onCancel} disabled={busy} haptic="select" style={[styles.enamelBtn, { borderWidth: 1, borderColor: "rgba(255,255,255,0.22)" }]}>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }}>Отменить запись</Txt>
        </Press>
      </View>}
    </Card>
  );
}

function RoundButton({ icon, xicon, label, onPress, plain }: { icon?: IconName; xicon?: XIconName; label: string; onPress: () => void; plain?: boolean }) {
  const { t } = useTheme();
  const color = plain ? t.ink : "#ffffff";
  return (
    <Press onPress={onPress} haptic="select" accessibilityLabel={label} style={[styles.round, { backgroundColor: plain ? t.fill : "rgba(8,14,40,0.48)", borderColor: plain ? t.line2 : "rgba(255,255,255,0.18)" }]}>
      {icon ? <Icon name={icon} size={21} color={color} /> : xicon ? <XIcon name={xicon} size={19} color={color} /> : null}
    </Press>
  );
}

/** Обложка крупно — целиком, на тёмном фоне. */
function CoverZoom({ e, open, onClose }: { e: EventItem; open: boolean; onClose: () => void }) {
  const ins = useSafeAreaInsets();
  const url = coverUrl(e);
  if (!url) return null;
  return (
    <Modal visible={open} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.zoom} onPress={onClose} accessibilityLabel="Закрыть">
        <Image source={{ uri: url }} contentFit="contain" style={StyleSheet.absoluteFill} />
      </Pressable>
      <View style={{ position: "absolute", right: 16, top: ins.top + 10 }}>
        <Press onPress={onClose} haptic="select" accessibilityLabel="Закрыть" style={[styles.round, { backgroundColor: "rgba(255,255,255,0.14)", borderColor: "rgba(255,255,255,0.2)" }]}>
          <XIcon name="close" size={20} color="#ffffff" />
        </Press>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  hero: { position: "absolute", left: 0, right: 0, top: 0, overflow: "hidden" },
  topShade: { position: "absolute", left: 0, right: 0, top: 0 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 110 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  info: { flexDirection: "row", alignItems: "center", gap: 12 },
  infoIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  track: { height: 8, borderRadius: 5, overflow: "hidden" },
  trackFill: { height: 8, borderRadius: 5 },
  status: { flexDirection: "row", alignItems: "center", gap: 12 },
  statusIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  reply: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 4 },
  linkBtn: { alignSelf: "flex-start", minHeight: 36, justifyContent: "center" },
  enamelBtn: { flex: 1, minHeight: 44, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 10 },
  share: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, padding: 14 },
  bar: { position: "absolute", left: 0, right: 0, top: 0, justifyContent: "center", borderBottomWidth: StyleSheet.hairlineWidth },
  topButtons: { position: "absolute", left: 14, right: 14, flexDirection: "row", justifyContent: "space-between" },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 26, gap: 8 },
  zoom: { flex: 1, backgroundColor: "rgba(5,8,20,0.94)" },
});
