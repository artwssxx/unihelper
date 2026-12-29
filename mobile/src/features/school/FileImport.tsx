import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { readTextImport, type ImportResult } from "@/lib/gradesEdit";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type PGlyph } from "~/features/profile/glyphs";
import { Input } from "~/features/profile/Input";
import { Notice } from "~/features/profile/kit";
import { fileImport } from "./api";
import { pickUpload, type PickSource } from "./pick";

// Фото или PDF табеля (или скриншот EMIS): выбираем файл — сразу распознаём. Файл нигде не сохраняется:
// временная копия удаляется после чтения, сервер берёт только предметы и оценки.

export function FileImport({ source, onResult }: { source: "photo" | "emis"; onResult: (r: ImportResult) => void }) {
  const { t } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function go(from: PickSource) {
    setErr(null);
    const p = await pickUpload(from);
    if (!p) return;
    if (!p.ok) { setErr(p.error); return; }
    setBusy(p.picked.name);
    const r = await fileImport(p.picked.file, source);
    setBusy(null);
    if (r.kind === "ok") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onResult(r.result);
      return;
    }
    setErr(r.kind === "error" ? r.message : "Не получилось распознать оценки.");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }

  return (
    <View style={{ gap: 12 }}>
      {busy ? (
        <View style={[styles.busy, { borderColor: t.line2, backgroundColor: t.fill }]} accessibilityLiveRegion="polite">
          <ActivityIndicator color={t.accent} />
          <View style={{ flex: 1 }}>
            <Txt v="title">Распознаём оценки…</Txt>
            <Txt v="tiny" color="faint" numberOfLines={1} noTranslate>{busy}</Txt>
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <PickButton glyph="image" title="Фото или скриншот" sub="из галереи" onPress={() => void go("gallery")} />
          <PickButton glyph="folder" title="PDF или файл" sub="из файлов телефона" onPress={() => void go("files")} />
        </View>
      )}
      <Txt v="tiny" color="faint">JPG, PNG, WEBP или PDF, до 3 МБ. Снимай ровно и целиком, чтобы были видны предметы и оценки.</Txt>
      {err ? <Notice tone="bad" text={err} /> : null}
    </View>
  );
}

function PickButton({ glyph, title, sub, onPress }: { glyph: PGlyph; title: string; sub: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.96} accessibilityRole="button" accessibilityLabel={`${tr(title)} ${tr(sub)}`} style={[styles.pick, { borderColor: t.accent, backgroundColor: t.infoBg }]}>
      <View style={[styles.pickIcon, { backgroundColor: t.surface }]}><Glyph name={glyph} size={22} color={t.accent} /></View>
      <Txt v="title" style={{ fontSize: 15, textAlign: "center" }}>{title}</Txt>
      <Txt v="tiny" color="muted" style={{ textAlign: "center" }}>{sub}</Txt>
    </Press>
  );
}

/** Вставленная таблица оценок: «Matematika 5 4 5» или «Физика — 4,6» в каждой строке. Разбирается на телефоне. */
export function TextImport({ source, onResult, intro }: { source: "text" | "emis"; onResult: (r: ImportResult) => void; intro?: boolean }) {
  const { t } = useTheme();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const go = () => {
    const r = readTextImport(text, source);
    if (r.kind === "ok") { onResult(r.result); return; }
    setErr(r.kind === "error" ? r.message : null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };
  return (
    <View style={{ gap: 12 }}>
      {intro ? <Txt v="small" color="muted">Выдели таблицу оценок в eMaktab, EMIS или в любом файле, скопируй и вставь сюда. Каждая строка — предмет и оценки: «Matematika 5 4 5» или «Физика — 4,6».</Txt> : null}
      <Input
        value={text}
        onChangeText={(v) => { setText(v); setErr(null); }}
        placeholder={"Matematika 5 4 5 5\nFizika 4.6\nIngliz tili 5"}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={6000}
        accessibilityLabel={tr("Таблица оценок")}
      />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Разобрать таблицу" kind={intro ? "primary" : "ghost"} onPress={go} disabled={!text.trim()} icon={<Glyph name="table" size={18} color={intro ? t.onCta : t.ink} />} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10 },
  pick: { flex: 1, minHeight: 118, borderRadius: 20, borderWidth: 1.5, borderStyle: "dashed", alignItems: "center", justifyContent: "center", gap: 4, padding: 12 },
  pickIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  busy: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, borderRadius: 20, borderWidth: 1, paddingHorizontal: 16 },
});
