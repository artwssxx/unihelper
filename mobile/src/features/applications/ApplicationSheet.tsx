import { StyleSheet, View } from "react-native";
import { STATUS_LABEL, answerText, visibleFieldIds, type ApplicationCfg, type HistoryItem } from "@/lib/eventForms";
import type { EventItem } from "@/lib/content/events";
import { Sheet } from "~/features/events/Sheet";
import type { MyApplication } from "~/features/events/regs";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "~/ui/Txt";
import { fmtSize } from "./api";
import { AIcon } from "./icons";
import { OrgText, STATUS_HINT, StatusPill, fmtWhen, statusTone } from "./kit";

// Моя заявка подробно: статус и что он значит, ответ организатора, история решений, мои ответы и файлы.

const BY: Record<HistoryItem["by"], string> = { student: "ты", owner: "организатор", admin: "команда UniHelper" };

export function ApplicationSheet({ e, app, open, onClose }: { e: EventItem | null; app: MyApplication; open: boolean; onClose: () => void }) {
  const { t } = useTheme();
  const cfg: ApplicationCfg | null = e?.application ?? null;
  const vis = cfg ? visibleFieldIds(cfg, app.answers) : new Set<string>();
  const chron = app.history;
  const history = chron.map((h, k) => ({ h, k })).reverse();
  const what = (h: HistoryItem, k: number) =>
    h.by !== "student" && k > 0 && chron[k - 1].status === h.status && h.reply !== undefined
      ? "Ответ организатора"
      : h.status === "submitted" && h.by !== "owner"
      ? h.by === "admin" && k === 0 ? "Заявку внесла команда UniHelper" : k > 0 && chron[k - 1].status !== "cancelled" ? "Заявка изменена" : "Заявка отправлена"
      : h.status === "cancelled" && h.by === "student" ? "Заявка отозвана" : STATUS_LABEL[h.status];
  return (
    <Sheet open={open} onClose={onClose} title="Моя заявка">
      <View style={{ gap: 8 }}>
        <OrgText v="title" selectable={false}>{e?.title ?? tr("Ивент")}</OrgText>
        <StatusPill status={app.status} big />
        <Txt v="small" color="muted">{STATUS_HINT[app.status]}</Txt>
      </View>

      {app.reply ? (
        <View style={[styles.reply, { backgroundColor: app.status === "needs_info" ? t.warnBg : t.fill, borderColor: t.line }]}>
          <Txt v="tiny" style={{ color: app.status === "needs_info" ? t.warn : t.faint }}>{app.status === "needs_info" ? "Организатор просит уточнить" : "Ответ организатора"}</Txt>
          <OrgText v="body">{app.reply}</OrgText>
        </View>
      ) : null}

      {history.length > 0 && (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow">История</Txt>
          {history.map(({ h, k }, i) => {
            const tone = statusTone(t, h.status);
            return (
              <View key={`${h.at}-${k}`} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ alignItems: "center" }}>
                  <View style={[styles.dot, { backgroundColor: tone.bg }]}><AIcon name={tone.icon} size={13} color={tone.fg} width={2.4} /></View>
                  {i < history.length - 1 && <View style={[styles.stem, { backgroundColor: t.line2 }]} />}
                </View>
                <View style={{ flex: 1, gap: 2, paddingBottom: 6 }}>
                  <Txt v="small">{what(h, k)}</Txt>
                  <Txt v="tiny" color="faint" noTranslate>{`${fmtWhen(h.at)} · ${tr(BY[h.by])}`}</Txt>
                  {h.reply ? <OrgText v="small" color="muted">{h.reply}</OrgText> : null}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {cfg ? (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow">Мои ответы</Txt>
          <View style={[styles.answers, { backgroundColor: t.fill, borderColor: t.line }]}>
            {cfg.fields.filter((f) => f.type !== "info" && vis.has(f.id)).map((f) => {
              const files = app.files.filter((x) => x.field === f.id);
              const text = f.type === "file" ? (files.length ? files.map((x) => `${x.name} · ${tr(fmtSize(x.size))}`).join(", ") : "—") : answerText(f, app.answers[f.id]);
              return (
                <View key={f.id} style={{ gap: 2 }}>
                  <OrgText v="tiny" color="faint">{f.label}</OrgText>
                  <OrgText v="body">{text}</OrgText>
                </View>
              );
            })}
            {cfg.payment.enabled && (
              <View style={{ gap: 2 }}>
                <Txt v="tiny" color="faint">Чек об оплате</Txt>
                <OrgText v="body">{app.files.find((x) => x.field === "receipt")?.name ?? "—"}</OrgText>
              </View>
            )}
          </View>
        </View>
      ) : null}
      <Txt v="tiny" color="faint" noTranslate>{trf("Заявка № # · подана #", app.id.slice(0, 8), fmtWhen(app.created_at))}</Txt>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  reply: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stem: { width: 2, flex: 1, minHeight: 10, marginTop: 4, borderRadius: 1 },
  answers: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
});
