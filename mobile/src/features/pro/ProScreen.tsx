import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnUI } from "react-native-worklets";
import { SHOP } from "@/lib/coins";
import { PRO_PRICE_LABEL, TRIAL_DAYS } from "@/lib/plans";
import { refreshCoins, useCoins } from "~/lib/coins";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { useCoinBurst } from "~/features/coins/burst";
import { CoinGlyph, Glyph, type GlyphName } from "~/features/coins/glyphs";
import { Bar, SectionHead, TopBar, alpha, fmtInt, go, plural, useToast } from "~/features/coins/kit";
import { loadCheckout, loadPaidUntil, type Checkout } from "./api";
import { Benefits } from "./Benefits";
import { KeyHero } from "./Hero";
import { PaymentSection } from "./Payment";
import { EXTERNAL_PAY } from "~/lib/platform";
import { tr, trf } from "~/i18n";
import { fmtDate as fmtLang } from "~/i18n/dates";

const COIN = require("../../../assets/renders/coin.webp");
const fmtDate = (ms: number) => fmtLang(ms, { day: "numeric", month: "long", timeZone: "Asia/Tashkent" });

type Status = { pro: boolean; kind: "paid" | "trial" | "coins" | "admin" | "pro" | "free"; until: number | null };
const KIND: Record<Status["kind"], { title: string; glyph: GlyphName }> = {
  paid: { title: "Pro оплачен", glyph: "crown" },
  trial: { title: "Пробный Pro", glyph: "spark" },
  coins: { title: "Pro за UniCoins", glyph: "key" },
  admin: { title: "Pro от команды UniHelper", glyph: "crown" },
  pro: { title: "Pro", glyph: "crown" },
  free: { title: "Сейчас у тебя Free", glyph: "user" },
};

/** Экран Pro: ключ в лучах, что даёт Pro (строки сайта), текущий тариф, оплата переводом с чеком и Pro за UniCoins. */
export function ProScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me } = useData();
  const coins = useCoins();
  const [now] = useState(() => Date.now());
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [paidUntil, setPaidUntil] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { show, node: toastNode } = useToast();
  const { fire, node: burstNode } = useCoinBurst();
  const y = useSharedValue(0);
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const payY = useRef<number | null>(null);
  const lastStatus = useRef<string | null>(null);
  const onScroll = useAnimatedScrollHandler((e) => { y.value = e.contentOffset.y; });

  const load = useCallback(async () => {
    const [c, paid] = await Promise.all([loadCheckout(), loadPaidUntil()]);
    setPaidUntil(paid);
    if (!c) return setFailed(true);
    setFailed(false);
    setCheckout(c);
    const st = c.payment?.status ?? null;
    // Чек был на проверке и его подтвердили — Pro уже в аккаунте: обновляем данные и радуемся.
    if (lastStatus.current === "pending" && st === "approved") {
      fire(0, undefined, "Pro включён");
      show("Оплата подтверждена — Pro включён.");
    }
    lastStatus.current = st;
    if (st === "approved") refresh();
  }, [fire, show]);

  useFocusEffect(useCallback(() => { load(); refreshCoins(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), refresh(), refreshCoins()]);
    setRefreshing(false);
  };

  const toPay = () => {
    if (payY.current == null) return;
    scheduleOnUI((to: number) => { "worklet"; scrollTo(scroll, 0, to, true); }, Math.max(0, payY.current - ins.top - 64));
  };

  // Тариф — как на странице тарифов сайта: оплаченный Pro (подтверждённые чеки) важнее, иначе — данные аккаунта.
  const pay = checkout?.payment;
  const lastPaid = pay?.status === "approved" && pay.access_until ? Date.parse(pay.access_until) : 0;
  const paid = Math.max(paidUntil ?? 0, lastPaid);
  const paidActive = paid > now;
  const accountPro = me?.plan === "pro";
  const exp = accountPro && me?.planExpiresAt ? Date.parse(me.planExpiresAt) : 0;
  const src = me?.planSource;
  const status: Status = {
    pro: accountPro || paidActive,
    kind: paidActive || (accountPro && src === "paid") ? "paid" : !accountPro ? "free" : src === "trial" ? "trial" : src === "coins" ? "coins" : src === "admin" ? "admin" : "pro",
    until: paidActive ? paid : accountPro ? exp || null : null,
  };

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 50, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} progressViewOffset={ins.top + 40} />}
      >
        <Animated.View entering={FadeInDown.duration(600)}>
          <KeyHero />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(100).duration(550)}>
          {me ? (
            <PlanCard status={status} now={now} payable={checkout ? !!checkout.card : null} pending={pay?.status === "pending"} onBuy={toPay} />
          ) : (
            <Card style={{ gap: 12 }}><Skeleton h={22} w="55%" /><Skeleton h={44} w="70%" /><Skeleton h={54} r={16} /></Card>
          )}
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(180).duration(550)}>
          <Benefits />
        </Animated.View>
        {EXTERNAL_PAY && <Animated.View entering={FadeInDown.delay(240).duration(550)} onLayout={(e) => { payY.current = e.nativeEvent.layout.y; }}>
          <PaymentSection
            checkout={checkout}
            failed={failed}
            onRetry={load}
            onSent={() => {
              lastStatus.current = "pending";
              setCheckout((c) => (c ? { ...c, payment: { status: "pending", access_until: null } } : c));
            }}
            toast={show}
          />
        </Animated.View>}
        <Animated.View entering={FadeInDown.delay(300).duration(550)}>
          <CoinsOffer balance={coins?.balance ?? null} />
        </Animated.View>
      </Animated.ScrollView>
      <TopBar y={y} title="UniHelper Pro" close />
      {burstNode}
      {toastNode}
    </View>
  );
}

/** Цена и текущий тариф: до какого числа Pro и сколько дней осталось, главная кнопка ведёт к оплате. */
function PlanCard({ status, now, payable, pending, onBuy }: { status: Status; now: number; payable: boolean | null; pending: boolean; onBuy: () => void }) {
  const { t } = useTheme();
  const k = KIND[status.kind];
  const left = status.until ? Math.max(0, Math.ceil((status.until - now) / 86400_000)) : null;
  const paid = status.kind === "paid";
  return (
    <Card enamel="navy" style={{ gap: 18 }}>
      <View style={styles.row}>
        {status.pro ? (
          <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.badge}>
            <Glyph name={k.glyph} size={22} color={t.navy[1]} width={2.2} />
          </LinearGradient>
        ) : (
          <View style={[styles.badge, { backgroundColor: "rgba(255,255,255,0.12)" }]}><Glyph name={k.glyph} size={22} color="#fff" /></View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title" color="white">{k.title}</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.72)" }}>
            {status.pro ? (status.until ? trf("до #", fmtDate(status.until)) : "без срока") : "Главное — бесплатно: сила профиля, подбор программ, план и моки."}
          </Txt>
        </View>
        {status.pro && left != null && (
          <View style={{ alignItems: "flex-end" }} accessible accessibilityLabel={tr(`Осталось ${left} ${plural(left, "день", "дня", "дней")}`)}>
            <Txt style={[styles.days, { color: t.gold }]}>{left}</Txt>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }}>{`${plural(left, "день", "дня", "дней")} осталось`}</Txt>
          </View>
        )}
      </View>
      <View style={[styles.divider]} />
      {!EXTERNAL_PAY ? (
        <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>Pro на день или неделю можно открыть за UniCoins — монеты дают за задания, моки и шаги плана.</Txt>
      ) : <>
      <View style={{ gap: 4 }}>
        <View style={styles.price}>
          <Txt style={styles.priceNum}>{PRO_PRICE_LABEL}</Txt>
          <Txt v="title" style={{ color: "rgba(255,255,255,0.65)" }}>/ мес</Txt>
        </View>
        <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }} noTranslate>
          {status.kind === "trial" ? trf("Месяц всех функций Pro. После пробного — # в месяц.", tr(PRO_PRICE_LABEL)) : tr("Месяц всех функций Pro. Оплата переводом на карту, чек проверяет команда.")}
        </Txt>
      </View>
      {pending ? (
        <Press onPress={onBuy} haptic="select" style={styles.onNavy} accessibilityRole="button">
          <Glyph name="hourglass" size={18} color="#fff" />
          <Txt v="title" color="white">Чек на проверке</Txt>
        </Press>
      ) : payable !== false ? (
        <Button title={paid ? "Продлить на месяц" : `Купить Pro за ${PRO_PRICE_LABEL}`} onPress={onBuy} icon={<Glyph name="arrowDown" size={18} color={t.onCta} />} />
      ) : (
        <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>Оплата скоро откроется.</Txt>
      )}
      {paid && payable && !pending && <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>Оплатить можно заранее — месяц добавится к сроку.</Txt>}
      </>}
      {!status.pro && <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)" }}>{`Новым пользователям — первые ${TRIAL_DAYS} дня Pro бесплатно, сразу после регистрации.`}</Txt>}
    </Card>
  );
}

/** Pro за монеты: день или неделя из магазина UniCoins, сколько не хватает — полоской. */
function CoinsOffer({ balance }: { balance: number | null }) {
  const { t } = useTheme();
  const items = SHOP.filter((it) => it.id === "pro_day" || it.id === "pro_week");
  return (
    <View style={{ gap: 12 }}>
      <SectionHead eyebrow="Без оплаты" title="Pro за UniCoins" />
      <Card style={{ gap: 16 }}>
        <View style={styles.row}>
          <Image source={COIN} style={{ width: 48, height: 53 }} contentFit="contain" />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="small" color="muted">Pro на день или неделю можно открыть и за UniCoins — в магазине монет.</Txt>
            {balance != null && (
              <View style={styles.bal}>
                <CoinGlyph size={14} color={t.gold} rim={t.navy[1]} />
                <Txt v="small">{`У тебя ${fmtInt(balance)}`}</Txt>
              </View>
            )}
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {items.map((it) => {
            const ok = balance != null && balance >= it.price;
            return (
              <View key={it.id} style={[styles.tile, { backgroundColor: t.fill, borderColor: ok ? alpha(t.gold, 0.55) : t.line }]}>
                <Txt v="title">{it.title}</Txt>
                <View style={styles.bal}>
                  <CoinGlyph size={16} color={t.gold} rim={t.navy[1]} />
                  <Txt v="h3" style={{ color: t.dark ? t.gold : t.eyebrow }}>{fmtInt(it.price)}</Txt>
                </View>
                {balance != null && (
                  <View style={{ gap: 5 }}>
                    <Bar value={balance / it.price} color={ok ? t.good : t.gold} track={t.line} height={6} />
                    <Txt v="tiny" style={{ color: ok ? t.good : t.faint }}>{ok ? "хватает" : `ещё ${fmtInt(it.price - balance)}`}</Txt>
                  </View>
                )}
              </View>
            );
          })}
        </View>
        <Button title="В магазин монет" kind="ghost" onPress={() => go("/coins", { section: "shop" })} icon={<CoinGlyph size={18} color={t.gold} rim={t.navy[1]} />} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  badge: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  days: { fontFamily: FONT.heavy, fontSize: 34, lineHeight: 38, letterSpacing: -1 },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.12)" },
  price: { flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" },
  priceNum: { fontFamily: FONT.heavy, fontSize: 40, lineHeight: 46, letterSpacing: -1.4, color: "#ffffff" },
  onNavy: { minHeight: 54, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.14)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  tile: { flex: 1, borderRadius: 18, borderWidth: 1, padding: 12, gap: 8 },
  bal: { flexDirection: "row", alignItems: "center", gap: 6 },
});
