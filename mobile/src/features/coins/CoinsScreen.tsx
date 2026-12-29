import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import Animated, {
  Extrapolation, FadeInDown, interpolate, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnUI } from "react-native-worklets";
import { REASON_RU, TASKS, type ShopItem, type TaskId } from "@/lib/coins";
import { refreshCoins, useCoins } from "~/lib/coins";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Achievements } from "./Achievements";
import { buyItem, claimTask, dailyCheckin, sendFeedback } from "./api";
import { useCoinBurst } from "./burst";
import { FeedbackSheet, ProgressCard, QuestsCard, TasksList } from "./Earn";
import { CoinGlyph, Glyph, type GlyphName } from "./glyphs";
import { BalanceHero, LevelCard, StreakCard } from "./Hero";
import { Pill, SectionHead, TopBar, alpha, fmtInt, plural, useToast } from "./kit";
import { BuySheet, Shop } from "./Shop";
import { History, Referral } from "./Social";
import { tr, trf } from "~/i18n";

type At = { x: number; y: number };
type Spot = "earn" | "shop" | "ach";
const seenFresh = new WeakSet<object>();
const FEEDBACK_REWARD = TASKS.find((x) => x.id === "feedback")?.reward ?? 0;

/** Экран UniCoins: баланс, серия и уровень, задания, магазин, достижения, приглашения, история. */
export function CoinsScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const s = useCoins();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const [tried, setTried] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pick, setPick] = useState<ShopItem | null>(null);
  const [buyErr, setBuyErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState(false);
  const { show, node: toastNode } = useToast();
  const { fire, node: burstNode } = useCoinBurst();
  const y = useSharedValue(0);
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const spots = useRef<Partial<Record<Spot, number>>>({});
  const jumped = useRef(false);
  const onScroll = useAnimatedScrollHandler((e) => { y.value = e.contentOffset.y; });
  const pill = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [180, 280], [0, 1], Extrapolation.CLAMP) }));

  useFocusEffect(useCallback(() => { refreshCoins().finally(() => setTried(true)); }, []));

  // Ежедневный заход — как на сайте: раз в день по Ташкенту, награда и серия от сервера.
  useEffect(() => {
    let off = false;
    dailyCheckin().then((r) => {
      if (off || !r?.awarded) return;
      fire(r.awarded);
      show(`+${r.awarded} UniCoins · серия ${r.streak} ${plural(r.streak, "день", "дня", "дней")}`);
      refreshCoins();
    });
    return () => { off = true; };
  }, [fire, show]);

  // Сервер начислил за прогресс, уровень или достижение — поздравляем один раз.
  const fresh = s?.fresh;
  useEffect(() => {
    if (!fresh?.length || seenFresh.has(fresh)) return;
    seenFresh.add(fresh);
    const total = fresh.reduce((sum, f) => sum + f.delta, 0);
    const why = [...new Set(fresh.map((f) => REASON_RU[f.reason] ?? f.reason))].slice(0, 2).join(", ");
    if (total > 0) fire(total);
    show(`+${total} UniCoins · ${why}`);
  }, [fresh, fire, show]);

  const jump = (spot: Spot) => {
    const at = spots.current[spot];
    if (at == null) return;
    scheduleOnUI((to: number) => { "worklet"; scrollTo(scroll, 0, to, true); }, Math.max(0, at - ins.top - 64));
  };
  const mark = (spot: Spot, e: { nativeEvent: { layout: { y: number } } }) => {
    spots.current[spot] = e.nativeEvent.layout.y;
    if (spot === "shop" && section === "shop" && !jumped.current) {
      jumped.current = true;
      setTimeout(() => jump("shop"), 450);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshCoins(), refresh()]);
    setRefreshing(false);
  };

  const fail = (text: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    show(text, false);
  };

  const checkin = async (at: At) => {
    setBusy("checkin");
    const r = await dailyCheckin(true);
    setBusy(null);
    if (!r) return fail("Не получилось отметиться. Проверь интернет.");
    if (r.awarded) {
      fire(r.awarded, at);
      show(`+${r.awarded} UniCoins · серия ${r.streak} ${plural(r.streak, "день", "дня", "дней")}`);
    }
    refreshCoins();
  };

  const claim = async (id: TaskId, at: At) => {
    setBusy(id);
    const r = await claimTask(id);
    setBusy(null);
    if (r.ok) {
      if (r.awarded) fire(r.awarded, at);
      show(`+${r.awarded ?? 0} UniCoins`);
    } else fail(r.message ?? "Не получилось.");
    refreshCoins();
  };

  const buy = async (it: ShopItem, at: At) => {
    setBusy(it.id);
    setBuyErr(null);
    const r = await buyItem(it.id);
    setBusy(null);
    if (!r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setBuyErr(r.message ?? "Не получилось.");
      refreshCoins();
      return;
    }
    setPick(null);
    fire(0, at, r.pro ? "Pro включён" : "Открыто");
    show(r.pro ? trf("# включён.", tr(it.title)) : `Открыто: ${it.title}.`);
    refreshCoins();
    if (r.pro) refresh();
  };

  const sendFb = async (rating: number, text: string) => {
    const r = await sendFeedback(rating, text);
    if (!r.ok) return r.message ?? "Не получилось отправить.";
    setFeedback(false);
    if (r.awarded) fire(r.awarded);
    show(`Спасибо за отзыв! +${r.awarded ?? 0} UniCoins`);
    refreshCoins();
    return null;
  };

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 56, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 18 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} progressViewOffset={ins.top + 40} />}
      >
        {!s ? (
          tried ? <Failed onRetry={() => { setTried(false); refreshCoins().finally(() => setTried(true)); }} /> : <Loading />
        ) : (
          <>
            <Animated.View entering={FadeInDown.duration(550)}>
              <BalanceHero balance={s.balance} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(80).duration(500)} style={styles.jumps}>
              <Jump glyph="spark" text="Заработать" onPress={() => jump("earn")} />
              <Jump glyph="bag" text="Магазин" onPress={() => jump("shop")} />
              <Jump glyph="trophy" text="Достижения" onPress={() => jump("ach")} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(140).duration(500)}>
              <StreakCard s={s} onCheckin={checkin} busy={busy === "checkin"} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(200).duration(500)}>
              <LevelCard s={s} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(260).duration(500)} onLayout={(e) => mark("earn", e)} style={{ gap: 12 }}>
              <SectionHead eyebrow="Заработать" title="Задания" />
              <QuestsCard s={s} />
              <TasksList s={s} busy={busy} onClaim={claim} onFeedback={() => setFeedback(true)} />
              <ProgressCard />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(300).duration(500)}>
              <Referral s={s} toast={show} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(340).duration(500)} onLayout={(e) => mark("shop", e)}>
              <Shop s={s} onPick={(it) => { setBuyErr(null); setPick(it); }} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(380).duration(500)} onLayout={(e) => mark("ach", e)}>
              <Achievements s={s} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(420).duration(500)}>
              <History s={s} />
            </Animated.View>
          </>
        )}
      </Animated.ScrollView>
      <TopBar
        y={y}
        title="UniCoins"
        right={s ? (
          <Animated.View style={pill}>
            <Pill text={fmtInt(s.balance)} fg={t.dark ? t.gold : t.eyebrow} bg={alpha(t.gold, 0.16)} icon={<CoinGlyph size={14} color={t.gold} rim={t.navy[1]} />} />
          </Animated.View>
        ) : null}
      />
      <BuySheet item={pick} s={s} busy={!!pick && busy === pick.id} error={buyErr} onClose={() => setPick(null)} onBuy={buy} />
      <FeedbackSheet open={feedback} reward={FEEDBACK_REWARD} onClose={() => setFeedback(false)} onSend={sendFb} />
      {burstNode}
      {toastNode}
    </View>
  );
}

function Jump({ glyph, text, onPress }: { glyph: GlyphName; text: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" style={[styles.jump, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line }]} accessibilityRole="button">
      <Glyph name={glyph} size={20} color={t.accent} />
      <Txt v="small" numberOfLines={1}>{text}</Txt>
    </Press>
  );
}

function Loading() {
  return (
    <View style={{ gap: 18 }} accessibilityLabel={tr("Загружаем кошелёк")}>
      <View style={{ alignItems: "center", gap: 12, paddingTop: 30 }}>
        <Skeleton w={150} h={166} r={80} />
        <Skeleton w={90} h={12} />
        <Skeleton w={180} h={52} r={16} />
      </View>
      <Skeleton h={190} r={26} />
      <Skeleton h={120} r={24} />
      <Skeleton h={200} r={24} />
    </View>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTheme();
  return (
    <Card style={{ gap: 14, alignItems: "center", marginTop: 40 }}>
      <View style={[styles.failIcon, { backgroundColor: t.badBg }]}><Glyph name="alert" size={26} color={t.bad} /></View>
      <Txt v="h3" style={{ textAlign: "center" }}>Кошелёк не загрузился</Txt>
      <Txt color="muted" style={{ textAlign: "center" }}>Проверь интернет и попробуй ещё раз.</Txt>
      <Button title="Повторить" onPress={onRetry} style={{ alignSelf: "stretch" }} />
    </Card>
  );
}

const styles = StyleSheet.create({
  jumps: { flexDirection: "row", gap: 8 },
  jump: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4, minHeight: 64, paddingHorizontal: 6, borderRadius: 18, borderWidth: 1 },
  failIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
});
