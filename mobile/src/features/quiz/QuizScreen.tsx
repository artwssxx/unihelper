import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import Animated, {
  Easing, FadeIn, Keyframe, ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Profile } from "@/lib/types";
import { api, saveData, useData, type Me } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { CountriesStep } from "./CountriesStep";
import { LanguagesStep } from "./LanguagesStep";
import { MajorsStep } from "./MajorsStep";
import { Summary } from "./Summary";
import { Problem, RoundBtn } from "./kit";
import { EMPTY, STEPS, fromProfile, mergeAnswers, profileError, stepError, type Contact } from "./model";
import {
  AchievementsStep, ActivitiesStep, BudgetStep, CityStep, ContactStep, GpaStep, GradeStep, IeltsStep, SatStep, type StepCtx, type StepProps,
} from "./steps";
import { tr } from "~/i18n";

// Анкета в приложении: по вопросу на экран, шаги переезжают вбок, прогресс тянется пружиной,
// «Далее» всегда над клавиатурой. Новая анкета копится черновиком на телефоне; правка — поверх профиля из аккаунта.

const DRAFT = "uh-quiz-draft-v1";
const TOTAL = STEPS.length;

const enter = (from: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: from }] },
    100: { opacity: 1, transform: [{ translateX: 0 }], easing: Easing.out(Easing.cubic) },
  }).duration(380);
const leave = (to: number) =>
  new Keyframe({
    0: { opacity: 1, transform: [{ translateX: 0 }] },
    100: { opacity: 0, transform: [{ translateX: to }], easing: Easing.in(Easing.quad) },
  }).duration(200);
const IN_FWD = enter(56), IN_BACK = enter(-56), OUT_FWD = leave(-44), OUT_BACK = leave(44);

type Loose = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

function contactOf(me: Me | null): Contact {
  const raw = ((me?.data as Loose | undefined)?.contact ?? {}) as Loose;
  const mail = me?.user.email && !/@telegram\.unihelper\.app$/i.test(me.user.email) ? me.user.email : "";
  return { fullName: str(raw.fullName) || me?.user.name || "", phone: str(raw.phone) || "+998 ", email: str(raw.email) || mail };
}
const profileIdOf = (me: Me | null) => str((me?.data as Loose | undefined)?.profileId) || null;
const notTakenOf = (p: Profile | undefined) => ({ ielts: Boolean(p && p.ielts == null), sat: Boolean(p && p.sat == null) });

export default function QuizScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me } = useData();
  const initial = me?.data.profile;
  const editing = Boolean(initial);

  const [p, setP] = useState<Profile>(() => fromProfile(initial));
  const [c, setContact] = useState<Contact>(() => contactOf(me));
  const [consent, setConsentState] = useState(() => profileIdOf(me) != null);
  const [notTaken, setNotTaken] = useState(() => notTakenOf(initial));
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [tried, setTried] = useState(false);
  const [toSummary, setToSummary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [locked, setLocked] = useState(false);
  const [kb, setKb] = useState(false);
  const dirty = useRef(false);
  const seeded = useRef(Boolean(me));
  const restored = useRef(false);
  const dirRef = useRef<1 | -1>(1);
  const scroll = useRef<ScrollViewInstance>(null);

  const onSummary = i >= TOTAL;
  const key = onSummary ? null : STEPS[i].key;
  const error = key ? stepError(key, p, c, consent) : null;

  // Данные аккаунта пришли позже, чем открылся экран, и ученик ещё ничего не трогал — подставляем их.
  useEffect(() => {
    if (!me || seeded.current || dirty.current) return;
    seeded.current = true;
    setP(fromProfile(me.data.profile));
    setContact(contactOf(me));
    setConsentState(profileIdOf(me) != null);
    setNotTaken(notTakenOf(me.data.profile));
  }, [me]);

  // Новая анкета: продолжаем с того места, где остановились (черновик только этого аккаунта).
  useEffect(() => {
    if (restored.current || !me || me.data.profile) return;
    restored.current = true;
    AsyncStorage.getItem(DRAFT)
      .then((raw) => {
        if (!raw || dirty.current) return;
        const d = JSON.parse(raw) as { p?: Partial<Profile>; c?: Partial<Contact>; i?: number; uid?: string };
        if (d.uid !== me.user.id) return;
        if (d.p) setP(fromProfile({ ...EMPTY, ...d.p }));
        if (d.c) setContact((x) => ({ ...x, ...d.c }));
        if (typeof d.i === "number") setI(Math.max(0, Math.min(TOTAL - 1, d.i)));
      })
      .catch(() => {});
  }, [me]);

  useEffect(() => {
    if (editing || saved || !dirty.current || !me) return;
    const id = setTimeout(() => {
      AsyncStorage.setItem(DRAFT, JSON.stringify({ p, c, i: Math.min(i, TOTAL - 1), uid: me.user.id })).catch(() => {});
    }, 400);
    return () => clearTimeout(id);
  }, [p, c, i, editing, saved, me]);

  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setKb(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setKb(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  const progress = useSharedValue(1 / (TOTAL + 1));
  useEffect(() => { progress.set(withSpring((Math.min(i, TOTAL) + 1) / (TOTAL + 1), { damping: 20, stiffness: 140 })); }, [i, progress]);
  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const sx = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: sx.value }] }));
  const shake = () => {
    sx.set(withSequence(withTiming(-10, { duration: 45 }), withTiming(9, { duration: 70 }), withTiming(-6, { duration: 65 }), withTiming(3, { duration: 55 }), withTiming(0, { duration: 45 })));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };

  const set = useCallback((patch: Partial<Profile>) => { dirty.current = true; setP((x) => ({ ...x, ...patch })); }, []);
  const setC = useCallback((patch: Partial<Contact>) => { dirty.current = true; setContact((x) => ({ ...x, ...patch })); }, []);
  const setConsent = (v: boolean) => { dirty.current = true; setConsentState(v); };

  /** Перейти на шаг n; направление меняем отдельным кадром, чтобы уходящий шаг уехал в нужную сторону. */
  const go = (n: number, d: 1 | -1, showErr = false) => {
    setErr(null);
    setTried(showErr);
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (d !== dirRef.current) {
      dirRef.current = d;
      setDir(d);
      requestAnimationFrame(() => setI(n));
    } else setI(n);
  };

  const next = () => {
    if (!key) return;
    if (error) { setTried(true); shake(); return; }
    Keyboard.dismiss();
    if (toSummary) { setToSummary(false); go(TOTAL, 1); return; }
    go(i + 1, 1);
  };

  const exit = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const close = () => {
    if (editing && dirty.current) {
      Alert.alert(tr("Выйти без сохранения?"), tr("Изменения в анкете не сохранятся."), [
        { text: tr("Остаться"), style: "cancel" },
        { text: tr("Выйти"), style: "destructive", onPress: exit },
      ]);
      return;
    }
    exit();
  };

  const back = (): boolean => {
    if (busy || saved) return true;
    Keyboard.dismiss();
    if (toSummary && !onSummary) { setToSummary(false); go(TOTAL, 1); return true; }
    if (i > 0) { go(i - 1, -1); return true; }
    close();
    return true;
  };
  const backRef = useRef(back);
  useEffect(() => { backRef.current = back; });
  // Системная «Назад» листает шаги, а не закрывает анкету. Только пока экран в фокусе (профиль на сайте — поверх).
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => backRef.current());
    return () => sub.remove();
  }, []));

  const edit = (k: number) => { setToSummary(true); go(k, -1); };

  async function save() {
    const bad = STEPS.findIndex((s) => stepError(s.key, p, c, consent) != null);
    if (bad >= 0) { setToSummary(true); go(bad, -1, true); shake(); return; }
    const problem = profileError(mergeAnswers(p, initial));
    if (problem) { setErr(problem); shake(); return; }
    setBusy(true);
    setErr(null);
    const contact = { fullName: c.fullName.trim(), phone: c.phone.trim(), email: c.email.trim() };
    try {
      // Как на сайте: анкета с контактами и согласием (до 18 лет — согласие родителя) — один раз на аккаунт.
      let profileId = profileIdOf(me);
      if (!profileId) {
        const res = await api("/api/profile", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ profile: mergeAnswers(p, undefined), contact, parentConsent: true }),
        }).catch(() => null);
        if (res?.status === 400) throw new Error("invalid");
        const j = res?.ok ? ((await res.json().catch(() => ({}))) as { id?: unknown; demo?: unknown }) : {};
        if (typeof j.id === "string" && !j.demo) profileId = j.id;
      }
      const answers = p;
      const ok = await saveData((d) => ({
        ...d,
        profile: mergeAnswers(answers, d.profile as Profile | undefined),
        contact,
        ...(profileId ? { profileId } : {}),
      }));
      if (!ok) throw new Error("net");
      await AsyncStorage.removeItem(DRAFT).catch(() => {});
      setSaved(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setTimeout(() => router.replace("/"), 1300);
    } catch (e) {
      setErr(e instanceof Error && e.message === "invalid" ? "Проверь ответы анкеты." : "Не удалось сохранить. Проверь интернет и попробуй ещё раз.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  const ctx: StepCtx = { next, openProfile: () => router.push("/profile"), lockScroll: setLocked };
  const sp: StepProps = { p, set, showError: tried, ctx };
  const proof = (exam: "ielts" | "sat") => {
    const had = Boolean(initial?.testProof?.[exam]);
    const same = p[exam] === initial?.[exam];
    return { proofKept: had && same, proofLost: had && !same };
  };

  const body = () => {
    switch (key) {
      case "grade": return <GradeStep {...sp} />;
      case "city": return <CityStep {...sp} />;
      case "gpa": return <GpaStep {...sp} />;
      case "ielts": return <IeltsStep {...sp} notTaken={notTaken.ielts} setNotTaken={(v) => setNotTaken((x) => ({ ...x, ielts: v }))} {...proof("ielts")} />;
      case "langs": return <LanguagesStep {...sp} />;
      case "sat": return <SatStep {...sp} notTaken={notTaken.sat} setNotTaken={(v) => setNotTaken((x) => ({ ...x, sat: v }))} {...proof("sat")} />;
      case "achievements": return <AchievementsStep {...sp} />;
      case "activities": return <ActivitiesStep {...sp} />;
      case "countries": return <CountriesStep {...sp} />;
      case "majors": return <MajorsStep {...sp} />;
      case "budget": return <BudgetStep {...sp} />;
      case "contact": return <ContactStep {...sp} c={c} setC={setC} consent={consent} setConsent={setConsent} />;
      default: return <Summary p={p} c={c} consent={consent} base={initial} onEdit={edit} />;
    }
  };

  const label = onSummary
    ? busy ? "Сохраняем…" : "Сохранить анкету"
    : toSummary ? "Готово"
    : key === "contact" ? "Проверить ответы"
    : key === "langs" && !p.languages?.length ? "Пропустить"
    : "Далее";
  const first = i === 0 && !toSummary;
  // Балл вне диапазона шаг уже показывает у поля — внизу не повторяем.
  const inline = (key === "gpa" && p.gpa != null) || (key === "ielts" && p.ielts != null) || (key === "sat" && p.sat != null);

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={[styles.head, { paddingTop: ins.top + 8 }]}>
          <RoundBtn
            size={44}
            {...(first ? { q: "close" as const } : { icon: "back" as const })}
            label={first ? (editing ? "Закрыть анкету" : "Закрыть анкету, ответы сохранятся") : "Назад"}
            onPress={back}
            disabled={busy || saved}
          />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.headRow}>
              <Txt v="small" color="muted" numberOfLines={1} style={{ flex: 1 }}>{onSummary ? "Проверка ответов" : STEPS[i].label}</Txt>
              <Txt v="small" color="faint">{onSummary ? `${TOTAL} из ${TOTAL}` : `${i + 1} из ${TOTAL}`}</Txt>
            </View>
            <View
              style={[styles.track, { backgroundColor: t.fill, borderColor: t.line }]}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={tr("Прогресс анкеты")}
              accessibilityValue={{ min: 0, max: TOTAL, now: Math.min(i + 1, TOTAL) }}
            >
              <Animated.View style={[styles.fill, bar]}>
                <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                <View style={[styles.tip, { backgroundColor: t.star }]} />
              </Animated.View>
            </View>
          </View>
        </View>

        <ScrollView
          ref={scroll}
          scrollEnabled={!locked}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          <Animated.View style={shakeStyle}>
            <Animated.View key={onSummary ? "summary" : key ?? "x"} entering={dir > 0 ? IN_FWD : IN_BACK} exiting={dir > 0 ? OUT_FWD : OUT_BACK}>
              {body()}
            </Animated.View>
          </Animated.View>
        </ScrollView>

        <View style={[styles.bottom, { paddingBottom: kb ? 12 : ins.bottom + 12, backgroundColor: t.bg }]}>
          <LinearGradient pointerEvents="none" colors={[`${t.bg}00`, t.bg]} style={styles.fade} />
          {tried && error && !inline ? <Problem text={error} /> : null}
          {onSummary && err ? <Problem text={err} /> : null}
          <Button title={label} onPress={onSummary ? save : next} loading={busy} disabled={saved} />
        </View>
      </KeyboardAvoidingView>

      {saved && <Saved />}
    </View>
  );
}

/** Анкета сохранена: галочка вспыхивает, через секунду — на главную. */
function Saved() {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[StyleSheet.absoluteFill, styles.saved]} accessibilityLiveRegion="assertive">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg, opacity: 0.92 }]} />
      <Animated.View entering={ZoomIn.springify().damping(11).delay(80)} style={[styles.savedRing, { shadowColor: t.ctaGlow }]}>
        <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, { borderRadius: 48 }]} />
        <Icon name="check" size={46} color={t.onCta} width={3} />
      </Animated.View>
      <Animated.View entering={FadeIn.delay(260).duration(300)} style={{ alignItems: "center", gap: 6, paddingHorizontal: 32 }}>
        <Txt v="h2" style={{ textAlign: "center" }}>Анкета сохранена</Txt>
        <Txt color="muted" style={{ textAlign: "center" }}>Считаем силу профиля, подбор вузов и план.</Txt>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 18, paddingBottom: 12 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  track: { height: 8, borderRadius: 4, borderWidth: 1, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, overflow: "hidden", justifyContent: "center" },
  tip: { position: "absolute", right: 2, width: 4, height: 4, borderRadius: 2, opacity: 0.85 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  bottom: { paddingHorizontal: 18, paddingTop: 10, gap: 10 },
  fade: { position: "absolute", left: 0, right: 0, top: -24, height: 24 },
  saved: { alignItems: "center", justifyContent: "center", gap: 22 },
  savedRing: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 1, shadowRadius: 24, elevation: 12 },
});
