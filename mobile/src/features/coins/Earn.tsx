import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ReactNode } from "react";
import { Linking, StyleSheet, TextInput, View } from "react-native";
import Animated, { Easing, FadeInDown, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { PROGRESS, REPEAT, type CoinState, type TaskId } from "@/lib/coins";
import { fmtNum } from "@/lib/format";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { CoinGlyph, Glyph, type GlyphName } from "./glyphs";
import { QUEST_GLYPH, TASK_GLYPH, taskLink } from "./format";
import { Pill, Sheet, alpha, go, goWeb, plural } from "./kit";
import { tr } from "~/i18n";

type At = { x: number; y: number };
type Task = CoinState["tasks"][number];

/** Задания дня: четыре плитки, отмеченные — зелёные; все четыре — бонус. */
export function QuestsCard({ s }: { s: CoinState }) {
  const { t } = useTheme();
  const done = s.quests.filter((q) => q.done).length;
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.rowBetween}>
        <Txt v="h3">Задания дня</Txt>
        <Pill text={`${done} из ${s.quests.length}`} fg={done === s.quests.length ? t.good : t.accent} bg={done === s.quests.length ? t.goodBg : t.infoBg} />
      </View>
      <View style={styles.grid}>
        {s.quests.map((q, i) => (
          <Animated.View key={q.id} entering={FadeInDown.delay(80 + i * 60).duration(380)} style={styles.qCell}>
            <View style={[styles.quest, { backgroundColor: q.done ? t.goodBg : t.fill, borderColor: q.done ? alpha(t.good, 0.35) : t.line }]}>
              <View style={[styles.qIcon, { backgroundColor: q.done ? t.good : t.surface, borderColor: q.done ? t.good : t.line2 }]}>
                {q.done ? (
                  <Animated.View entering={ZoomIn.springify().damping(12)}><Glyph name="check" size={18} color={t.surface} width={2.8} /></Animated.View>
                ) : (
                  <Glyph name={QUEST_GLYPH[q.id] ?? "spark"} size={18} color={t.muted} />
                )}
              </View>
              <Txt v="small" style={{ flex: 1, color: q.done ? t.good : t.ink }} numberOfLines={2}>{q.title}</Txt>
            </View>
          </Animated.View>
        ))}
      </View>
      <View style={[styles.bonus, { backgroundColor: s.dailyBonus.done ? t.goodBg : alpha(t.gold, 0.14) }]}>
        <Glyph name="gift" size={18} color={s.dailyBonus.done ? t.good : t.gold} />
        <Txt v="small" style={{ flex: 1, color: s.dailyBonus.done ? t.good : t.ink }}>
          {s.dailyBonus.done ? `Бонус +${s.dailyBonus.reward} за все задания получен` : `Выполни все четыре — бонус +${s.dailyBonus.reward}`}
        </Txt>
      </View>
    </Card>
  );
}

/** Разовые задания: «Забрать» для выполненных, «Открыть» → «Я подписался» для подписок, «Выполнить» — переход. */
export function TasksList({ s, busy, onClaim, onFeedback }: { s: CoinState; busy: string | null; onClaim: (id: TaskId, at: At) => void; onFeedback: () => void }) {
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const order = { ready: 0, todo: 1, claimed: 2 } as const;
  const list = s.tasks.filter((x) => x.kind !== "form").sort((a, b) => order[a.status] - order[b.status]);
  const feedback = s.tasks.find((x) => x.id === "feedback" && x.status !== "claimed");
  return (
    <View style={{ gap: 10 }}>
      {list.map((task, i) => (
        <Animated.View key={task.id} entering={FadeInDown.delay(60 + i * 50).duration(380)}>
          <TaskRow task={task} busy={busy === task.id} opened={opened.has(task.id)} onOpened={() => setOpened((o) => new Set(o).add(task.id))} onClaim={onClaim} />
        </Animated.View>
      ))}
      {feedback && (
        <Row glyph="chat" title={feedback.title} hint="Что нравится и чего не хватает — от 30 символов" reward={feedback.reward}>
          <Mini title="Написать" kind="ghost" onPress={onFeedback} />
        </Row>
      )}
      <Row glyph="target" title="Пройти мок или урок" hint={`+${REPEAT.mock} за мок (до ${REPEAT.mockPerDay} в день), +${REPEAT.lesson} за каждый урок с тестом от 60%`}>
        <Mini title="Начать" kind="ghost" onPress={() => go("/mocks")} />
      </Row>
    </View>
  );
}

function TaskRow({ task, busy, opened, onOpened, onClaim }: { task: Task; busy: boolean; opened: boolean; onOpened: () => void; onClaim: (id: TaskId, at: At) => void }) {
  const { t } = useTheme();
  const link = taskLink(task.id, task.href);
  let action: ReactNode = null;
  if (task.status === "claimed") {
    action = <Pill text="получено" fg={t.good} bg={t.goodBg} icon={<Glyph name="check" size={12} color={t.good} width={2.6} />} />;
  } else if (task.status === "ready") {
    action = <Mini title="Забрать" kind="gold" busy={busy} glow onPress={(at) => onClaim(task.id, at)} />;
  } else if (link?.kind === "follow") {
    action = opened
      ? <Mini title={task.id === "telegram_channel" ? "Проверить" : "Я подписался"} kind="primary" busy={busy} onPress={(at) => onClaim(task.id, at)} />
      : <Mini title="Открыть" kind="ghost" icon="external" onPress={() => { Linking.openURL(link.url).catch(() => {}); setTimeout(onOpened, 1500); }} />;
  } else if (link?.kind === "app") {
    action = <Mini title="Выполнить" kind="ghost" onPress={() => go(link.path)} />;
  } else if (link?.kind === "web") {
    action = <Mini title="Выполнить" kind="ghost" onPress={() => goWeb(link.path, link.title)} />;
  }
  return (
    <Row glyph={TASK_GLYPH[task.id] ?? "checkCircle"} title={task.title} hint={task.hint} reward={task.reward} ready={task.status === "ready"} dim={task.status === "claimed"}>
      {action}
    </Row>
  );
}

function Row({ glyph, title, hint, reward, ready, dim, children }: { glyph: GlyphName; title: string; hint: string; reward?: number; ready?: boolean; dim?: boolean; children?: ReactNode }) {
  const { t } = useTheme();
  return (
    <Card style={[styles.task, ready && { borderColor: alpha(t.gold, 0.7) }, dim && { opacity: 0.62 }]}>
      {ready ? (
        <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tIcon}>
          <Glyph name={glyph} size={20} color={t.navy[1]} />
        </LinearGradient>
      ) : (
        <View style={[styles.tIcon, { backgroundColor: t.fill }]}><Glyph name={glyph} size={20} color={t.accent} /></View>
      )}
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.titleRow}>
          <Txt v="title" style={{ flex: 1 }} numberOfLines={3}>{title}</Txt>
          {reward ? (
            <View style={[styles.reward, { backgroundColor: alpha(t.gold, t.dark ? 0.14 : 0.2) }]}>
              <CoinGlyph size={14} color={t.gold} rim={t.navy[1]} />
              <Txt v="small" style={{ color: t.dark ? t.gold : t.eyebrow }}>+{reward}</Txt>
            </View>
          ) : null}
        </View>
        <Txt v="tiny" color="faint" numberOfLines={3}>{hint}</Txt>
        {children ? <View style={styles.actions}>{children}</View> : null}
      </View>
    </Card>
  );
}

/** Маленькая кнопка в строке: золотая («Забрать»), главная или контурная. */
export function Mini({ title, kind, onPress, busy, glow, icon }: { title: string; kind: "gold" | "primary" | "ghost"; onPress: (at: At) => void; busy?: boolean; glow?: boolean; icon?: GlyphName }) {
  const { t } = useTheme();
  const reduce = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!glow || reduce) return;
    pulse.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [glow, pulse, reduce]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.25 + pulse.value * 0.5, transform: [{ scale: 1 + pulse.value * 0.08 }] }));
  const press = (e: { nativeEvent: { pageX: number; pageY: number } }) => onPress({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
  const label = busy ? "…" : title;
  if (kind === "ghost")
    return (
      <Press onPress={press} disabled={busy} haptic="select" style={[styles.mini, { borderWidth: 1, borderColor: t.line2, backgroundColor: t.fill }]} accessibilityRole="button">
        <Txt v="small">{label}</Txt>
        {icon ? <Glyph name={icon} size={14} color={t.muted} /> : null}
      </Press>
    );
  const colors: [string, string] = kind === "gold" ? [t.gold, t.acc] : t.cta;
  return (
    <Press onPress={press} disabled={busy} haptic="medium" accessibilityRole="button">
      {glow && <Animated.View style={[StyleSheet.absoluteFill, styles.halo, { backgroundColor: alpha(t.gold, 0.5) }, halo]} />}
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.mini, busy && { opacity: 0.6 }]}>
        <Txt v="small" style={{ color: kind === "gold" ? t.navy[1] : t.onCta, fontFamily: FONT.heavy }}>{label}</Txt>
      </LinearGradient>
    </Press>
  );
}

/** Монеты за рост — считает сервер по результатам, каждый рост — один раз. */
export function ProgressCard() {
  const { t } = useTheme();
  const rows: [GlyphName, string, string][] = [
    ["trend", "Рост силы профиля", `+${PROGRESS.strengthPoint} за каждый новый пункт из 100`],
    ["star", "Личный рекорд в моке", `+${PROGRESS.personalBest} (SAT — каждые +${PROGRESS.satStep} баллов, IELTS — +${fmtNum(PROGRESS.ieltsStep)})`],
    ["flag", "Шаг дорожной карты выполнен", `+${PROGRESS.step}, до ${PROGRESS.stepsPerDay} в день`],
  ];
  return (
    <Card style={{ gap: 12 }}>
      <Txt v="h3">Монеты за прогресс</Txt>
      <Txt v="small" color="muted">Растёшь — получаешь. Считает сервер по твоим результатам, каждый рост — один раз.</Txt>
      {rows.map(([g, k, v], i) => (
        <View key={k} style={[styles.prog, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
          <Glyph name={g} size={18} color={t.acc} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="small">{k}</Txt>
            <Txt v="tiny" style={{ color: t.dark ? t.gold : t.eyebrow }}>{v}</Txt>
          </View>
        </View>
      ))}
    </Card>
  );
}

/** Отзыв о UniHelper: оценка 1–5 и текст от 30 символов (награда — один раз, начисляет сервер). */
export function FeedbackSheet({ open, reward, onClose, onSend }: { open: boolean; reward: number; onClose: () => void; onSend: (rating: number, text: string) => Promise<string | null> }) {
  const { t } = useTheme();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const left = 30 - text.trim().length;
  const send = async () => {
    setBusy(true);
    setErr(null);
    const e = await onSend(rating, text.trim());
    setBusy(false);
    if (e) setErr(e);
    else setText("");
  };
  return (
    <Sheet open={open} onClose={onClose}>
      <View style={styles.rowBetween}>
        <Txt v="h3">Отзыв о UniHelper</Txt>
        <View style={styles.reward}><CoinGlyph size={16} color={t.gold} rim={t.navy[1]} /><Txt v="title" style={{ color: t.dark ? t.gold : t.eyebrow }}>+{reward}</Txt></View>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={tr("Оценка")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Press key={n} haptic="select" onPress={() => setRating(n)} style={[styles.star, { backgroundColor: rating >= n ? alpha(t.gold, 0.18) : t.fill, borderColor: rating >= n ? alpha(t.gold, 0.6) : t.line }]} accessibilityRole="radio" accessibilityState={{ checked: rating === n }} accessibilityLabel={`${n}`}>
            <Glyph name="star" size={22} color={rating >= n ? t.gold : t.faint} fill={rating >= n ? t.gold : "none"} />
          </Press>
        ))}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        maxLength={2000}
        multiline
        placeholder={tr("Что нравится, что неудобно, чего не хватает")}
        placeholderTextColor={t.faint}
        style={[styles.input, { color: t.ink, backgroundColor: t.fill, borderColor: t.line2, fontFamily: FONT.regular }]}
        accessibilityLabel={tr("Текст отзыва")}
      />
      {err ? <Txt v="small" style={{ color: t.bad }}>{err}</Txt> : null}
      <Button title={left > 0 ? `Ещё ${left} ${plural(left, "символ", "символа", "символов")}` : "Отправить"} disabled={busy || left > 0} loading={busy} onPress={send} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", margin: -4 },
  qCell: { width: "50%", padding: 4 },
  quest: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, padding: 10, minHeight: 62 },
  qIcon: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  bonus: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  task: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  actions: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  tIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  reward: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  mini: { minHeight: 40, paddingHorizontal: 14, borderRadius: 13, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, overflow: "hidden" },
  halo: { borderRadius: 16, margin: -4 },
  prog: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 10 },
  star: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 110, maxHeight: 180, borderRadius: 16, borderWidth: 1, padding: 14, fontSize: 15, lineHeight: 21, textAlignVertical: "top" },
});
