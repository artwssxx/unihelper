import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, SlideInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { REPORT_REASONS, reportText } from "@/lib/communityView";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { C, errText, type ReportTarget } from "./api";
import { Glyph, type GlyphName } from "./glyphs";
import { Btn, Choice, Field } from "./kit";
import { tr } from "~/i18n";

// Листы снизу: меню действий и жалоба (у каждого сообщения, карточки, проекта и организации — как на сайте).

export function BottomSheet({ open, onClose, children, title, sub, titleUser }: { open: boolean; onClose: () => void; children: ReactNode; title?: string; sub?: string; titleUser?: boolean }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  if (!open) return null;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(4,8,28,0.6)" }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Закрыть" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap} pointerEvents="box-none">
        <Animated.View entering={SlideInDown.springify().damping(19).stiffness(170)} style={[styles.sheet, { backgroundColor: t.bg, borderColor: t.line2, paddingBottom: ins.bottom + 16 }]} accessibilityViewIsModal>
          <View style={[styles.grip, { backgroundColor: t.line2 }]} />
          {title ? <Txt v="h3" noTranslate={titleUser} numberOfLines={2}>{title}</Txt> : null}
          {sub ? <Txt v="small" color="muted">{sub}</Txt> : null}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export type SheetAction = { label: string; glyph: GlyphName; onPress: () => void; danger?: boolean; hint?: string };

/** Меню действий (вместо выпадающих кнопок сайта): «Пожаловаться», «Заблокировать», «Скопировать»… */
export function ActionSheet({ open, onClose, title, sub, actions, subUser, titleUser }: { open: boolean; onClose: () => void; title?: string; sub?: string; subUser?: boolean; titleUser?: boolean; actions: SheetAction[] }) {
  const { t } = useTheme();
  return (
    <BottomSheet open={open} onClose={onClose} title={title} titleUser={titleUser}>
      {sub ? <Txt v="small" color="muted" numberOfLines={3} noTranslate={subUser}>{sub}</Txt> : null}
      <View style={{ gap: 8, marginTop: 6 }}>
        {actions.map((a) => (
          <Press key={a.label} onPress={() => { onClose(); setTimeout(a.onPress, 180); }} haptic="select" scale={0.98} accessibilityRole="button"
            style={[styles.action, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line }]}>
            <View style={[styles.actionIcon, { backgroundColor: a.danger ? t.badBg : t.infoBg }]}><Glyph name={a.glyph} size={18} color={a.danger ? t.bad : t.accent} width={2.1} /></View>
            <View style={{ flex: 1 }}>
              <Txt v="title" style={a.danger ? { color: t.bad } : undefined}>{a.label}</Txt>
              {a.hint ? <Txt v="tiny" color="faint">{a.hint}</Txt> : null}
            </View>
          </Press>
        ))}
      </View>
    </BottomSheet>
  );
}

const WHAT: Record<ReportTarget, string> = { message: "Жалоба на сообщение", profile: "Жалоба на участника", post: "Жалоба на публикацию", org: "Жалоба на организацию" };

export type ReportTargetState = { type: ReportTarget; id: string | number; blockable?: { userId: string; name: string } } | null;

/** Жалоба: готовая причина и/или свои слова → модератору. После отправки — предложить заблокировать. */
export function ReportSheet({ target, onClose, onBlock }: { target: ReportTargetState; onClose: () => void; onBlock?: (userId: string, name: string) => void }) {
  return target ? <ReportBody key={`${target.type}:${target.id}`} target={target} onClose={onClose} onBlock={onBlock} /> : null;
}

function ReportBody({ target, onClose, onBlock }: { target: NonNullable<ReportTargetState>; onClose: () => void; onBlock?: (userId: string, name: string) => void }) {
  const { t } = useTheme();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = useState<string | null>(null);
  const text = reportText(reason, details);

  async function send() {
    if (!text) return;
    setState("sending");
    setErr(null);
    const r = await C.report(target.type, target.id, text);
    if (r.ok) {
      setState("sent");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      setState("idle");
      setErr(errText(r, "Не получилось отправить. Попробуй ещё раз."));
    }
  }

  return (
    <BottomSheet open onClose={onClose} title={state === "sent" ? undefined : WHAT[target.type]}>
      {state === "sent" ? (
        <View style={{ alignItems: "center", gap: 10, paddingVertical: 8 }}>
          <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.done, { backgroundColor: t.goodBg }]}>
            <Glyph name="shield" size={30} color={t.good} width={2} />
          </Animated.View>
          <Txt v="h3" style={{ textAlign: "center" }}>Спасибо, жалоба отправлена</Txt>
          <Txt v="small" color="muted" style={{ textAlign: "center" }}>Модератор посмотрит жалобу. Если тебе неприятно общение — заблокируй участника: вы перестанете видеть друг друга.</Txt>
          <View style={{ alignSelf: "stretch", gap: 8, marginTop: 6 }}>
            {target.blockable && onBlock ? (
              <Btn title="Заблокировать" kind="danger" glyph="ban" onPress={() => { onClose(); setTimeout(() => onBlock(target.blockable!.userId, target.blockable!.name), 200); }} />
            ) : null}
            <Btn title="Готово" kind="ghost" onPress={onClose} />
          </View>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingTop: 4, paddingBottom: 4 }}>
          <Txt v="small" color="muted">Модератор проверит и при необходимости скроет текст или заблокирует нарушителя.</Txt>
          <Choice items={REPORT_REASONS.map((r) => ({ key: r as string, label: r }))} value={reason ?? ""} onChange={(k) => setReason(k === reason ? null : k)} />
          <Field label={reason && reason !== "Другое" ? "Подробности (по желанию)" : "Что не так"} value={details} onChangeText={setDetails} max={400} multiline minHeight={90}
            placeholder={tr("Что не так: спам, оскорбления, просит личные данные…")} />
          {err ? <Txt v="small" style={{ color: t.bad }}>{err}</Txt> : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Btn title="Отмена" kind="ghost" onPress={onClose} style={{ flex: 1 }} />
            <Btn title={state === "sending" ? "Отправляем…" : "Отправить"} glyph="flag" loading={state === "sending"} disabled={!text} onPress={send} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetWrap: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "90%", borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 18, paddingTop: 10, gap: 8 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 10 },
  action: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth: 1 },
  actionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  done: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },
});
