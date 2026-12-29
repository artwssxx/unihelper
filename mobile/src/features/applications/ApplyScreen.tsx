import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import Animated, { Easing, FadeIn, Keyframe, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  applyBody, draftHasContent, filesForCheck, firstErrorPage, formPages, formSize, initialAnswers, keptFields, pageErrorKeys, pageIndex, restoreDraft,
  submitErrorText, uploadErrorText, type PrefillSource, type UploadedFile,
} from "@/lib/applicationSteps";
import type { EventItem } from "@/lib/content/events";
import { STATUS_LABEL, applicationsOpen, canEdit, validateApplication, type Answer, type Answers, type ApplicationCfg } from "@/lib/eventForms";
import { loadRegs, useEventRegs, type MyApplication } from "~/features/events/regs";
import { refreshNotifications } from "~/features/notifications/store";
import { tr, trf } from "~/i18n";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { pickFile, sendApplication, uploadFile, type PickSource } from "./api";
import { clearDraft, readDraft, writeDraft } from "./draft";
import { FieldView } from "./fields";
import type { ShownFile } from "./FileField";
import { AIcon } from "./icons";
import { IntroStep } from "./IntroStep";
import { ErrorLine, StatusPill } from "./kit";
import { PaymentStep } from "./PaymentStep";
import { ReviewStep } from "./ReviewStep";
import { Success } from "./Success";

// Заявка на ивент «по заявке» — нативно, по шагам: вступление → вопросы страницами → оплата с чеком → проверка
// и согласия → отправка. Правила и тело запроса — общие с сайтом (lib/eventForms.ts, lib/applicationSteps.ts).
// Ответы копятся черновиком на телефоне — длинную форму можно закрыть и продолжить позже.

const enter = (from: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: from }] },
    100: { opacity: 1, transform: [{ translateX: 0 }], easing: Easing.out(Easing.cubic) },
  }).duration(360);
const leave = (to: number) =>
  new Keyframe({
    0: { opacity: 1, transform: [{ translateX: 0 }] },
    100: { opacity: 0, transform: [{ translateX: to }], easing: Easing.in(Easing.quad) },
  }).duration(180);
const IN_FWD = enter(56), IN_BACK = enter(-56), OUT_FWD = leave(-44), OUT_BACK = leave(44);

const exitTo = (id: string) => (router.canGoBack() ? router.back() : router.replace(`/event/${encodeURIComponent(id)}` as Href));

type AppEvent = EventItem & { application: ApplicationCfg };

export default function ApplyScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { me, content } = useData();
  const regs = useEventRegs();
  const uid = me?.user.id;
  const [draft, setDraft] = useState<unknown | undefined>(undefined);
  const [sent, setSent] = useState<{ updated: boolean } | null>(null);
  useEffect(() => { void loadRegs(); }, []);
  useEffect(() => {
    if (!uid || !id) return;
    let alive = true;
    readDraft(uid, id).then((d) => { if (alive) setDraft(d); });
    return () => { alive = false; };
  }, [uid, id]);

  const e = content?.events.find((x) => x.id === id) ?? null;
  if (sent && e) return <Success title={e.title} updated={sent.updated} onEvent={() => exitTo(id)} onList={() => router.replace("/notifications?tab=apps" as Href)} />;
  if (!content || !me || !uid || !regs.loaded || draft === undefined) return <Loading />;
  if (!e) return <Blocked title="Ивент не найден" text="Возможно, организатор убрал его из ленты." onBack={() => router.replace("/events" as Href)} back="Все ивенты" />;
  const cfg = e.registrationMode === "application" && e.application ? e.application : null;
  if (!cfg) return <Blocked title="Заявка не нужна" text="На этот ивент записываются без заявки — открой его и нажми «Записаться»." onBack={() => exitTo(id)} />;
  const prev = regs.apps[e.id] ?? null;
  const live = prev && prev.status !== "cancelled" ? prev : null;
  if (live && !canEdit(live.status))
    return <Blocked title="По заявке уже есть решение" text={trf("Статус: #. Изменить заявку уже нельзя.", tr(STATUS_LABEL[live.status]).toLowerCase())} status={live} onBack={() => exitTo(id)} />;
  if (!applicationsOpen(cfg, e.startsAt)) return <Blocked title="Приём заявок закрыт" text={live ? "Заявка отправлена — ждём решения организатора." : "Организатор больше не принимает заявки на этот ивент."} onBack={() => exitTo(id)} />;
  const data = me.data as { contact?: PrefillSource["contact"]; profile?: PrefillSource["profile"] };
  return <Form key={e.id} e={e as AppEvent} cfg={cfg} prev={prev} rawDraft={draft} uid={uid} src={{ contact: data.contact, profile: data.profile }} onSent={(updated) => setSent({ updated })} />;
}

function Form({ e, cfg, prev, rawDraft, uid, src, onSent }: {
  e: AppEvent; cfg: ApplicationCfg; prev: MyApplication | null; rawDraft: unknown; uid: string; src: PrefillSource; onSent: (updated: boolean) => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const live = prev && prev.status !== "cancelled" ? prev : null;

  // Начальное состояние — один раз: прошлая заявка и профиль, поверх — черновик с телефона.
  const [init] = useState(() => {
    const base = initialAnswers(cfg, prev?.answers, src);
    const d = restoreDraft(cfg, e.id, rawDraft, prev);
    const use = d && draftHasContent(d, base) ? d : null;
    return { base, draft: use };
  });
  const [answers, setAnswers] = useState<Answers>(() => (init.draft ? { ...init.base, ...init.draft.answers } : init.base));
  const [consents, setConsents] = useState<Record<string, boolean>>(() => init.draft?.consents ?? {});
  const [files, setFiles] = useState<UploadedFile[]>(() => init.draft?.files ?? []);
  const [dropped, setDropped] = useState<string[]>(() => init.draft?.dropped ?? []);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [restored, setRestored] = useState(Boolean(init.draft));
  const [resumeAt, setResumeAt] = useState(init.draft?.page ?? -1);
  const [order, setOrder] = useState(-1);
  const [dir, setDir] = useState<1 | -1>(1);
  /** Пришли на страницу из проверки («Изменить») — «Далее» ведёт обратно к проверке. */
  const [toReview, setToReview] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [kb, setKb] = useState(false);
  const dirty = useRef(false);
  const done = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<Record<string, number>>({});
  const baseY = useRef(0);

  const pages = useMemo(() => formPages(cfg, answers), [cfg, answers]);
  const idx = pageIndex(pages, order);
  const page = pages[idx];
  const kept = useMemo(() => keptFields(prev, files, dropped), [prev, files, dropped]);
  const size = useMemo(() => formSize(cfg, answers), [cfg, answers]);
  const fieldPages = pages.filter((p) => p.kind === "fields").length;

  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setKb(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setKb(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  // Черновик: через полсекунды после правки; при уходе с экрана — сразу.
  const snapshot = useRef({ answers, consents, files, dropped, order });
  useEffect(() => { snapshot.current = { answers, consents, files, dropped, order }; });
  const save = useCallback(() => {
    if (!dirty.current || done.current) return;
    const s = snapshot.current;
    void writeDraft(uid, { v: 1, eventId: e.id, at: new Date().toISOString(), answers: s.answers, consents: s.consents, files: s.files, dropped: s.dropped, page: s.order }).then((ok) => {
      if (ok) setSavedAt(Date.now());
    });
  }, [uid, e.id]);
  useEffect(() => {
    if (!dirty.current) return;
    const id = setTimeout(save, 500);
    return () => clearTimeout(id);
  }, [answers, consents, files, dropped, order, save]);
  useEffect(() => () => save(), [save]);

  const progress = useSharedValue((idx + 1) / pages.length);
  useEffect(() => { progress.set(withSpring((idx + 1) / pages.length, { damping: 20, stiffness: 140 })); }, [idx, pages.length, progress]);
  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const sx = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: sx.value }] }));
  const shake = () => {
    sx.set(withSequence(withTiming(-10, { duration: 45 }), withTiming(9, { duration: 70 }), withTiming(-6, { duration: 65 }), withTiming(3, { duration: 55 }), withTiming(0, { duration: 45 })));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };

  const touch = () => { dirty.current = true; };
  const set = (id: string, v: Answer) => {
    touch();
    setAnswers((a) => ({ ...a, [id]: v }));
    setErrors((x) => (x[id] ? { ...x, [id]: "" } : x));
    setFail(null);
  };
  const setConsent = (id: string, v: boolean) => {
    touch();
    setConsents((c) => ({ ...c, [id]: v }));
    setErrors((x) => ({ ...x, [`consent:${id}`]: "" }));
  };

  const go = (to: number, d: 1 | -1) => {
    const target = pages[Math.max(0, Math.min(pages.length - 1, to))];
    Keyboard.dismiss();
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (d !== dir) {
      setDir(d);
      requestAnimationFrame(() => setOrder(target.order));
    } else setOrder(target.order);
  };

  const scrollToError = (key: string) => {
    const y = ys.current[key];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, baseY.current + y - 16), animated: true });
    else if (page.kind !== "fields") scroll.current?.scrollToEnd({ animated: true });
  };

  const fileOf = (field: string): ShownFile | null => {
    const nf = files.find((f) => f.field === field);
    if (nf) return { name: nf.name, size: nf.size, uri: previews[field] || undefined };
    if (kept.includes(field)) {
      const pf = prev?.files.find((f) => f.field === field);
      return pf ? { name: pf.name, size: pf.size, kept: true } : null;
    }
    return null;
  };

  async function upload(field: string, source: PickSource) {
    if (uploading) return;
    const r = await pickFile(source);
    if (!r) return;
    if (!r.file) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setErrors((x) => ({ ...x, [field]: r.error === "open" ? "Не получилось открыть выбор файла" : uploadErrorText(r.error) }));
      return;
    }
    const picked = r.file;
    setUploading(field);
    const u = await uploadFile(e.id, field, picked);
    setUploading(null);
    if (!u.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setErrors((x) => ({ ...x, [field]: uploadErrorText(u.error) }));
      return;
    }
    touch();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setFiles((fs) => [...fs.filter((f) => f.field !== field), u.file]);
    setPreviews((p) => ({ ...p, [field]: picked.type.startsWith("image/") ? picked.uri : "" }));
    setDropped((d) => d.filter((x) => x !== field));
    setErrors((x) => ({ ...x, [field]: "" }));
  }
  const remove = (field: string) => {
    touch();
    if (files.some((f) => f.field === field)) setFiles((fs) => fs.filter((f) => f.field !== field));
    else setDropped((d) => (d.includes(field) ? d : [...d, field]));
  };

  const reset = () => {
    dirty.current = false;
    void clearDraft(uid, e.id);
    setAnswers(init.base);
    setConsents({});
    setFiles([]);
    setDropped([]);
    setPreviews({});
    setErrors({});
    setRestored(false);
    setResumeAt(-1);
    setSavedAt(null);
    Haptics.selectionAsync().catch(() => {});
  };

  const checkAll = () => validateApplication(cfg, answers, consents, filesForCheck(cfg, answers, files, kept));

  async function submit() {
    const all = checkAll();
    if (Object.keys(all).length) {
      setErrors(all);
      const i = firstErrorPage(pages, all);
      if (i >= 0 && i !== idx) { setToReview(true); go(i, -1); }
      shake();
      return;
    }
    setSending(true);
    setFail(null);
    const r = await sendApplication(applyBody(e.id, cfg, answers, consents, files, kept));
    setSending(false);
    if (r.ok) {
      done.current = true;
      await clearDraft(uid, e.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      void loadRegs();
      void refreshNotifications();
      onSent(Boolean(live));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    if (r.fields) {
      // Файл пропал из хранилища (например, его удалила отправка с другого устройства) — пусть прикрепят заново.
      if (r.error === "file") setFiles((fs) => fs.filter((f) => !r.fields?.[f.field]));
      setErrors(r.fields);
      const i = firstErrorPage(pages, r.fields);
      if (i >= 0 && i !== idx) { setToReview(true); go(i, -1); }
    }
    setFail(submitErrorText(r.error));
  }

  const next = () => {
    if (uploading || sending) return;
    setFail(null);
    if (page.kind === "intro") {
      go(resumeAt > -1 ? Math.max(1, pageIndex(pages, resumeAt)) : idx + 1, 1);
      setResumeAt(-1);
      return;
    }
    if (page.kind === "review") { void submit(); return; }
    const all = checkAll();
    const keys = pageErrorKeys(page, all);
    if (keys.length) {
      setErrors((x) => ({ ...x, ...Object.fromEntries(keys.map((k) => [k, all[k]])) }));
      shake();
      scrollToError(keys[0]);
      return;
    }
    if (toReview) {
      setToReview(false);
      go(pages.length - 1, 1);
      return;
    }
    go(idx + 1, 1);
  };

  const back = (): boolean => {
    if (sending) return true;
    if (idx > 0) { setToReview(false); go(idx - 1, -1); return true; }
    save();
    exitTo(e.id);
    return true;
  };
  const backRef = useRef(back);
  useEffect(() => { backRef.current = back; });
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => backRef.current());
    return () => sub.remove();
  }, []));

  const close = () => { save(); exitTo(e.id); };

  const body = () => {
    if (page.kind === "intro")
      return <IntroStep e={e} cfg={cfg} prev={prev} restored={restored} onReset={reset} size={size} steps={fieldPages} />;
    if (page.kind === "payment")
      return (
        <PaymentStep
          pay={cfg.payment}
          organizer={e.organizer}
          receipt={fileOf("receipt")}
          uploading={uploading === "receipt"}
          onPick={(s) => upload("receipt", s)}
          onRemove={() => remove("receipt")}
          error={errors.receipt}
        />
      );
    if (page.kind === "review")
      return (
        <ReviewStep
          cfg={cfg}
          pages={pages}
          answers={answers}
          fileOf={fileOf}
          receipt={fileOf("receipt")}
          consents={consents}
          setConsent={setConsent}
          errors={errors}
          onEdit={(o) => { setToReview(true); go(pageIndex(pages, o), -1); }}
          organizer={e.organizer}
          fail={null}
        />
      );
    const num = pages.filter((p) => p.kind === "fields").indexOf(page) + 1;
    const first = cfg.fields.find((f) => f.id === page.fieldIds[0]);
    return (
      <View style={{ gap: 22 }} onLayout={(ev) => { baseY.current = ev.nativeEvent.layout.y; }}>
        {first?.type !== "info" && <Txt v="eyebrow">{fieldPages > 1 ? `Вопросы · ${num} из ${fieldPages}` : "Вопросы"}</Txt>}
        {page.fieldIds.map((fid) => {
          const f = cfg.fields.find((x) => x.id === fid);
          if (!f) return null;
          return (
            <Animated.View key={fid} entering={FadeIn.duration(220)} onLayout={(ev) => { ys.current[fid] = ev.nativeEvent.layout.y; }}>
              <FieldView
                f={f}
                value={answers[fid]}
                set={(v) => set(fid, v)}
                error={errors[fid] || undefined}
                fileProps={f.type === "file" ? { file: fileOf(fid), uploading: uploading === fid, onPick: (s) => upload(fid, s), onRemove: () => remove(fid) } : undefined}
              />
            </Animated.View>
          );
        })}
      </View>
    );
  };

  const label =
    page.kind === "intro" ? (restored && resumeAt > -1 ? "Продолжить" : "Начать")
    : page.kind === "review" ? (sending ? "Отправляем…" : live ? "Отправить изменения" : "Отправить заявку")
    : toReview ? "К проверке"
    : "Далее";

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={[styles.head, { paddingTop: ins.top + 8 }]}>
          <Press onPress={close} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel={tr("Закрыть заявку, ответы сохранятся")} style={[styles.round, { backgroundColor: t.surface, borderColor: t.line2 }]}>
            <AIcon name="close" size={20} color={t.ink} />
          </Press>
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.headRow}>
              <Txt v="small" color="muted" numberOfLines={1} noTranslate style={{ flex: 1 }}>{e.title}</Txt>
              {savedAt ? (
                <Animated.View key={savedAt} entering={FadeIn.duration(200)} style={styles.saved}>
                  <AIcon name="check" size={13} color={t.good} width={2.6} />
                  <Txt v="tiny" style={{ color: t.good }}>черновик</Txt>
                </Animated.View>
              ) : null}
              <Txt v="small" color="faint">{`${idx + 1} из ${pages.length}`}</Txt>
            </View>
            <View style={[styles.track, { backgroundColor: t.fill, borderColor: t.line }]} accessible accessibilityRole="progressbar" accessibilityLabel={tr("Прогресс заявки")} accessibilityValue={{ min: 0, max: pages.length, now: idx + 1 }}>
              <Animated.View style={[styles.fill, bar]}>
                <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
              </Animated.View>
            </View>
          </View>
        </View>

        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <Animated.View style={shakeStyle}>
            <Animated.View key={page.order} entering={dir > 0 ? IN_FWD : IN_BACK} exiting={dir > 0 ? OUT_FWD : OUT_BACK}>
              {body()}
            </Animated.View>
          </Animated.View>
        </ScrollView>

        <View style={[styles.bottom, { paddingBottom: kb ? 12 : ins.bottom + 12, backgroundColor: t.bg }]}>
          <LinearGradient pointerEvents="none" colors={[`${t.bg}00`, t.bg]} style={styles.fade} />
          {fail ? <ErrorLine text={fail} /> : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {idx > 0 && (
              <Press onPress={back} disabled={sending} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel={tr("Назад")} style={[styles.backBtn, { backgroundColor: t.surface, borderColor: t.line2 }]}>
                <AIcon name="back" size={22} color={t.ink} />
              </Press>
            )}
            <Button
              title={label}
              onPress={next}
              loading={sending}
              disabled={Boolean(uploading)}
              icon={page.kind === "review" && !sending ? <AIcon name="send" size={18} color={t.onCta} /> : undefined}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function Loading() {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ paddingTop: ins.top + 14, paddingHorizontal: 18, gap: 16 }}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Skeleton w={44} h={44} r={22} />
          <View style={{ flex: 1, gap: 8 }}><Skeleton w="60%" h={14} /><Skeleton h={8} r={4} /></View>
        </View>
        <Skeleton h={0} r={24} style={{ height: undefined, aspectRatio: 16 / 9 }} />
        <Skeleton w="70%" h={26} />
        <View style={{ flexDirection: "row", gap: 8 }}><Skeleton w={110} h={36} r={18} /><Skeleton w={90} h={36} r={18} /></View>
        <Skeleton h={120} r={20} />
      </View>
    </View>
  );
}

function Blocked({ title, text, onBack, back = "Назад", status }: { title: string; text: string; onBack: () => void; back?: string; status?: MyApplication }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ paddingTop: ins.top + 14, paddingHorizontal: 18, gap: 16 }}>
        <Press onPress={onBack} haptic="select" accessibilityRole="button" accessibilityLabel={tr("Назад")} style={[styles.round, { backgroundColor: t.surface, borderColor: t.line2 }]}>
          <AIcon name="back" size={21} color={t.ink} />
        </Press>
        <Animated.View entering={FadeIn.duration(260)}>
          <Card style={{ gap: 12 }}>
            <View style={[styles.blockIcon, { backgroundColor: t.infoBg }]}><AIcon name="doc" size={24} color={t.accent} /></View>
            <Txt v="h3">{title}</Txt>
            {status ? <StatusPill status={status.status} big /> : null}
            <Txt color="muted">{text}</Txt>
            <Button title={back} kind="ghost" onPress={onBack} />
          </Card>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  saved: { flexDirection: "row", alignItems: "center", gap: 3 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  track: { height: 8, borderRadius: 5, borderWidth: 1, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 5, overflow: "hidden" },
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 40 },
  bottom: { paddingHorizontal: 18, paddingTop: 10, gap: 8 },
  fade: { position: "absolute", left: 0, right: 0, top: -24, height: 24 },
  backBtn: { width: 54, height: 54, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  blockIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
