import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOutDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TRACKS, monthLabel, type Track } from "@/lib/roadmap";
import { AddStepSheet } from "~/features/plan/AddStepSheet";
import { openStepLink } from "~/features/plan/links";
import { ProgressHero } from "~/features/plan/ProgressHero";
import { setStepStatus, useRoadmap, type Step, type Stored } from "~/features/plan/roadmapStore";
import { StepCard } from "~/features/plan/StepCard";
import { refreshCoins, useCoins } from "~/lib/coins";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";

// План до поступления: шаги по месяцам (шаблоны эксперта + свои), статус меняется нажатием на кружок —
// не начато → в работе → готово. Сроки заявок ориентировочные (по прошлому году), так и подписаны.

const pad = (n: number) => String(n).padStart(2, "0");

export default function Plan() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { steps, hasProfile } = useRoadmap();
  const coins = useCoins();
  const [track, setTrack] = useState<"all" | Track>("all");
  const [hideDone, setHideDone] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string; coin: boolean } | null>(null);
  const awaitingCoins = useRef(false);

  const show = (text: string, coin = false) => setToast({ id: Date.now(), text, coin });
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);
  // Шаг из шаблона закрыт — сервер начисляет монеты при запросе кошелька; показываем, сколько пришло.
  useEffect(() => {
    if (!awaitingCoins.current || !coins) return;
    awaitingCoins.current = false;
    const got = coins.fresh.filter((f) => f.reason === "step").reduce((s, f) => s + f.delta, 0);
    if (got > 0) show(`+${got} UniCoins за шаг плана`, true);
  }, [coins]);

  async function cycle(s: Step) {
    const next: Stored = s.status === "done" ? "todo" : s.status === "doing" ? "done" : "doing";
    if (next === "done") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else Haptics.impactAsync(next === "doing" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const ok = await setStepStatus(s.id, next);
    if (!ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      show("Не сохранилось — проверь интернет и попробуй ещё раз");
    } else if (next === "done" && !s.id.startsWith("c-")) {
      awaitingCoins.current = true;
      void refreshCoins();
    }
  }

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const visible = useMemo(() => (steps ?? []).filter((s) => (track === "all" || s.track === track) && (!hideDone || s.status !== "done")), [steps, track, hideDone]);
  const months = useMemo(() => [...new Set(visible.map((s) => s.due))], [visible]);

  const onRefresh = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.topRow}>
          <Press onPress={() => router.back()} haptic="select" style={styles.back} accessibilityLabel="Назад">
            <Icon name="back" size={20} color={t.accent} /><Txt v="small" color="accent">Назад</Txt>
          </Press>
          {hasProfile && (
            <Press onPress={() => setAdding(true)} haptic="select" style={[styles.add, { backgroundColor: t.fill, borderColor: t.line2 }]} accessibilityLabel="Добавить свой шаг">
              <Icon name="plus" size={18} color={t.ink} />
              <Txt v="small">Свой шаг</Txt>
            </Press>
          )}
        </View>

        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
          <Txt v="eyebrow">План до поступления</Txt>
          <Txt v="h1">Шаг за шагом к <Txt v="h1" serif style={{ color: t.accent }}>зачислению</Txt></Txt>
          <Txt v="small" color="muted">Строится из твоего класса, целей и силы профиля по шаблонам эксперта. Сроки заявок — ориентировочно, по прошлому году: сверяй на официальных сайтах.</Txt>
        </Animated.View>

        {hasProfile === false ? (
          <Animated.View entering={FadeInDown.delay(90).duration(480)}>
            <Card enamel="navy" style={{ gap: 12 }}>
              <Txt v="h3" color="white">Сначала анкета</Txt>
              <Txt style={{ color: "rgba(255,255,255,0.8)" }}>План строится из класса, целей и силы профиля — заполни анкету, и шаги появятся здесь.</Txt>
              <Button title="Заполнить анкету" onPress={() => router.push("/quiz" as Href)} />
            </Card>
          </Animated.View>
        ) : !steps ? (
          <>
            <Card enamel="navy" style={{ gap: 14 }}><Skeleton w="30%" h={12} /><Skeleton w="45%" h={44} /><Skeleton h={10} /></Card>
            {[0, 1, 2].map((i) => <Card key={i} style={{ gap: 8 }}><Skeleton w="35%" h={14} /><Skeleton w="85%" h={18} /></Card>)}
          </>
        ) : (
          <>
            <Animated.View entering={FadeInDown.delay(80).duration(520)}>
              <ProgressHero steps={steps} />
            </Animated.View>

            <Animated.View entering={FadeInDown.delay(140).duration(480)}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={styles.chips}>
                <Chip label="Все" on={track === "all"} onPress={() => setTrack("all")} />
                {TRACKS.map((x) => <Chip key={x.id} label={x.label} on={track === x.id} onPress={() => setTrack(track === x.id ? "all" : x.id)} />)}
                <View style={[styles.divider, { backgroundColor: t.line2 }]} />
                <Chip label="Скрыть готовые" on={hideDone} onPress={() => setHideDone(!hideDone)} />
              </ScrollView>
            </Animated.View>

            {steps.length > 0 && <Txt v="tiny" color="faint">Нажми на кружок или карточку: первое нажатие — «в работе», второе — «готово».</Txt>}

            {!visible.length ? (
              <Card style={{ gap: 8 }}>
                <Txt v="title">{steps.length ? "Здесь всё готово" : "Шагов пока нет"}</Txt>
                <Txt v="small" color="muted">{steps.length ? "Сними фильтр, чтобы увидеть остальные шаги." : "Добавь свой шаг — например, подготовку проекта к конкурсу."}</Txt>
              </Card>
            ) : (
              months.map((m, gi) => {
                const items = visible.filter((s) => s.due === m);
                const current = m === thisMonth;
                const doneN = items.filter((s) => s.status === "done").length;
                return (
                  <Animated.View key={m} entering={FadeInDown.delay(180 + Math.min(gi, 5) * 80).duration(480)} layout={LinearTransition.springify().damping(18)} style={{ gap: 10 }}>
                    <View style={styles.monthHead}>
                      <View style={[styles.seg, { top: gi === 0 ? 22 : -16, bottom: -10, backgroundColor: t.line2 }]} />
                      <View style={styles.nodeCol}>
                        <View style={[styles.node, current ? { backgroundColor: t.acc, borderColor: t.acc } : { backgroundColor: t.bg, borderColor: t.line2 }]} />
                      </View>
                      <Txt v="h3" style={{ flexShrink: 1 }}>{monthLabel(m)}</Txt>
                      {current && <View style={[styles.now, { backgroundColor: t.warnBg }]}><Txt v="tiny" style={{ color: t.acc }}>сейчас</Txt></View>}
                      <Txt v="small" color="faint" style={{ marginLeft: "auto" }}>{`${doneN} из ${items.length}`}</Txt>
                    </View>
                    {items.map((s, i) => {
                      const last = gi === months.length - 1 && i === items.length - 1;
                      return (
                        <Animated.View key={s.id} layout={LinearTransition.springify().damping(18)} entering={FadeIn.duration(250)}>
                          {/* Линия времени: от шага к шагу, у последнего — до его кружка. */}
                          <View style={[styles.seg, { top: 0, backgroundColor: t.line2 }, last ? { height: 30 } : { bottom: -10 }]} />
                          <StepCard step={s} onCycle={() => cycle(s)} onOpen={s.link ? () => openStepLink(s.link as string) : undefined} />
                        </Animated.View>
                      );
                    })}
                  </Animated.View>
                );
              })
            )}

            <Button title="Добавить свой шаг" kind="ghost" icon={<Icon name="plus" size={18} color={t.ink} />} onPress={() => setAdding(true)} />
          </>
        )}
      </ScrollView>

      {toast && (
        <Animated.View key={toast.id} entering={FadeInDown.springify().damping(16)} exiting={FadeOutDown.duration(220)} style={[styles.toast, { bottom: ins.bottom + 20, backgroundColor: t.dark ? t.surface2 : t.navy[1], borderColor: t.line2 }]} pointerEvents="none">
          {toast.coin && <Image source={require("../../assets/renders/coin.webp")} style={{ width: 30, height: 33 }} contentFit="contain" />}
          <Txt v="small" color="white" style={{ flexShrink: 1 }}>{toast.text}</Txt>
        </Animated.View>
      )}

      <AddStepSheet open={adding} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); show("Шаг добавлен в план"); }} />
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.95} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: t.fill, borderColor: t.line2 }]}>
      <Txt v="small" style={{ color: on ? t.bg : t.muted }}>{label}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, paddingRight: 12 },
  add: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  chips: { paddingHorizontal: 18, gap: 8, alignItems: "center" },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  divider: { width: 1, height: 22, marginHorizontal: 4 },
  seg: { position: "absolute", left: 21, width: 2 },
  monthHead: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  nodeCol: { width: 44, alignItems: "center" },
  node: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
  now: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  toast: { position: "absolute", left: 18, right: 18, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, borderWidth: 1, shadowColor: "#050a24", shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
});
