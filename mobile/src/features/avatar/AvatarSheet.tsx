import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { AVATAR_PHOTO, AVATAR_PRESETS, AVATAR_UPLOAD } from "@/lib/avatars";
import { tr } from "~/i18n";
import { track } from "~/lib/analytics";
import { useTheme } from "~/theme/ThemeProvider";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Sheet } from "~/features/events/Sheet";
import { deleteMyUpload, loadMyAvatar, pickAndUpload, saveMyAvatar, useMyAvatar } from "./store";

// Выбор аватара (как AvatarPicker сайта): буквы имени, фото из Telegram/Google (если есть), своё фото, 12 рисунков.
// Своё фото сервер обрезает, убирает метаданные и пропускает только после проверки ИИ (участники — несовершеннолетние).
// Сохраняется сразу по нажатию.

const COLS = 4;
const GAP = 12;

export function AvatarSheet({ open, onClose, name }: { open: boolean; onClose: () => void; name: string }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const me = useMyAvatar();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Открыли заново — без прошлого сообщения, аватар — свежий с сервера.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMsg(null);
  }
  useEffect(() => { if (open) void loadMyAvatar(); }, [open]);
  const tile = Math.floor((Math.min(width, 520) - 40 - GAP * (COLS - 1)) / COLS);
  const choice = me.choice;
  const disabled = busy || uploading || !me.loaded || !me.ready;

  async function pick(next: string | null) {
    if (disabled || next === choice) return;
    setBusy(true);
    setMsg(null);
    const r = await saveMyAvatar(next);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Сохранено — так тебя видят в комьюнити и у друзей." } : { ok: false, text: r.message ?? "Не получилось сохранить." });
    if (r.ok) track("avatar_set", { kind: next === AVATAR_PHOTO ? "photo" : next === AVATAR_UPLOAD ? "upload" : next ? "preset" : "letters" });
  }
  async function upload() {
    if (uploading || busy) return;
    setMsg(null);
    const r = await pickAndUpload(() => setUploading(true));
    setUploading(false);
    if (!r) return;
    Haptics.notificationAsync(r.ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    setMsg(r.ok ? { ok: true, text: "Фото прошло проверку и стало аватаром." } : { ok: false, text: r.message ?? "Не получилось загрузить фото." });
    if (r.ok) track("avatar_set", { kind: "upload" });
  }
  const removeUpload = () =>
    Alert.alert(tr("Удалить своё фото?"), tr("Если оно сейчас аватар — останутся буквы имени."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Удалить"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          const r = await deleteMyUpload();
          setBusy(false);
          setMsg(r.ok ? { ok: true, text: "Своё фото удалено." } : { ok: false, text: r.message ?? "Не получилось удалить фото." });
        },
      },
    ]);

  const items: { key: string; value: string | null; label: string; avatar: string | null }[] = [
    { key: "letters", value: null, label: "Буквы имени", avatar: null },
    ...(me.photo ? [{ key: "photo", value: AVATAR_PHOTO, label: me.photoSource === "google" ? "Фото из Google" : "Фото из Telegram", avatar: me.photo }] : []),
    ...(me.upload ? [{ key: "upload", value: AVATAR_UPLOAD, label: "Своё фото", avatar: me.upload }] : []),
    ...AVATAR_PRESETS.map((p) => ({ key: p.id, value: p.id, label: p.label, avatar: p.id })),
  ];

  return (
    <Sheet open={open} onClose={onClose} title="Аватар">
      <View style={styles.preview}>
        <Avatar avatar={me.avatar} name={name} size={76} />
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title" noTranslate numberOfLines={1}>{name}</Txt>
          <Txt v="small" color="muted">Так тебя видят в комьюнити, у друзей и в чатах.</Txt>
        </View>
      </View>

      {me.loaded && !me.ready && (
        <View style={[styles.note, { backgroundColor: t.warnBg }]}><Txt v="small" style={{ color: t.warn }}>Выбор аватара заработает совсем скоро.</Txt></View>
      )}

      <View style={[styles.grid, { gap: GAP }]} accessibilityRole="radiogroup">
        {items.map((it) => {
          const on = choice === it.value;
          return (
            <Press key={it.key} onPress={() => void pick(it.value)} disabled={disabled && !on} haptic="select" scale={0.92} accessibilityRole="radio" accessibilityLabel={it.label} accessibilityState={{ checked: on }}
              style={[styles.tile, { width: tile, height: tile, borderRadius: tile / 2, borderColor: on ? t.accent : "transparent", opacity: !me.loaded ? 0.5 : 1 }]}>
              <Avatar avatar={it.avatar} name={name} size={tile - 8} />
              {on && (
                <View style={[styles.mark, { backgroundColor: t.accent, borderColor: t.surface }]}>
                  <Icon name="check" size={12} color="#fff" width={3} />
                </View>
              )}
            </Press>
          );
        })}
      </View>

      {me.uploadReady && (
        <View style={{ gap: 8 }}>
          <Press onPress={() => void upload()} disabled={uploading || busy || !me.ready} haptic="medium" scale={0.97} accessibilityRole="button"
            style={[styles.upload, { backgroundColor: t.infoBg, opacity: busy || !me.ready ? 0.5 : 1 }]}>
            {uploading ? <ActivityIndicator color={t.accent} /> : <Icon name="plus" size={18} color={t.accent} />}
            <Txt v="title" color="accent">{uploading ? "Проверяем фото…" : me.upload ? "Загрузить другое фото" : "Загрузить своё фото"}</Txt>
          </Press>
          {me.upload && (
            <Press onPress={removeUpload} disabled={uploading || busy} haptic="select" accessibilityRole="button" style={styles.remove}>
              <Txt v="small" style={{ color: t.bad }}>Удалить своё фото</Txt>
            </Press>
          )}
        </View>
      )}

      {msg && (
        <Animated.View entering={FadeIn.duration(220)} style={[styles.note, { backgroundColor: msg.ok ? t.goodBg : t.badBg }]}>
          <Txt v="small" style={{ color: msg.ok ? t.good : t.bad }} accessibilityLiveRegion="polite">{msg.text}</Txt>
        </Animated.View>
      )}

      <Txt v="tiny" color="faint">Своё фото увидят участники комьюнити и друзья. Перед публикацией его проверяет ИИ: без откровенного, насилия, контактов и документов. Метаданные и геолокация из файла удаляются. Фото из Telegram показывается, только если ты сам(а) его выберешь.</Txt>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  preview: { flexDirection: "row", alignItems: "center", gap: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  tile: { borderWidth: 3, alignItems: "center", justifyContent: "center" },
  mark: { position: "absolute", right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  upload: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, minHeight: 52, borderRadius: 16 },
  remove: { alignSelf: "center", minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
  note: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
});
