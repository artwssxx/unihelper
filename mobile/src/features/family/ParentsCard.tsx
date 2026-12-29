import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useState } from "react";
import { Alert, Share, StyleSheet, ToastAndroid, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { tr, trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { FONT } from "~/theme/tokens";
import { Notice, Section, Small } from "~/features/profile/kit";
import { childCode, myParents, revokeParent, type ParentItem } from "./api";

// Профиль ребёнка: код для родителей и подключённые родители — как ParentsCard сайта.
// Родитель увидит только итоги (сила профиля, моки, план, вузы), без переписки и текстов эссе. Подключить — только по коду
// ребёнка (это и есть согласие), отключить — в любой момент.

export function ParentsCard({ reloadKey = 0 }: { reloadKey?: number }) {
  const { t } = useTheme();
  const [code, setCode] = useState<string | null>(null);
  const [parents, setParents] = useState<ParentItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => { myParents().then((x) => setParents(x ?? [])).catch(() => setParents([])); }, []);
  useEffect(() => { load(); }, [load, reloadKey]);

  async function showCode() {
    setBusy(true);
    setErr(null);
    const c = await childCode();
    setBusy(false);
    if (c) { setCode(c); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
    else setErr("Не получилось получить код — проверь интернет.");
  }
  const copy = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(code).catch(() => {});
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    ToastAndroid?.show?.(tr("Код скопирован"), ToastAndroid.SHORT);
  };
  const share = () => {
    if (!code) return;
    Share.share({ message: trf("Мой код UniHelper для родителя: #. Введи его в «Кабинете родителя».", code) }).catch(() => {});
  };
  const revoke = (p: ParentItem) =>
    Alert.alert(trf("Отключить «#»?", p.name), tr("Он(а) больше не увидит твой прогресс."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Отключить"), style: "destructive", onPress: async () => {
          const ok = await revokeParent(p.id);
          if (!ok) setErr("Не получилось отключить — проверь интернет.");
          load();
        },
      },
    ]);

  return (
    <Section icon="family" title="Родители" sub="Родитель увидит силу профиля, моки, план и вузы — но не переписку и не тексты эссе. Подключить можно только по твоему коду, отключить — в любой момент.">
      {code ? (
        <Animated.View entering={FadeIn.duration(220)} style={{ gap: 10 }}>
          <Animated.View entering={ZoomIn.springify().damping(14)} style={[styles.code, { backgroundColor: t.fill, borderColor: t.line2 }]}>
            <Txt style={[styles.codeText, { color: t.ink }]} selectable noTranslate accessibilityLabel={code.split("").join(" ")}>{code}</Txt>
          </Animated.View>
          <Txt v="small" color="muted">Родитель вводит код в «Кабинете родителя» — на сайте или в приложении.</Txt>
          <View style={styles.row}>
            <Small title="Скопировать" glyph="copy" onPress={() => void copy()} />
            <Small title="Отправить" glyph="share" onPress={share} />
          </View>
        </Animated.View>
      ) : (
        <Small title={busy ? "Получаем…" : "Показать код для родителя"} glyph="key" tone="accent" busy={busy} onPress={() => void showCode()} />
      )}

      {parents == null ? (
        <Skeleton h={44} r={14} />
      ) : parents.length ? (
        <View style={{ gap: 2 }}>
          <Txt v="eyebrow" style={{ marginBottom: 4 }}>Подключены</Txt>
          {parents.map((p, i) => (
            <View key={p.id} style={[styles.parent, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
              <View style={{ flex: 1 }}>
                <Txt v="title" noTranslate>{p.name}</Txt>
                {p.since ? <Txt v="tiny" color="faint" noTranslate>{trf("с #", fmtDate(p.since, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" }))}</Txt> : null}
              </View>
              <Small title="Отключить" tone="danger" onPress={() => revoke(p)} a11y={trf("Отключить: #", p.name)} />
            </View>
          ))}
        </View>
      ) : null}
      {err ? <Notice tone="bad" text={err} /> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  code: { alignSelf: "flex-start", borderRadius: 16, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 10 },
  codeText: { fontFamily: FONT.heavy, fontSize: 28, letterSpacing: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  parent: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 6 },
});
