import { router, useIsFocused, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import { appRouteFor } from "@/lib/appRoutes";
import { localizeNotice } from "@/lib/noticeText";
import { AIcon, type AIconName } from "~/features/applications/icons";
import { OrgText } from "~/features/applications/kit";
import { MyApplicationsList, useMyApplications } from "~/features/applications/MyApplications";
import { loadRegs } from "~/features/events/regs";
import { tr } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Screen } from "~/ui/Screen";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Floating } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { clearRecent, markAllRead, refreshNotifications, useNotifications, type Notice } from "./store";

// Уведомления: ответы организаторов по заявкам и другие события аккаунта (как /notifications сайта) и «Мои заявки».
// Открыл список — всё прочитано (как на сайте), но новые за этот визит остаются подсвечены.
// Нажатие открывает нужный экран приложения; ссылки, для которых экрана нет, просто не нажимаются.

type View_ = "inbox" | "apps";
const TZ = "Asia/Tashkent";
const dayKey = (iso: string) => {
  const p = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ }).formatToParts(new Date(iso));
  return ["year", "month", "day"].map((k) => p.find((x) => x.type === k)?.value ?? "").join("-");
};

function dayTitle(iso: string): string {
  const k = dayKey(iso);
  if (k === dayKey(new Date().toISOString())) return "Сегодня";
  if (k === dayKey(new Date(Date.now() - 86_400_000).toISOString())) return "Вчера";
  return fmtDate(iso, { day: "numeric", month: "long", timeZone: TZ });
}
const timeOf = (iso: string) => fmtDate(iso, { hour: "2-digit", minute: "2-digit", timeZone: TZ });

const ICON: Record<string, AIconName> = { event_application: "doc", coins: "coin", pro: "star", mock: "timer", ticket: "ticket" };

export default function NotificationsScreen() {
  const { t } = useTheme();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [view, setView] = useState<View_>(tab === "apps" ? "apps" : "inbox");
  const { items, unread, loaded, failed, recent } = useNotifications();
  const apps = useMyApplications();
  const focused = useIsFocused();
  const [pulling, setPulling] = useState(false);

  useEffect(() => {
    void loadRegs();
    return clearRecent;
  }, []);
  // Список на экране — новые отмечаем прочитанными (только пока экран действительно открыт), но подсвечиваем до ухода.
  useEffect(() => {
    if (focused && loaded && unread) void markAllRead();
  }, [focused, loaded, unread]);
  const fresh = useMemo(() => new Set([...recent, ...items.filter((n) => !n.read_at).map((n) => n.id)]), [recent, items]);

  const groups = useMemo(() => {
    const out: { title: string; items: Notice[] }[] = [];
    for (const n of items) {
      const title = dayTitle(n.created_at);
      const g = out.at(-1);
      if (g && g.title === title) g.items.push(n);
      else out.push({ title, items: [n] });
    }
    return out;
  }, [items]);

  const onRefresh = async () => {
    setPulling(true);
    await Promise.all([refreshNotifications(), loadRegs()]);
    setPulling(false);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace("/" as Href));

  return (
    <Screen onRefresh={onRefresh} refreshing={pulling}>
      <View style={styles.head}>
        <Press onPress={back} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel={tr("Назад")} style={[styles.round, { backgroundColor: t.surface, borderColor: t.line2 }]}>
          <AIcon name="back" size={21} color={t.ink} />
        </Press>
        <Txt v="h2" style={{ flex: 1 }} accessibilityRole="header">Уведомления</Txt>
      </View>
      <Txt v="small" color="muted">Ответы организаторов по заявкам на ивенты и другие события аккаунта. Те же уведомления приходят в Telegram-бот, если он подключён в профиле.</Txt>
      <Segmented
        items={[
          { key: "inbox" as View_, label: fresh.size ? `Уведомления · ${fresh.size}` : "Уведомления" },
          { key: "apps" as View_, label: apps.list.length ? `Мои заявки · ${apps.list.length}` : "Мои заявки" },
        ]}
        value={view}
        onChange={setView}
      />

      {view === "apps" ? (
        <Animated.View key="apps" entering={FadeIn.duration(220)}>
          <MyApplicationsList />
        </Animated.View>
      ) : (
        <Animated.View key="inbox" entering={FadeIn.duration(220)} style={{ gap: 18 }}>
          {apps.needAction > 0 && (
            <Press onPress={() => setView("apps")} haptic="select" scale={0.98} accessibilityRole="button" style={[styles.action, { backgroundColor: t.warnBg }]}>
              <AIcon name="pen" size={19} color={t.warn} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="title" style={{ color: t.warn, fontSize: 15 }}>{apps.needAction > 1 ? `Организаторы просят уточнить заявки: ${apps.needAction}` : "Организатор просит уточнить заявку"}</Txt>
                <Txt v="small" color="muted">Исправь ответы и отправь снова — прямо в приложении.</Txt>
              </View>
              <AIcon name="chevron" size={18} color={t.warn} />
            </Press>
          )}

          {!loaded && failed ? (
            <Card style={{ gap: 12 }}>
              <Txt v="title">Не удалось загрузить уведомления</Txt>
              <Txt v="small" color="muted">Проверь интернет и потяни список вниз или нажми «Повторить».</Txt>
              <Button title="Повторить" kind="ghost" onPress={() => void refreshNotifications()} />
            </Card>
          ) : !loaded ? (
            <View style={{ gap: 12 }}>
              <Skeleton w={90} h={12} />
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.item, { backgroundColor: t.surface, borderColor: t.line }]}>
                  <Skeleton w={42} h={42} r={14} />
                  <View style={{ flex: 1, gap: 8 }}><Skeleton w="85%" h={15} /><Skeleton w="60%" h={12} /></View>
                </View>
              ))}
            </View>
          ) : !items.length ? (
            <Animated.View entering={FadeInDown.duration(400)} style={[styles.empty, { backgroundColor: t.surface, borderColor: t.line }]}>
              <Floating source={require("../../../assets/renders/letter.webp")} w={130} h={114} amp={8} />
              <Txt v="h3" style={{ textAlign: "center" }}>Пока тихо</Txt>
              <Txt color="muted" style={{ textAlign: "center" }}>Когда организатор ответит на заявку или изменит её статус, уведомление появится здесь.</Txt>
            </Animated.View>
          ) : (
            groups.map((g, gi) => (
              <View key={g.title} style={{ gap: 10 }}>
                <Txt v="eyebrow">{g.title}</Txt>
                {g.items.map((n, i) => <Item key={n.id} n={n} fresh={fresh.has(n.id) || !n.read_at} i={gi * 4 + i} />)}
              </View>
            ))
          )}
        </Animated.View>
      )}
    </Screen>
  );
}

function Item({ n, fresh, i }: { n: Notice; fresh: boolean; i: number }) {
  const { t } = useTheme();
  const route = appRouteFor(n.link);
  const target = route && route !== "/notifications" ? route : null;
  const icon = ICON[n.kind] ?? "bell";
  const accepted = /принята/i.test(n.title);
  const ask = /уточнить/i.test(n.title) || /уточнить/i.test(n.body ?? "");
  const tint = accepted ? { fg: t.good, bg: t.goodBg } : ask ? { fg: t.warn, bg: t.warnBg } : { fg: t.accent, bg: t.infoBg };
  // Шаблон сервера — на языке приложения, название ивента и ответ организатора — как написаны.
  const title = localizeNotice(n.title, tr);
  const text = n.body ? localizeNotice(n.body, tr) : null;
  const body = (
    <>
      <View style={[styles.icon, { backgroundColor: tint.bg }]}>
        <AIcon name={accepted ? "checkCircle" : icon} size={20} color={tint.fg} />
        {fresh && <View style={[styles.dot, { backgroundColor: t.acc, borderColor: t.surface }]} />}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <OrgText v="title" selectable={false} style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>{title}</OrgText>
          <Txt v="tiny" color="faint" noTranslate style={{ paddingTop: 2 }}>{timeOf(n.created_at)}</Txt>
        </View>
        {text ? <OrgText v="small" color="muted" selectable={!target}>{text}</OrgText> : null}
        {fresh ? (
          <View style={[styles.pill, { backgroundColor: t.infoBg }]}><Txt v="tiny" color="accent">новое</Txt></View>
        ) : null}
      </View>
      {target ? <AIcon name="chevron" size={18} color={t.faint} /> : null}
    </>
  );
  const style = [styles.item, { backgroundColor: t.surface, borderColor: fresh ? t.accent : t.line }];
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 10) * 40).duration(340)} layout={LinearTransition}>
      {target ? (
        <Press onPress={() => router.push(target as Href)} haptic="select" scale={0.98} accessibilityRole="button" accessibilityLabel={`${title}. ${tr("Открыть")}`} style={style}>
          {body}
        </Press>
      ) : (
        <View style={style}>{body}</View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  action: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, padding: 14 },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 22, borderWidth: 1, padding: 14 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: -2, right: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  pill: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  empty: { borderRadius: 24, borderWidth: 1, padding: 22, gap: 10, alignItems: "center" },
});
