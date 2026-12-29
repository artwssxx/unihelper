import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import type { FormPage } from "@/lib/applicationSteps";
import { answerText, type Answers, type ApplicationCfg } from "@/lib/eventForms";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import type { ShownFile } from "./FileField";
import { AIcon } from "./icons";
import { Banner, DocButton, ErrorLine, OrgText } from "./kit";

// Последняя страница: все ответы по страницам с «Изменить», чек, согласия организатора и отправка.

export function ReviewStep({ cfg, pages, answers, fileOf, receipt, consents, setConsent, errors, onEdit, organizer, fail }: {
  cfg: ApplicationCfg; pages: FormPage[]; answers: Answers; fileOf: (field: string) => ShownFile | null; receipt: ShownFile | null;
  consents: Record<string, boolean>; setConsent: (id: string, v: boolean) => void; errors: Record<string, string>;
  onEdit: (order: number) => void; organizer: string; fail: string | null;
}) {
  const { t } = useTheme();
  const byId = new Map(cfg.fields.map((f) => [f.id, f]));
  const fieldPages = pages.filter((p): p is Extract<FormPage, { kind: "fields" }> => p.kind === "fields");
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 6 }}>
        <Txt v="eyebrow">Последний шаг</Txt>
        <Txt v="h2">Проверь ответы</Txt>
        <Txt color="muted" noTranslate>{trf("Заявка уйдёт организатору «#». Ответ придёт в уведомления приложения и в Telegram-бот, если он подключён.", organizer)}</Txt>
      </View>

      {fieldPages.map((p, i) => {
        const fields = p.fieldIds.map((id) => byId.get(id)).filter((f) => f && f.type !== "info");
        if (!fields.length) return null;
        const head = byId.get(p.fieldIds[0]);
        const title = head?.type === "info" ? head.label : trf("Страница #", i + 1);
        const bad = p.fieldIds.some((id) => errors[id]);
        return (
          <Animated.View key={p.order} entering={FadeInDown.delay(40 + i * 50).duration(340)} style={[styles.card, { backgroundColor: t.surface, borderColor: bad ? t.bad : t.line }]}>
            <View style={styles.cardHead}>
              <OrgText v="small" color="faint" style={{ flex: 1 }} numberOfLines={1} selectable={false}>{title}</OrgText>
              <Press onPress={() => onEdit(p.order)} haptic="select" style={[styles.edit, { backgroundColor: t.infoBg }]} accessibilityRole="button" accessibilityLabel={trf("Изменить: #", title)}>
                <AIcon name="pen" size={14} color={t.accent} />
                <Txt v="tiny" color="accent">Изменить</Txt>
              </Press>
            </View>
            {fields.map((f) => {
              if (!f) return null;
              const file = f.type === "file" ? fileOf(f.id) : null;
              const text = f.type === "file" ? file?.name ?? "—" : answerText(f, answers[f.id]);
              const empty = text === "—";
              return (
                <View key={f.id} style={styles.line}>
                  <OrgText v="tiny" color="muted">{f.label}</OrgText>
                  <OrgText v="body" style={{ color: errors[f.id] ? t.bad : empty ? t.faint : t.ink }}>{errors[f.id] ? `${empty ? "" : `${text} · `}${tr(errors[f.id])}` : text}</OrgText>
                </View>
              );
            })}
          </Animated.View>
        );
      })}

      {cfg.payment.enabled && (
        <View style={[styles.card, { backgroundColor: t.surface, borderColor: errors.receipt ? t.bad : t.line }]}>
          <View style={styles.cardHead}>
            <Txt v="small" color="faint" style={{ flex: 1 }}>Оплата</Txt>
            <Press onPress={() => onEdit(1_000_000)} haptic="select" style={[styles.edit, { backgroundColor: t.infoBg }]} accessibilityRole="button">
              <AIcon name="pen" size={14} color={t.accent} />
              <Txt v="tiny" color="accent">Изменить</Txt>
            </Press>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <AIcon name={receipt ? "checkCircle" : "alert"} size={18} color={receipt ? t.good : errors.receipt ? t.bad : t.faint} />
            <Txt v="body" noTranslate style={{ color: receipt ? t.ink : errors.receipt ? t.bad : t.faint, flex: 1 }}>{receipt ? trf("Чек приложен: #", receipt.name) : tr(errors.receipt || "Чек не приложен")}</Txt>
          </View>
        </View>
      )}

      {cfg.consents.length > 0 && (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow">Согласия</Txt>
          {cfg.consents.map((c) => {
            const on = Boolean(consents[c.id]);
            const err = errors[`consent:${c.id}`];
            return (
              <View key={c.id} style={{ gap: 8 }}>
                <Press
                  onPress={() => setConsent(c.id, !on)}
                  haptic="select"
                  scale={0.98}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={c.text}
                  style={[styles.consent, { backgroundColor: on ? t.infoBg : t.surface, borderColor: err ? t.bad : on ? t.accent : t.line }]}
                >
                  <View style={[styles.box, { borderColor: on ? "transparent" : t.line2 }]}>
                    {on && (
                      <Animated.View entering={ZoomIn.springify().damping(13)} style={StyleSheet.absoluteFill}>
                        <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, styles.boxFill]}>
                          <AIcon name="check" size={16} color={t.onCta} width={3} />
                        </LinearGradient>
                      </Animated.View>
                    )}
                  </View>
                  <OrgText v="small" selectable={false} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
                    {c.text}
                    {c.required ? <Txt v="small" style={{ color: t.bad }}>{" *"}</Txt> : null}
                  </OrgText>
                </Press>
                {c.attachment?.url ? <View style={{ marginLeft: 4 }}><DocButton a={c.attachment} /></View> : null}
                <ErrorLine text={err} />
              </View>
            );
          })}
        </View>
      )}

      {fail ? <Banner tone="bad" icon="alert"><Txt v="small" style={{ color: t.bad }}>{fail}</Txt></Banner> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 12 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  edit: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 12, minHeight: 34 },
  line: { gap: 2 },
  consent: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 16, borderWidth: 1.5, padding: 14 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, marginTop: 1 },
  boxFill: { borderRadius: 8, alignItems: "center", justifyContent: "center", margin: -2 },
});
