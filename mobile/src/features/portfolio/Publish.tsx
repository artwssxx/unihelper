import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import type { CoinState } from "@/lib/coins";
import type { PortfolioState } from "@/lib/clientStore";
import type { PortfolioSnapshot } from "@/lib/portfolio";
import { cleanSlug, slugProblem } from "@/lib/portfolioKit";
import { tr } from "~/i18n";
import { refreshCoins } from "~/lib/coins";
import { SITE } from "~/lib/config";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";
import { claimPublic } from "./api";
import { Glyph, type GlyphName } from "./glyphs";
import { Block, Box, FieldHead, MiniBtn, Note, Pill, SwitchRow } from "./kit";
import { publish, unpublish, updatePortfolio, type Result } from "./store";

type Published = { url: string; visibility: "link" | "public"; at: string | null } | null;

const HOST = SITE.replace(/^https?:\/\//, "");
const MODES = [{ key: "link" as const, label: "По ссылке" }, { key: "public" as const, label: "Для всех" }];

/** Статус над карточкой публикации. */
export function StatusPill({ published }: { published: Published }) {
  const { t } = useTheme();
  if (!published) return <Pill text="черновик" fg={t.muted} bg={t.fill} glyph="pen" />;
  return published.visibility === "public"
    ? <Pill text="для всех" fg={t.good} bg={t.goodBg} glyph="globe" />
    : <Pill text="по ссылке" fg={t.good} bg={t.goodBg} glyph="link" />;
}

function Action({ glyph, title, onPress }: { glyph: GlyphName; title: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.94} accessibilityRole="button" style={[styles.action, { backgroundColor: t.dark ? "rgba(255,255,255,0.06)" : "#ffffff", borderColor: t.line }]}>
      <Glyph name={glyph} size={19} color={t.good} width={2.2} />
      <Txt v="tiny" style={{ color: t.ink }}>{title}</Txt>
    </Press>
  );
}

/** Публикация: адрес, кому видно, согласие родителя (до 18 лет), ссылка — скопировать, поделиться, открыть. */
export function PublishBlock({ pf, snap, minor, published, changed, coins, delay }: { pf: PortfolioState; snap: PortfolioSnapshot; minor: boolean; published: Published; changed: boolean | null; coins: CoinState | null; delay?: number }) {
  const { t } = useTheme();
  const [mode, setMode] = useState<"link" | "public">(published?.visibility ?? (pf.visibility === "public" ? "public" : "link"));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"pub" | "unpub" | "claim" | null>(null);
  const [msg, setMsg] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);
  // Узнали с сервера, как опубликовано, — переключатель показывает это.
  const pubVis = published?.visibility;
  const [seenVis, setSeenVis] = useState(pubVis);
  if (pubVis !== seenVis) {
    setSeenVis(pubVis);
    if (pubVis) setMode(pubVis);
  }

  const problem = slugProblem(pf.slug);
  const needConsent = minor && !consent;
  const task = coins?.tasks.find((x) => x.id === "portfolio_public");
  const sameMode = published?.visibility === mode;

  async function doPublish() {
    setBusy("pub");
    setMsg(null);
    const r = await publish({ pf, snap, visibility: mode, consent, minor });
    setBusy(null);
    setMsg(r);
    Haptics.notificationAsync(r.ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
  }

  function askUnpublish() {
    Alert.alert(tr("Снять страницу с публикации?"), tr("Ссылка перестанет открываться. Черновик останется — опубликовать снова можно в любой момент."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Снять"),
        style: "destructive",
        onPress: async () => {
          setBusy("unpub");
          const r = await unpublish();
          setBusy(null);
          setMsg(r);
        },
      },
    ]);
  }

  async function copy(url: string) {
    await Clipboard.setStringAsync(url).catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1800);
  }

  async function claim() {
    setBusy("claim");
    const r = await claimPublic();
    await refreshCoins();
    setBusy(null);
    setMsg(r.ok ? { ok: true, text: `+${r.awarded ?? 0} UniCoins за публичную страницу.` } : { ok: false, text: r.message ?? "Не получилось." });
  }

  const title = published ? (sameMode ? "Обновить страницу" : mode === "public" ? "Открыть для всех" : "Оставить только по ссылке") : mode === "public" ? "Опубликовать для всех" : "Опубликовать по ссылке";

  return (
    <Block glyph="globe" title="Публикация" right={<StatusPill published={published} />} delay={delay}>
      {published && (
        <Animated.View entering={FadeInDown.duration(320)} style={[styles.live, { backgroundColor: t.goodBg, borderColor: t.dark ? "rgba(111,211,148,0.22)" : "rgba(31,122,61,0.18)" }]}>
          <View style={styles.liveHead}>
            <View style={[styles.liveDot, { backgroundColor: t.good }]} />
            <Txt v="small" style={{ color: t.good }}>{published.visibility === "public" ? "Страница открыта для всех" : "Страница открывается только по ссылке"}</Txt>
          </View>
          <Txt v="title" noTranslate selectable style={{ color: t.ink }}>{published.url.replace(/^https?:\/\//, "")}</Txt>
          <View style={styles.actions}>
            <Action glyph={copied ? "check" : "copy"} title={copied ? "Скопировано" : "Скопировать"} onPress={() => copy(published.url)} />
            <Action glyph="share" title="Поделиться" onPress={() => Share.share({ message: `${tr("Моё портфолио")}\n${published.url}` }).catch(() => {})} />
            <Action glyph="external" title="Открыть" onPress={() => WebBrowser.openBrowserAsync(published.url).catch(() => {})} />
          </View>
        </Animated.View>
      )}
      {published && changed === true && <Note kind="warn" glyph="refresh">Есть правки после публикации — обнови страницу, чтобы их увидели.</Note>}
      {published && changed === false && <Note kind="good">На странице — последняя версия.</Note>}
      {published && changed === null && <Note kind="plain">После правок опубликуй ещё раз — страница обновится.</Note>}

      <View style={{ gap: 8 }}>
        <FieldHead label="Адрес страницы" />
        <Box
          prefix="/p/"
          value={pf.slug}
          onChangeText={(v) => updatePortfolio({ slug: cleanSlug(v) })}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={31}
          accessibilityLabel={tr("Адрес страницы")}
        />
        {problem ? (
          <Txt v="tiny" style={{ color: t.bad }}>{problem}</Txt>
        ) : (
          <Txt v="tiny" color="faint" noTranslate>{`${HOST}/p/${pf.slug}`}</Txt>
        )}
      </View>

      <View style={{ gap: 8 }}>
        <FieldHead label="Кто видит страницу" />
        <Segmented items={MODES} value={mode} onChange={setMode} />
        <Txt v="tiny" color="faint">
          {mode === "link" ? "Только те, кому ты дашь ссылку. Поисковики её не находят." : "Страницу можно найти в поиске. Открытая страница со значком UniHelper — задание UniCoins."}
        </Txt>
      </View>

      {minor && (
        <View style={[styles.consent, { borderColor: needConsent ? t.warn : t.line2, backgroundColor: needConsent ? t.warnBg : "transparent" }]}>
          <SwitchRow glyph="shield" title="Родитель согласен на публикацию" sub="Обязательно до 18 лет" on={consent} onChange={setConsent} />
        </View>
      )}

      <Button title={title} onPress={doPublish} loading={busy === "pub"} disabled={Boolean(problem) || needConsent || busy !== null} icon={<Glyph name={published ? "refresh" : "globe"} size={18} color={t.onCta} width={2.2} />} />
      {needConsent && <Txt v="tiny" style={{ color: t.warn }}>Нужна отметка согласия родителя — до 18 лет без неё страницу не публикуем.</Txt>}

      {msg && (
        <Animated.View entering={FadeIn.duration(200)}>
          <Txt v="small" style={{ color: msg.ok ? t.good : t.bad }}>{msg.text}</Txt>
        </Animated.View>
      )}

      {task?.status === "ready" && (
        <Note kind="good" glyph="coin" action={<MiniBtn title={`Забрать +${task.reward}`} glyph="coin" filled loading={busy === "claim"} onPress={claim} />}>
          Публичная страница со значком UniHelper — задание выполнено.
        </Note>
      )}

      {published && <MiniBtn title="Снять с публикации" glyph="eyeOff" tone={t.bad} loading={busy === "unpub"} disabled={busy !== null} onPress={askUnpublish} />}
    </Block>
  );
}

const styles = StyleSheet.create({
  live: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  liveHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  actions: { flexDirection: "row", gap: 8 },
  action: { flex: 1, minHeight: 58, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 4 },
  consent: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
});
