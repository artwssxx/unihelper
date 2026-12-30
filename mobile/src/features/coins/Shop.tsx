import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SHOP, type CoinState, type ShopItem } from "@/lib/coins";
import { PRO_PRICE_LABEL } from "@/lib/plans";
import { EXTERNAL_PAY } from "~/lib/platform";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { SHOP_GLYPH } from "./format";
import { CoinGlyph, Glyph } from "./glyphs";
import { Glow, Pill, SectionHead, Sheet, alpha, fmtInt, go } from "./kit";

const KEY = require("../../../assets/renders/key.webp");
const isPro = (it: ShopItem) => it.id === "pro_day" || it.id === "pro_week";
const owned = (s: CoinState, it: ShopItem) => it.id === "portfolio_pro" && s.unlocks.portfolioPro;
const credits = (s: CoinState, it: ShopItem) => (!it.perRef && it.uses && it.uses < 1000 ? s.unlocks.credits[it.id] ?? 0 : 0);

/** Магазин: Pro за монеты — крупными эмалевыми карточками, остальное — сеткой. Покупка — через лист подтверждения. */
export function Shop({ s, onPick }: { s: CoinState; onPick: (it: ShopItem) => void }) {
  const { t } = useTheme();
  const pro = SHOP.filter(isPro);
  const rest = SHOP.filter((it) => !isPro(it));
  const buyable = SHOP.filter((it) => !it.perRef && !owned(s, it));
  const can = buyable.filter((it) => it.price <= s.balance).sort((a, b) => b.price - a.price).slice(0, 3);
  const next = buyable.filter((it) => it.price > s.balance).sort((a, b) => a.price - b.price)[0];
  return (
    <View style={{ gap: 14 }}>
      <SectionHead
        eyebrow="Потратить"
        title="Магазин"
        right={<Pill text={fmtInt(s.balance)} fg={t.dark ? t.gold : t.eyebrow} bg={alpha(t.gold, 0.16)} icon={<CoinGlyph size={14} color={t.gold} rim={t.navy[1]} />} />}
      />
      <Txt v="small" color="muted">
        {can.length ? `Хватает сейчас: ${can.map((x) => x.title).join(", ")}.` : "Пока ни на что не хватает — выполни задания выше или пройди мок."}
        {next ? ` Следующее: «${next.title}» — не хватает ${next.price - s.balance}.` : ""}
      </Txt>
      <View style={styles.proRow}>
        {pro.map((it, i) => (
          <Animated.View key={it.id} entering={FadeInDown.delay(i * 70).duration(420)} style={{ flex: 1 }}>
            <Press onPress={() => onPick(it)} scale={0.97} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`${it.title}, ${it.price} UniCoins`}>
              <LinearGradient colors={t.navy} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[styles.proCard, { borderColor: alpha(t.gold, 0.35) }]}>
                <LinearGradient colors={[alpha(t.gold, 0.28), "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.7 }} style={StyleSheet.absoluteFill} />
                <View style={styles.proTop}>
                  <Glow size={120} color={t.gold} opacity={0.45} style={{ left: -26, top: -24 }} />
                  <Image source={KEY} style={{ width: 56, height: 69, transform: [{ rotate: i ? "-18deg" : "8deg" }] }} contentFit="contain" />
                  {it.id === "pro_week" && <View style={[styles.badge, { backgroundColor: t.acc }]}><Txt v="tiny" style={{ color: "#fff" }}>выгоднее</Txt></View>}
                </View>
                <Txt v="title" color="white">{it.title}</Txt>
                <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }} numberOfLines={2}>{it.hint}</Txt>
                <View style={{ flex: 1 }} />
                <View style={styles.price}>
                  <CoinGlyph size={18} color={t.gold} rim={t.navy[1]} />
                  <Txt v="h3" style={{ color: t.gold }}>{fmtInt(it.price)}</Txt>
                </View>
                <Txt v="tiny" style={{ color: s.balance >= it.price ? "rgba(255,255,255,0.8)" : alpha(t.acc, 0.95) }}>
                  {s.balance >= it.price ? "Нажми, чтобы купить" : `Нужно ещё ${fmtInt(it.price - s.balance)}`}
                </Txt>
              </LinearGradient>
            </Press>
          </Animated.View>
        ))}
      </View>
      {EXTERNAL_PAY && <Press onPress={() => go("/pro")} haptic="select" scale={0.98} style={[styles.month, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: alpha(t.gold, 0.4) }]} accessibilityRole="button">
        <Glyph name="crown" size={20} color={t.dark ? t.gold : t.eyebrow} />
        <View style={{ flex: 1 }}>
          <Txt v="small">Pro на месяц</Txt>
          <Txt v="tiny" color="faint">{`${PRO_PRICE_LABEL} — переводом на карту`}</Txt>
        </View>
        <Glyph name="chevron" size={18} color={t.faint} />
      </Press>}
      <View style={styles.grid}>
        {rest.map((it, i) => {
          const have = owned(s, it), left = credits(s, it);
          const status = it.perRef ? "В подборе вузов" : have ? "открыто навсегда" : left ? `есть: ${left}` : s.balance < it.price ? `нужно ещё ${fmtInt(it.price - s.balance)}` : "можно купить";
          return (
            <Animated.View key={it.id} entering={FadeInDown.delay(120 + i * 50).duration(380)} style={styles.cell}>
              <Press
                onPress={() => (it.perRef ? go("/programs") : have ? undefined : onPick(it))}
                scale={0.97}
                style={[styles.item, { backgroundColor: t.surface, borderColor: have ? alpha(t.good, 0.4) : t.line }, !t.dark && styles.dayShadow]}
                accessibilityRole="button"
                accessibilityLabel={`${it.title}, ${it.price} UniCoins`}
              >
                <View style={[styles.itemIcon, { backgroundColor: have ? t.goodBg : t.infoBg }]}>
                  <Glyph name={have ? "check" : SHOP_GLYPH[it.id]} size={20} color={have ? t.good : t.accent} />
                </View>
                <Txt v="title" numberOfLines={2}>{it.title}</Txt>
                <Txt v="tiny" color="faint" numberOfLines={3}>{it.hint}</Txt>
                <View style={{ flex: 1 }} />
                <View style={styles.price}>
                  <CoinGlyph size={15} color={t.gold} rim={t.navy[1]} />
                  <Txt v="title" style={{ color: t.dark ? t.gold : t.eyebrow }}>{fmtInt(it.price)}</Txt>
                </View>
                <Txt v="tiny" style={{ color: have || left ? t.good : it.perRef ? t.accent : s.balance < it.price ? t.faint : t.muted }}>{status}</Txt>
              </Press>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/** Лист подтверждения покупки: цена, баланс до и после, ответ сервера при ошибке. */
export function BuySheet({ item, s, busy, error, onClose, onBuy }: { item: ShopItem | null; s: CoinState | null; busy: boolean; error: string | null; onClose: () => void; onBuy: (it: ShopItem, at: { x: number; y: number }) => void }) {
  const { t } = useTheme();
  const it = item;
  const balance = s?.balance ?? 0;
  const short = it ? it.price - balance : 0;
  return (
    <Sheet open={!!item} onClose={onClose}>
      {it && (
        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            {isPro(it) ? (
              <View style={styles.sheetArt}>
                <Glow size={110} color={t.gold} opacity={0.55} style={{ left: -21, top: -21 }} />
                <Image source={KEY} style={{ width: 54, height: 66 }} contentFit="contain" />
              </View>
            ) : (
              <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.sheetIcon}>
                <Glyph name={SHOP_GLYPH[it.id]} size={28} color={t.navy[1]} width={2.2} />
              </LinearGradient>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <Txt v="h3">{it.title}</Txt>
              <Txt v="small" color="muted">{it.hint}</Txt>
            </View>
          </View>
          <View style={[styles.table, { backgroundColor: t.fill, borderColor: t.line }]}>
            <Line label="Цена" value={fmtInt(it.price)} coin />
            <Line label="Баланс сейчас" value={fmtInt(balance)} />
            <Line label="После покупки" value={short > 0 ? "—" : fmtInt(balance - it.price)} strong last />
          </View>
          {isPro(it) && <Txt v="tiny" color="faint">Если Pro уже включён, дни прибавятся к его сроку.</Txt>}
          {error ? (
            <View style={[styles.err, { backgroundColor: t.badBg }]}>
              <Glyph name="alert" size={18} color={t.bad} />
              <Txt v="small" style={{ color: t.bad, flex: 1 }}>{error}</Txt>
            </View>
          ) : null}
          {short > 0 ? (
            <Button title={`Не хватает ${fmtInt(short)}`} disabled onPress={() => {}} />
          ) : (
            <BuyButton title={`Купить за ${fmtInt(it.price)}`} busy={busy} onPress={(at) => onBuy(it, at)} />
          )}
          <Button title="Отмена" kind="ghost" onPress={onClose} />
        </View>
      )}
    </Sheet>
  );
}

function BuyButton({ title, busy, onPress }: { title: string; busy: boolean; onPress: (at: { x: number; y: number }) => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={(e) => onPress({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })} disabled={busy} haptic="medium" style={[styles.buyWrap, { shadowColor: t.ctaGlow }]} accessibilityRole="button">
      <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.buy, busy && { opacity: 0.6 }]}>
        <CoinGlyph size={20} color={t.gold} rim={t.navy[1]} />
        <Txt v="title" color="onCta">{busy ? "Покупаем…" : title}</Txt>
      </LinearGradient>
    </Press>
  );
}

function Line({ label, value, coin, strong, last }: { label: string; value: string; coin?: boolean; strong?: boolean; last?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.line, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <Txt v="small" color="muted" style={{ flex: 1 }}>{label}</Txt>
      {coin ? <CoinGlyph size={15} color={t.gold} rim={t.navy[1]} /> : null}
      <Txt v={strong ? "title" : "small"} style={strong ? { color: t.dark ? t.gold : t.eyebrow } : undefined}>{value}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  proRow: { flexDirection: "row", gap: 10 },
  proCard: { flex: 1, minHeight: 236, borderRadius: 24, borderWidth: 1, padding: 14, gap: 4, overflow: "hidden" },
  proTop: { height: 76, justifyContent: "center", marginBottom: 4 },
  badge: { position: "absolute", right: 0, top: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  price: { flexDirection: "row", alignItems: "center", gap: 6 },
  month: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 },
  cell: { width: "50%", padding: 5 },
  item: { minHeight: 200, borderRadius: 22, borderWidth: 1, padding: 14, gap: 5 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  itemIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  sheetArt: { width: 68, height: 68, alignItems: "center", justifyContent: "center" },
  sheetIcon: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  table: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14 },
  line: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 46 },
  err: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 12 },
  buyWrap: { borderRadius: 16, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 1, shadowRadius: 18, elevation: 8 },
  buy: { minHeight: 54, borderRadius: 16, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, overflow: "hidden" },
});
