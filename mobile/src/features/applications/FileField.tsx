import { Image } from "expo-image";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { fmtSize, type PickSource } from "./api";
import { AIcon } from "./icons";
import { OrgText } from "./kit";

// Файл заявки (поле «Файл» или чек об оплате): фото из галереи или документ из файлов телефона.
// Загружается сразу при выборе — как на сайте; прежний файл заявки остаётся, пока его не заменили или не убрали.

export type ShownFile = { name: string; size?: number; uri?: string; kept?: boolean };

export function FileField({ label, file, uploading, onPick, onRemove, invalid }: {
  label?: string;
  file: ShownFile | null;
  uploading: boolean;
  onPick: (source: PickSource) => void;
  onRemove?: () => void;
  invalid?: boolean;
}) {
  const { t } = useTheme();
  const pdf = file ? /\.pdf$/i.test(file.name) : false;
  return (
    <View style={{ gap: 10 }}>
      {label ? <OrgText v="title" style={{ fontSize: 16.5 }}>{label}</OrgText> : null}
      {uploading ? (
        <View style={[styles.state, { borderColor: t.line2, backgroundColor: t.fill }]} accessibilityLiveRegion="polite">
          <ActivityIndicator color={t.accent} />
          <Txt v="title" color="muted">Загружаем файл…</Txt>
        </View>
      ) : file ? (
        <Animated.View entering={FadeIn.duration(220)} style={[styles.file, { borderColor: t.good, backgroundColor: t.surface }]}>
          {file.uri && !pdf ? (
            <Image source={{ uri: file.uri }} style={[styles.thumb, { borderColor: t.line2 }]} contentFit="cover" />
          ) : (
            <View style={[styles.thumb, styles.thumbIcon, { backgroundColor: t.infoBg, borderColor: t.line }]}>
              <AIcon name={pdf ? "pdf" : file.kept ? "docCheck" : "image"} size={24} color={t.accent} />
            </View>
          )}
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Animated.View entering={ZoomIn.springify().damping(14)}><AIcon name="checkCircle" size={16} color={t.good} /></Animated.View>
              <Txt v="tiny" style={{ color: t.good }}>{file.kept ? "Прикреплён к прошлой версии" : "Загружен"}</Txt>
            </View>
            <OrgText v="small" numberOfLines={2} selectable={false}>{file.name}</OrgText>
            {file.size ? <Txt v="tiny" color="faint">{fmtSize(file.size)}</Txt> : null}
            <View style={styles.actions}>
              <Small label="Заменить" onPress={() => onPick("gallery")} />
              <Small label="Файл" onPress={() => onPick("files")} />
              {onRemove ? <Small label="Убрать" onPress={onRemove} muted /> : null}
            </View>
          </View>
        </Animated.View>
      ) : (
        <View style={styles.pickRow}>
          <PickButton icon="image" title="Фото или скриншот" sub="из галереи" onPress={() => onPick("gallery")} invalid={invalid} />
          <PickButton icon="folder" title="Документ" sub="PDF из файлов" onPress={() => onPick("files")} invalid={invalid} />
        </View>
      )}
      <Txt v="tiny" color="faint">JPG, PNG, WEBP или PDF, до 4 МБ.</Txt>
    </View>
  );
}

function PickButton({ icon, title, sub, onPress, invalid }: { icon: "image" | "folder"; title: string; sub: string; onPress: () => void; invalid?: boolean }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress}
      haptic="select"
      scale={0.96}
      accessibilityRole="button"
      accessibilityLabel={`${tr(title)} ${tr(sub)}`}
      style={[styles.pick, { borderColor: invalid ? t.bad : t.accent, backgroundColor: t.infoBg }]}
    >
      <View style={[styles.pickIcon, { backgroundColor: t.surface }]}><AIcon name={icon} size={22} color={t.accent} /></View>
      <Txt v="small" style={{ color: t.accent, textAlign: "center" }}>{title}</Txt>
      <Txt v="tiny" color="faint">{sub}</Txt>
    </Press>
  );
}

function Small({ label, onPress, muted }: { label: string; onPress: () => void; muted?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="button" style={[styles.small, { borderColor: t.line2 }]}>
      <Txt v="tiny" color={muted ? "muted" : "accent"}>{label}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  state: { minHeight: 96, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", alignItems: "center", justifyContent: "center", gap: 8 },
  file: { flexDirection: "row", gap: 12, borderRadius: 18, borderWidth: 1.5, padding: 10 },
  thumb: { width: 64, height: 84, borderRadius: 12, borderWidth: 1 },
  thumbIcon: { alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  small: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pickRow: { flexDirection: "row", gap: 10 },
  pick: { flex: 1, minHeight: 112, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 12 },
  pickIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 2 },
});
