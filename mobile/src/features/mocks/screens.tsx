import { router } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeInUp, FadeOutUp, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { CoinGlyph } from "~/features/coins/glyphs";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { SECTION_TITLE, fmtTime, glyphFor, isPartial, questionsWord, scopeLabel, specLines, toneFor } from "./catalog";
import { Glyph, type GlyphName } from "./glyphs";
import { GlyphBadge, RoundButton } from "./ui";
import { PartsBreakdown, Transcripts } from "./listenResult";
import { ReviewList } from "./result";
import type { Active, Exam, MockResult, MockScope, NativeSection, ReviewItem } from "./types";

// Экраны вокруг мока: перед стартом, между модулями, ожидание ответа сервера, пауза, прерывание хард-попытки.

const hardRules = (section: NativeSection): { glyph: GlyphName; text: string; strong?: boolean }[] => [
  section === "listening"
    ? { glyph: "lock", text: "Не выходи из приложения до конца теста: свернул, открыл другое приложение или ответил на звонок — попытка прервана.", strong: true }
    : { glyph: "lock", text: "Не выходи из приложения до конца модуля: свернул, открыл другое приложение или ответил на звонок — попытка прервана.", strong: true },
  { glyph: "pause", text: "Таймер идёт на сервере: паузы нет, перезапуск приложения не останавливает время." },
  { glyph: "bulb", text: "Подсказок и проверки ответа нет — разбор после сдачи." },
  { glyph: "xCircle", text: "Скриншоты и запись экрана отключены." },
  { glyph: "spark", text: "Перед стартом включи «Не беспокоить» и поставь телефон на зарядку." },
];

/** Перед стартом: что внутри, сколько длится, правила лёгкого режима. */
export function Intro(props: {
  exam: Exam; section: NativeSection; scope: MockScope; busy: boolean; error: string | null; other: Active | null; onStart: () => void; onClose: () => void;
  lock: { text: string; label: string; onPart: () => void } | null;
  /** Хард-режим: выбранный режим, переключатель (нет — хард для этого мока недоступен), согласие и открытие за монеты. */
  mode: "light" | "hard";
  onMode?: (m: "light" | "hard") => void;
  agree: boolean;
  onAgree: (v: boolean) => void;
  coin: { price: number; busy: boolean; onBuy: () => void } | null;
  /** Секция полного мока: какая по счёту и что дальше. */
  note?: string | null;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { section, scope } = props;
  const sat = props.exam === "sat";
  const hard = props.mode === "hard";
  const [fam, ...rest] = SECTION_TITLE[section].split(" · ");
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 20, paddingBottom: 24, gap: 18 }} showsVerticalScrollIndicator={false}>
        <RoundButton glyph="close" label="Закрыть" onPress={props.onClose} />
        {props.note ? (
          <View style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Glyph name="grid" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{props.note}</Txt>
          </View>
        ) : null}
        <Animated.View entering={FadeInDown.duration(520)} style={{ gap: 14, marginTop: 6 }}>
          <Breathing><GlyphBadge glyph={glyphFor(section)} tone={toneFor(section)} size={68} /></Breathing>
          <View style={{ gap: 4 }}>
            <Txt v="eyebrow">{hard ? `${fam} · хард-режим` : `${fam} · лёгкий режим`}</Txt>
            <Txt v="h1">{rest.join(" · ")}</Txt>
            {isPartial(scope) ? <Txt v="h3" serif style={{ color: t.acc, fontSize: 24, lineHeight: 28 }}>{scopeLabel(scope)}</Txt> : null}
          </View>
        </Animated.View>
        {props.onMode ? (
          <View style={{ gap: 8 }}>
            <Segmented<"light" | "hard"> items={[{ key: "light", label: "Лёгкий" }, { key: "hard", label: "Хард" }]} value={props.mode} onChange={props.onMode} />
            <Txt v="small" color="muted">{hard ? "Как на экзамене: жёсткий таймер, без паузы и подсказок. Результат идёт в силу профиля." : "Тренировка: таймер можно остановить, есть подсказка и проверка ответа."}</Txt>
          </View>
        ) : null}
        <View style={{ gap: 2 }}>
          {specLines(section, scope, props.mode).map((l, i) => (
            <Animated.View key={l.text} entering={FadeInDown.delay(120 + i * 60).duration(420)} style={styles.spec}>
              <View style={[styles.specIcon, { backgroundColor: t.fill }]}><Glyph name={l.glyph} size={18} color={t.accent} /></View>
              <Txt style={{ flex: 1 }}>{l.text}</Txt>
            </Animated.View>
          ))}
        </View>
        {hard ? (
          <Animated.View entering={FadeInDown.duration(320)} style={[styles.hardBox, { backgroundColor: t.surface, borderColor: t.line }]}>
            <Txt v="title">Правила хард-режима</Txt>
            {hardRules(section).map((r) => (
              <View key={r.text} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                <Glyph name={r.glyph} size={17} color={r.strong ? t.warn : t.accent} />
                <Txt v="small" style={{ flex: 1, color: r.strong ? t.ink : t.muted, fontWeight: r.strong ? "700" : undefined }}>{r.text}</Txt>
              </View>
            ))}
            <Txt v="tiny" color="faint">Честно: хард-режим не видит второе устройство. Это тренировка самодисциплины, а не прокторинг.</Txt>
            <Press onPress={() => props.onAgree(!props.agree)} haptic="select" accessibilityRole="checkbox" accessibilityState={{ checked: props.agree }} style={[styles.agree, { borderColor: props.agree ? t.accent : t.line2, backgroundColor: props.agree ? t.infoBg : "transparent" }]}>
              <View style={[styles.box, { borderColor: props.agree ? t.accent : t.line2, backgroundColor: props.agree ? t.accent : "transparent" }]}>
                {props.agree ? <Glyph name="check" size={14} color={t.onCta} /> : null}
              </View>
              <Txt v="small" style={{ flex: 1, color: t.ink }}>Понимаю: выход из приложения до конца завершит попытку без балла</Txt>
            </Press>
          </Animated.View>
        ) : null}
        {sat && scope.kind === "full" ? (
          <Animated.View entering={FadeIn.delay(500)} style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Glyph name="layers" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>Второй модуль собирается по результату первого — лёгкая или сложная ветка. Внутри модуля можно возвращаться к вопросам, к прошлому модулю — нельзя.</Txt>
          </Animated.View>
        ) : null}
        {section === "listening" ? (
          <Animated.View entering={FadeIn.delay(500)} style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Glyph name="headphones" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{hard ? "Лучше в наушниках и в тихом месте. Записи скачаются до старта — проверь интернет." : "Лучше в наушниках. Если для теста ещё нет записи, его прочитает голос телефона — это звучит проще, чем на экзамене."}</Txt>
          </Animated.View>
        ) : null}
        {isPartial(scope) ? (
          <Txt v="small" color="muted">Это часть мока: в результате — уровень 1–9 по части, сколько верно и разбор по темам. Это ориентир, а не балл экзамена; в профиль и графики не идёт.</Txt>
        ) : null}
        {props.lock ? (
          <View style={[styles.note, { backgroundColor: t.warnBg }]}>
            <Glyph name="lock" size={18} color={t.warn} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{props.lock.text}</Txt>
          </View>
        ) : null}
        {props.other ? (
          <View style={[styles.note, { backgroundColor: t.warnBg }]}>
            <Glyph name="pause" size={18} color={t.warn} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{`Незаконченный мок «${SECTION_TITLE[props.other.section]}» будет заменён этим.`}</Txt>
          </View>
        ) : null}
        <Txt v="small" color="faint">{hard ? "Балл мока — примерная оценка диапазоном, а не официальный результат. Хард-мок идёт в силу профиля с пометкой «по моку»." : "Балл мока — примерная оценка диапазоном, а не официальный результат. Лёгкий режим в силу профиля не идёт."}</Txt>
        {props.error ? (
          <Animated.View entering={FadeInDown.duration(260)} style={[styles.note, { backgroundColor: t.badBg }]}>
            <Glyph name="xCircle" size={18} color={t.bad} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{props.error}</Txt>
          </Animated.View>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: Math.max(ins.bottom, 12) + 8, paddingTop: 8, gap: 10 }}>
        {props.lock ? (
          <>
            <Button title={props.lock.label} onPress={props.lock.onPart} icon={<Glyph name="play" size={18} color={t.onCta} fill={t.onCta} />} />
            <Button title="Подробнее о Pro" kind="ghost" onPress={() => router.push("/pro")} />
          </>
        ) : props.coin ? (
          <>
            <Button title={`Открыть за ${props.coin.price} UniCoins`} loading={props.coin.busy} onPress={props.coin.onBuy} icon={<CoinGlyph size={20} />} />
            <Button title="Подробнее о Pro" kind="ghost" onPress={() => router.push("/pro")} />
          </>
        ) : (
          <Button
            title={props.busy ? "Готовим вопросы…" : hard ? "Начать хард-мок" : "Начать мок"}
            loading={props.busy}
            disabled={hard && !props.agree}
            onPress={props.onStart}
            icon={<Glyph name={hard ? "lock" : "play"} size={18} color={t.onCta} fill={hard ? "none" : t.onCta} />}
          />
        )}
        {hard && !props.agree && !props.coin && !props.lock ? <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Отметь, что правила понятны</Txt> : null}
      </View>
    </View>
  );
}

function Breathing({ children }: { children: ReactNode }) {
  const s = useSharedValue(0);
  useEffect(() => { s.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true); }, [s]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * s.value }, { rotate: `${-3 + 6 * s.value}deg` }] }));
  return <Animated.View style={[{ alignSelf: "flex-start" }, a]}>{children}</Animated.View>;
}

/** Между модулями SAT: модуль сдан, следующий собран по результату. Таймер стоит. */
export function Between({ a, onGo }: { a: Active; onGo: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const prev = a.att.module - 1;
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 24, gap: 16, paddingTop: ins.top }}>
        <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.bigCheck, { backgroundColor: t.goodBg, borderColor: t.good }]}>
          <Glyph name="check" size={46} color={t.good} width={2.8} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(160).duration(480)} style={{ gap: 8 }}>
          <Txt v="eyebrow">{`Модуль ${prev} из ${a.att.totalModules} сдан`}</Txt>
          <Txt v="h1">{"Дальше —\n"}<Txt v="h1" serif style={{ color: t.acc, fontSize: 40 }}>{`модуль ${a.att.module}`}</Txt></Txt>
          <Txt color="muted">Он собран по твоему результату в первом модуле. К модулю {prev} вернуться уже нельзя. Таймер начнётся, когда нажмёшь «Начать».</Txt>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(260).duration(480)} style={{ flexDirection: "row", gap: 10 }}>
          <Pill glyph="layers" text={questionsWord(a.att.questions.length)} />
          <Pill glyph="history" text={`${Math.round(a.att.durationSec / 60)} мин`} />
        </Animated.View>
      </View>
      <Animated.View entering={FadeInUp.delay(360).duration(420)} style={{ paddingHorizontal: 24, paddingBottom: Math.max(ins.bottom, 12) + 10 }}>
        <Button title={`Начать модуль ${a.att.module}`} onPress={onGo} icon={<Glyph name="play" size={18} color={t.onCta} fill={t.onCta} />} />
      </Animated.View>
    </View>
  );
}

function Pill({ glyph, text }: { glyph: "layers" | "history"; text: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: t.surface, borderColor: t.line }]}>
      <Glyph name={glyph} size={16} color={t.accent} />
      <Txt v="small">{text}</Txt>
    </View>
  );
}

/** Ждём сервер: сдаём модуль или считаем результат. */
export function Busy({ text }: { text: string }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(200)} style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.bg, zIndex: 70 }]}>
      <Orbit />
      <Txt v="h3" style={{ marginTop: 22 }}>{text}</Txt>
      <Txt v="small" color="faint" style={{ marginTop: 4 }}>Ответы уже сохранены на телефоне</Txt>
    </Animated.View>
  );
}

/** Три точки, бегущие по кругу, — спокойнее, чем спиннер. */
function Orbit() {
  const { t } = useTheme();
  const r = useSharedValue(0);
  useEffect(() => { r.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1, false); }, [r]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value * 360}deg` }] }));
  return (
    <View style={{ width: 64, height: 64, alignItems: "center", justifyContent: "center" }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: 32, borderWidth: 2, borderColor: t.line }]} />
      <Animated.View style={[StyleSheet.absoluteFill, a]}>
        <View style={[styles.orb, { backgroundColor: t.acc, left: 27, top: -5 }]} />
        <View style={[styles.orb, { backgroundColor: t.blue, left: 55, top: 44, width: 8, height: 8 }]} />
        <View style={[styles.orb, { backgroundColor: t.gold, left: 1, top: 44, width: 7, height: 7 }]} />
      </Animated.View>
    </View>
  );
}

/** Пауза: вопросы скрыты, таймер стоит. */
export function PauseCover({ a, onResume, resumed }: { a: Active; onResume: () => void; resumed: boolean }) {
  const { t } = useTheme();
  const total = a.att.questions.length;
  const done = a.att.questions.filter((q) => (a.answers[q.id] ?? "") !== "").length;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.bg, zIndex: 40, paddingHorizontal: 30 }]}>
      <Animated.View entering={ZoomIn.springify().damping(13)} style={[styles.bigCheck, { backgroundColor: t.infoBg, borderColor: t.accent }]}>
        <Glyph name="pause" size={40} color={t.accent} width={3} />
      </Animated.View>
      <Txt v="h2" style={{ marginTop: 18, textAlign: "center" }}>{resumed ? "С возвращением" : "Пауза"}</Txt>
      <Txt color="muted" style={{ textAlign: "center", marginTop: 6 }}>
        {resumed ? `Мок ждал тебя: отвечено ${done} из ${total}, осталось ${fmtTime(a.remaining)}.` : "Таймер остановлен, вопросы скрыты."}
      </Txt>
      <View style={{ alignSelf: "stretch", marginTop: 26 }}>
        <Button title="Продолжить" onPress={onResume} icon={<Glyph name="play" size={18} color={t.onCta} fill={t.onCta} />} />
      </View>
    </Animated.View>
  );
}

/** Короткое сообщение сверху (ошибка сети и т. п.). */
export function Toast({ text, top }: { text: string; top: number }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(260)} exiting={FadeOutUp.duration(200)} style={[styles.toast, { top, backgroundColor: t.surface, borderColor: t.line2 }]} pointerEvents="none">
      <Glyph name="xCircle" size={18} color={t.bad} />
      <Txt v="small" style={{ flex: 1 }}>{text}</Txt>
    </Animated.View>
  );
}

/** Попытка уже закрыта сервером. */
export function Closed({ onNew, onBack }: { onNew: () => void; onBack: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={[styles.center, { flex: 1, paddingHorizontal: 28, gap: 10 }]}>
        <View style={[styles.bigCheck, { backgroundColor: t.warnBg, borderColor: t.warn }]}><Glyph name="flag" size={38} color={t.warn} /></View>
        <Txt v="h2" style={{ textAlign: "center", marginTop: 8 }}>Эта попытка уже закрыта</Txt>
        <Txt color="muted" style={{ textAlign: "center" }}>Похоже, её уже сдали — например, на другом устройстве. Начни новую: вопросы будут другие.</Txt>
      </View>
      <View style={{ paddingHorizontal: 24, paddingBottom: Math.max(ins.bottom, 12) + 10, gap: 10 }}>
        <Button title="Новая попытка" onPress={onNew} />
        <Button title="К мокам" kind="ghost" onPress={onBack} />
      </View>
    </View>
  );
}

/** Хард-попытка прервана: что случилось, что сохранилось, разбор и как дойти до конца в следующий раз. */
export function Interrupted(props: {
  reason: string;
  answered: number;
  review: ReviewItem[] | null;
  /** Listening: текст записи по частям (приходит вместе с разбором). */
  transcripts?: MockResult["transcripts"] | null;
  /** Секция полного мока: он тоже закончен без итога. */
  full?: boolean;
  reviewBusy: boolean;
  onReview: () => void;
  onNew: () => void;
  onBack: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 24, paddingHorizontal: 22, paddingBottom: 24, gap: 14 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={ZoomIn.duration(380)} style={[styles.bigCheck, { backgroundColor: t.warnBg, borderColor: t.warn, alignSelf: "center" }]}>
          <Glyph name="lock" size={36} color={t.warn} />
        </Animated.View>
        <Txt v="h2" style={{ textAlign: "center" }}>Попытка прервана</Txt>
        <Txt color="muted" style={{ textAlign: "center" }}>{`${props.reason} В хард-режиме это завершает попытку — балл не засчитан.`}</Txt>
        {props.full ? <Txt v="small" color="muted" style={{ textAlign: "center" }}>Полный мок закончен без итога. Пройденные секции — в истории попыток.</Txt> : null}
        <View style={[styles.note, { backgroundColor: t.fill }]}>
          <Glyph name="check" size={18} color={t.accent} />
          <Txt v="small" style={{ flex: 1, color: t.ink }}>
            {props.answered ? `Сохранились ответы на ${questionsWord(props.answered)} — в разборе видно, где ошибка.` : "Ответов не было — разбор покажет вопросы с решениями."}
          </Txt>
        </View>
        <View style={{ gap: 6 }}>
          <Txt v="title">Чтобы дойти до конца в следующий раз</Txt>
          {["Включи «Не беспокоить»: уведомление и звонок уводят из приложения.", "Закрой мессенджеры и поставь телефон на зарядку.", "Не открывай шторку и другие приложения до конца модуля."].map((x) => (
            <View key={x} style={{ flexDirection: "row", gap: 10 }}>
              <Txt color="accent">•</Txt>
              <Txt v="small" color="muted" style={{ flex: 1 }}>{x}</Txt>
            </View>
          ))}
        </View>
        {props.review ? (
          <Animated.View entering={FadeInDown.duration(360)} style={{ gap: 10, marginTop: 4 }}>
            <ReviewList items={props.review} />
            <PartsBreakdown review={props.review} />
            {props.transcripts?.length ? <Transcripts parts={props.transcripts} review={props.review} /> : null}
          </Animated.View>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(ins.bottom, 12) + 10, paddingTop: 8, gap: 10 }}>
        {!props.review ? <Button title="Разбор ответов" loading={props.reviewBusy} onPress={props.onReview} icon={<Glyph name="checkCircle" size={18} color={t.onCta} />} /> : null}
        {!props.full ? <Button title="Новая попытка" kind={props.review ? "primary" : "ghost"} onPress={props.onNew} /> : null}
        <Button title={props.full ? "К полному моку" : "К мокам"} kind="ghost" onPress={props.onBack} />
      </View>
    </View>
  );
}

/** Загрузка экрана мока. */
export function Loading() {
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={[StyleSheet.absoluteFill, styles.center]}><Orbit /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  spec: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8 },
  hardBox: { gap: 10, borderRadius: 20, borderWidth: 1, padding: 16 },
  agree: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, borderWidth: 1.5, padding: 12, marginTop: 2 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  specIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
  bigCheck: { width: 92, height: 92, borderRadius: 46, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, height: 40 },
  center: { alignItems: "center", justifyContent: "center" },
  orb: { position: "absolute", width: 10, height: 10, borderRadius: 5 },
  toast: { position: "absolute", left: 14, right: 14, zIndex: 80, flexDirection: "row", gap: 10, alignItems: "center", borderRadius: 16, borderWidth: 1, padding: 14, elevation: 12, shadowColor: "#050a24", shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
});
