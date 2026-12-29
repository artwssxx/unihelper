import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { whenText, type EventItem } from "@/lib/content/events";
import type { ApplicationCfg } from "@/lib/eventForms";
import { EventCover } from "~/features/events/Cover";
import { EventText } from "~/features/events/EventText";
import type { MyApplication } from "~/features/events/regs";
import { tr, trf, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { AIcon, type AIconName } from "./icons";
import { Banner, OrgText, fmtWhen } from "./kit";
import { money } from "./PaymentStep";

// Первая страница заявки: ивент, сколько вопросов и минут, срок приёма, оплата, просьба организатора уточнить,
// восстановленный черновик и пояснение организатора над формой.

export function IntroStep({ e, cfg, prev, restored, onReset, size, steps }: {
  e: EventItem; cfg: ApplicationCfg; prev: MyApplication | null; restored: boolean; onReset: () => void;
  size: { questions: number; minutes: number }; steps: number;
}) {
  const { t } = useTheme();
  const lang = useLang();
  const live = prev && prev.status !== "cancelled" ? prev : null;
  const until = cfg.deadline ? new Date(cfg.deadline) : null;
  const deadline = until && !Number.isNaN(until.getTime()) ? fmtWhen(cfg.deadline as string) : null;
  return (
    <View style={{ gap: 16 }}>
      <Animated.View entering={FadeInDown.duration(380)} style={[styles.event, { backgroundColor: t.surface, borderColor: t.line }]}>
        <EventCover e={e} label={false} style={styles.cover} />
        <View style={{ padding: 14, gap: 4 }}>
          <Txt v="eyebrow">{live ? "Изменение заявки" : "Заявка на участие"}</Txt>
          <OrgText v="h3" selectable={false}>{e.title}</OrgText>
          <Txt v="small" color="muted" noTranslate>{whenText(e, lang)}</Txt>
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(70).duration(380)} style={styles.facts}>
        <Fact icon="list" text={trf("Вопросов: #", size.questions)} />
        <Fact icon="clock" text={trf("≈ # мин", size.minutes)} />
        {cfg.payment.enabled && <Fact icon="card" text={cfg.payment.amount != null ? money(cfg.payment.amount, cfg.payment.currency) : tr("платно")} />}
        {deadline && <Fact icon="calendar" text={trf("до #", deadline)} />}
      </Animated.View>

      {live?.status === "needs_info" && live.reply ? (
        <Animated.View entering={FadeInDown.delay(120).duration(380)}>
          <Banner tone="warn" icon="chat" title="Организатор просит уточнить">
            <OrgText v="small">{live.reply}</OrgText>
          </Banner>
        </Animated.View>
      ) : live ? (
        <Animated.View entering={FadeInDown.delay(120).duration(380)}>
          <Banner tone="info" icon="pen" title="Ты меняешь отправленную заявку">
            <Txt v="small" color="muted">Ответы уже заполнены. Организатор получит обновлённую версию; файлы останутся, если их не заменить.</Txt>
          </Banner>
        </Animated.View>
      ) : null}

      {restored && (
        <Animated.View entering={FadeInDown.delay(150).duration(380)}>
          <Banner tone="good" icon="docCheck" title="Черновик восстановлен">
            <Txt v="small" color="muted">Ответы сохранились на телефоне — продолжай с того места, где остановился(ась).</Txt>
            <Press onPress={onReset} haptic="select" style={styles.reset} accessibilityRole="button">
              <AIcon name="reset" size={15} color={t.accent} />
              <Txt v="small" color="accent">Начать заново</Txt>
            </Press>
          </Banner>
        </Animated.View>
      )}

      {cfg.intro.trim() ? (
        <Animated.View entering={FadeInDown.delay(180).duration(380)} style={{ gap: 8 }}>
          <Txt v="eyebrow">От организатора</Txt>
          <EventText text={cfg.intro} />
        </Animated.View>
      ) : null}

      <Animated.View entering={FadeInDown.delay(220).duration(380)} style={[styles.path, { borderColor: t.line, backgroundColor: t.fill }]}>
        <PathStep n={1} text={steps > 1 ? `Вопросы — ${steps} ${steps < 5 ? "страницы" : "страниц"}` : "Вопросы — одна страница"} />
        {cfg.payment.enabled && <PathStep n={2} text="Оплата и чек" />}
        <PathStep n={cfg.payment.enabled ? 3 : 2} text={cfg.consents.length ? "Проверка ответов и согласия" : "Проверка ответов"} last />
        <Txt v="tiny" color="faint" style={{ marginTop: 4 }}>Ответы сохраняются на телефоне — можно выйти и вернуться позже.</Txt>
      </Animated.View>
    </View>
  );
}

function Fact({ icon, text }: { icon: AIconName; text: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.fact, { backgroundColor: t.surface, borderColor: t.line }]}>
      <AIcon name={icon} size={15} color={t.accent} />
      <Txt v="small" noTranslate>{text}</Txt>
    </View>
  );
}

function PathStep({ n, text, last }: { n: number; text: string; last?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={{ alignItems: "center" }}>
        <View style={[styles.dot, { backgroundColor: t.infoBg, borderColor: t.accent }]}><Txt v="tiny" color="accent">{n}</Txt></View>
        {!last && <View style={[styles.line, { backgroundColor: t.line2 }]} />}
      </View>
      <Txt v="small" style={{ paddingTop: 3, flex: 1 }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  event: { borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  cover: { aspectRatio: 16 / 7 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, minHeight: 36 },
  reset: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 36, marginTop: 2 },
  path: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 0 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  line: { width: 2, height: 14, marginVertical: 3, borderRadius: 1 },
});
