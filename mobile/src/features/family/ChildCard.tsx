import { toast } from "~/features/community/format";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Linking, Share, StyleSheet, View } from "react-native";
import type { ChildSummary } from "@/lib/family";
import { roadmapPct, telegramShareUrl, INVITE_TEXT } from "@/lib/familyForm";
import { tr, trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";
import { Glyph, type PGlyph } from "~/features/profile/glyphs";
import { IconBox, Small } from "~/features/profile/kit";

// Карточка ребёнка в кабинете родителя — как ChildCard сайта. Только итоги: сила профиля, план, оценки, активность,
// моки, вузы (метки поступления и финансирования раздельно). Без переписки, эссе и контактов — их сервер и не отдаёт.

const short = (iso: string) => fmtDate(iso, { day: "numeric", month: "short", timeZone: "Asia/Tashkent" });
const month = (iso: string) => fmtDate(iso, { month: "long", timeZone: "Asia/Tashkent" });

export function ChildCard({ c, onRemove }: { c: ChildSummary; onRemove: () => void }) {
  const { t } = useTheme();
  const meta = [c.grade, c.city, c.majors].filter(Boolean).join(" · ");
  const pct = roadmapPct(c.roadmap);
  const active = c.status === "active";
  return (
    <Card style={{ gap: 16 }}>
      <View style={styles.head}>
        <LinearGradient colors={["#ffb38a", "#ee7f4f"]} style={styles.ava}>
          <Txt v="h3" style={{ color: "#14214d" }} noTranslate>{(c.name.trim()[0] ?? "?").toUpperCase()}</Txt>
        </LinearGradient>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h2" numberOfLines={2} noTranslate>{c.name}</Txt>
          <Txt v="small" color="muted">{meta || tr("Анкета ещё не заполнена")}</Txt>
        </View>
      </View>
      <View style={styles.pills}>
        <View style={[styles.pill, { backgroundColor: active ? t.goodBg : t.warnBg }]}>
          <Txt v="tiny" style={{ color: active ? t.good : t.warn }}>{active ? "подключён" : "ждём ребёнка"}</Txt>
        </View>
        {c.lastActive ? (
          <View style={[styles.pill, { backgroundColor: t.fill }]}>
            <Txt v="tiny" color="muted" noTranslate>{trf("был(а) #", short(c.lastActive))}</Txt>
          </View>
        ) : null}
        <View style={{ flex: 1 }} />
        <Small title="Убрать" tone="danger" onPress={onRemove} a11y={trf("Убрать из кабинета: #", c.name)} />
      </View>

      {c.status === "pending" ? (
        <View style={{ gap: 10 }}>
          <Txt v="small" color="muted">Ребёнок ещё не открыл приглашение. Пока показываем оценку по анкете, которую вы заполнили. Отправьте ему ссылку:</Txt>
          {c.inviteUrl ? <InviteBox url={c.inviteUrl} /> : null}
        </View>
      ) : null}

      <View style={styles.grid}>
        <Tile icon="chart" title="Сила профиля" value={c.strength ? String(c.strength.score) : "—"} sub={c.strength ? trf("из 100 · # · не шанс поступления", tr(c.strength.level)) : tr("после анкеты")}>
          {c.strengthHistory.length > 1 ? (
            <View style={styles.bars} accessibilityLabel={tr("Динамика силы профиля")}>
              {c.strengthHistory.map((h, i) => <View key={i} style={{ flex: 1, height: `${Math.max(8, Math.min(100, h.score))}%`, borderRadius: 2, backgroundColor: t.accent, opacity: 0.75 }} />)}
            </View>
          ) : null}
        </Tile>
        <Tile icon="map" title="Дорожная карта" value={c.roadmap ? `${c.roadmap.done} ${tr("из")} ${c.roadmap.total}` : "—"} sub={c.roadmap ? (c.roadmap.overdue ? trf("просрочено: #", c.roadmap.overdue) : tr("без просрочек")) : ""} tone={c.roadmap?.overdue ? "warn" : undefined}>
          {c.roadmap ? (
            <View style={[styles.track, { backgroundColor: t.fill }]}>
              <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${pct}%`, height: "100%", borderRadius: 4 }} />
            </View>
          ) : null}
        </Tile>
        <Tile
          icon="book"
          title="Оценки в школе"
          value={c.grades ? c.grades.average.replace(".", ",") : "—"}
          sub={c.grades
            ? `${c.grades.core100 != null ? trf("профильные # из 100", c.grades.core100) : tr("профильных нет")}${c.grades.weak.length ? ` · ${tr("подтянуть")}: ${c.grades.weak.join(", ")}` : ""}`
            : tr("ребёнок ещё не загрузил оценки")}
          raw
        />
        <Tile icon="star" title="Активность" value={c.coins ? trf("уровень #", c.coins.level) : "—"} sub={c.coins ? `${tr(c.coins.title)} · ${trf("серия #", c.coins.streak)} · ${trf("уроков: #", c.lessons)}` : trf("уроков: #", c.lessons)} raw />
      </View>

      <Block title="Ближайшие шаги">
        {c.roadmap?.next.length ? c.roadmap.next.map((s, i) => (
          <View key={i} style={[styles.line, { borderColor: t.line }]}>
            <Txt v="small" style={{ flex: 1 }}>{s.title}</Txt>
            <Txt v="tiny" color="faint" noTranslate>{month(s.due)}</Txt>
          </View>
        )) : <Txt v="small" color="faint">Нет данных.</Txt>}
      </Block>

      <Block title="Моки">
        {c.mocks.length ? c.mocks.map((m, i) => (
          <View key={i} style={[styles.line, { borderColor: t.line }]}>
            <Txt v="small" style={{ flex: 1 }} noTranslate>{m.label}{m.hard ? ` · ${tr("хард")}` : ""}</Txt>
            <Txt v="small" style={{ fontFamily: FONT.heavy }} noTranslate>{m.result}</Txt>
            <Txt v="tiny" color="faint" noTranslate>{short(m.at)}</Txt>
          </View>
        )) : <Txt v="small" color="faint">Моков пока не было.</Txt>}
        <Txt v="tiny" color="faint">Балл мока — примерная оценка диапазоном, не официальный результат.</Txt>
      </Block>

      <Block title={c.programsMine ? "Вузы в списке" : "Подходящие вузы"}>
        {c.programs.length ? c.programs.map((p, i) => (
          <View key={i} style={[styles.uni, { borderColor: t.line }]}>
            <Txt v="title" style={{ fontSize: 15 }} noTranslate>{p.university}</Txt>
            <Txt v="tiny" color="faint" noTranslate>{p.name}</Txt>
            <View style={styles.pills}>
              <View style={[styles.pill, { backgroundColor: t.infoBg }]}><Txt v="tiny" color="accent" noTranslate>{`${tr("Поступление")}: ${tr(p.admission)}`}</Txt></View>
              <View style={[styles.pill, { backgroundColor: t.warnBg }]}><Txt v="tiny" style={{ color: t.warn }} noTranslate>{`${tr("Финансирование")}: ${tr(p.funding)}`}</Txt></View>
            </View>
          </View>
        )) : <Txt v="small" color="faint">Нет данных.</Txt>}
      </Block>
    </Card>
  );
}

function Tile({ icon, title, value, sub, tone, raw, children }: { icon: PGlyph; title: string; value: string; sub?: string; tone?: "warn"; raw?: boolean; children?: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={[styles.tile, { borderColor: t.line, backgroundColor: tone === "warn" ? t.warnBg : t.fill }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Glyph name={icon} size={14} color={t.faint} />
        <Txt v="tiny" color="faint" numberOfLines={1} style={{ flex: 1 }}>{title}</Txt>
      </View>
      <Txt v="h2" numberOfLines={1} adjustsFontSizeToFit noTranslate>{value}</Txt>
      {sub ? <Txt v="tiny" color="muted" numberOfLines={3} noTranslate={raw}>{sub}</Txt> : null}
      {children}
    </View>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt v="eyebrow">{title}</Txt>
      {children}
    </View>
  );
}

/** Ссылка-приглашение для ребёнка: скопировать, отправить в Telegram, поделиться. */
export function InviteBox({ url }: { url: string }) {
  const { t } = useTheme();
  const copy = async () => {
    await Clipboard.setStringAsync(url).catch(() => {});
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    toast("Ссылка скопирована");
  };
  return (
    <View style={[styles.invite, { backgroundColor: t.fill, borderColor: t.line2 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <IconBox name="link" size={34} />
        <Txt v="small" style={{ flex: 1 }} selectable numberOfLines={2} noTranslate>{url}</Txt>
      </View>
      <View style={styles.pills}>
        <Small title="Скопировать" glyph="copy" onPress={() => void copy()} />
        <Small title="В Telegram" glyph="send" tone="accent" onPress={() => Linking.openURL(telegramShareUrl(url)).catch(() => {})} />
        <Small title="Поделиться" glyph="share" onPress={() => Share.share({ message: `${tr(INVITE_TEXT)}\n${url}` }).catch(() => {})} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  ava: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  pills: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { flexBasis: "47%", flexGrow: 1, minWidth: 140, borderRadius: 18, borderWidth: 1, padding: 12, gap: 4 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 3, height: 36, marginTop: 4 },
  track: { height: 8, borderRadius: 4, overflow: "hidden", marginTop: 6 },
  line: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  uni: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 4 },
  invite: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 10 },
});
