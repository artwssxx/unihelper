import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { ALL_COUNTRIES, POPULAR_COUNTRIES } from "@/lib/countries";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { cname, norm } from "./countryNames";
import { QIcon } from "./icons";
import { Ask, Field, Mark, PickerRow, Pill, Rise, Sheet } from "./kit";
import { MAX_COUNTRIES } from "./model";
import type { StepProps } from "./steps";
import { tr } from "~/i18n";

// Страны: популярные — чипами сразу, любая страна мира — поиском в листе (как CountryPicker сайта, до 12 стран).

const BY_NAME = [...ALL_COUNTRIES].sort((a, b) => (norm(cname(a)) < norm(cname(b)) ? -1 : 1));

type Row = { kind: "head"; text: string } | { kind: "country"; code: string };

export function CountriesStep({ p, set }: StepProps) {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  const value = p.targetCountries;
  const full = value.length >= MAX_COUNTRIES;
  const toggle = (c: string) => {
    if (value.includes(c)) return set({ targetCountries: value.filter((x) => x !== c) });
    if (full) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); return; }
    set({ targetCountries: [...value, c] });
  };
  const extra = value.filter((c) => !POPULAR_COUNTRIES.includes(c));

  return (
    <View style={{ gap: 22 }}>
      <Ask section="Цели" a="Где хочешь " em="учиться" b="?" hint="Можно выбрать несколько. Узбекские вузы покажем всегда — как запасной вариант." />
      <Rise i={3} style={{ gap: 12 }}>
        <View style={styles.counter}>
          <Txt v="small" color="muted">Куда чаще поступают из Узбекистана</Txt>
          <Txt v="small" color={value.length ? "accent" : "faint"} accessibilityLiveRegion="polite">{`${value.length} из ${MAX_COUNTRIES}`}</Txt>
        </View>
        <View style={styles.wrap}>
          {POPULAR_COUNTRIES.map((c) => (
            <Pill key={c} on={value.includes(c)} label={cname(c)} onPress={() => toggle(c)} disabled={full && !value.includes(c)} />
          ))}
        </View>
      </Rise>
      {extra.length > 0 && (
        <Animated.View entering={FadeIn} layout={LinearTransition} style={{ gap: 10 }}>
          <Txt v="small" color="muted">Другие страны</Txt>
          <View style={styles.wrap}>
            {extra.map((c) => (
              <Animated.View key={c} entering={FadeIn} exiting={FadeOut} layout={LinearTransition}>
                <Pill on label={cname(c)} a11y={`Убрать: ${cname(c)}`} onPress={() => toggle(c)} trail={<QIcon name="close" size={14} color={t.muted} />} />
              </Animated.View>
            ))}
          </View>
        </Animated.View>
      )}
      <Rise i={4} style={{ gap: 8 }}>
        <PickerRow text="Другая страна: найти по названию" label="Найти другую страну" onPress={() => setOpen(true)} />
        {full && <Txt v="small" color="muted">{`Можно выбрать до ${MAX_COUNTRIES} стран.`}</Txt>}
      </Rise>
      <CountrySheet open={open} onClose={() => setOpen(false)} value={value} toggle={toggle} full={full} />
    </View>
  );
}

function CountrySheet({ open, onClose, value, toggle, full }: { open: boolean; onClose: () => void; value: string[]; toggle: (c: string) => void; full: boolean }) {
  const [q, setQ] = useState("");
  const rows = useMemo<Row[]>(() => {
    const n = norm(q);
    if (!n) {
      return [
        { kind: "head", text: "Популярные" },
        ...POPULAR_COUNTRIES.map((code): Row => ({ kind: "country", code })),
        { kind: "head", text: "Все страны" },
        ...BY_NAME.filter((c) => !POPULAR_COUNTRIES.includes(c)).map((code): Row => ({ kind: "country", code })),
      ];
    }
    return ALL_COUNTRIES.filter((c) => norm(cname(c)).includes(n) || c.toLowerCase() === n)
      .sort((a, b) => Number(!norm(cname(a)).startsWith(n)) - Number(!norm(cname(b)).startsWith(n)) || (norm(cname(a)) < norm(cname(b)) ? -1 : 1))
      .map((code): Row => ({ kind: "country", code }));
  }, [q]);
  const close = () => { setQ(""); onClose(); };

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Все страны"
      tall
      footer={<Button title={value.length ? `Готово · ${value.length}` : "Готово"} onPress={close} />}
    >
      <View style={{ paddingHorizontal: 18, gap: 8, paddingBottom: 8 }}>
        <Field value={q} onChangeText={setQ} placeholder={tr("Начни вводить название")} accessibilityLabel={tr("Поиск страны")} autoCorrect={false} returnKeyType="search" />
        {full && <Txt v="small" color="muted">{`Можно выбрать до ${MAX_COUNTRIES} стран — убери одну, чтобы добавить другую.`}</Txt>}
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r, i) => (r.kind === "head" ? `h${i}` : r.code)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={20}
        contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 12 }}
        ListEmptyComponent={<Txt color="muted" style={{ padding: 16 }}>Страна не найдена.</Txt>}
        renderItem={({ item }) =>
          item.kind === "head" ? (
            <Txt v="eyebrow" style={{ paddingHorizontal: 8, paddingTop: 14, paddingBottom: 6 }}>{item.text}</Txt>
          ) : (
            <CountryRow code={item.code} on={value.includes(item.code)} disabled={full && !value.includes(item.code)} onPress={() => toggle(item.code)} />
          )
        }
      />
    </Sheet>
  );
}

function CountryRow({ code, on, disabled, onPress }: { code: string; on: boolean; disabled: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress}
      haptic="select"
      scale={0.98}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={cname(code)}
      style={[styles.row, on && { backgroundColor: t.infoBg }, disabled && { opacity: 0.45 }]}
    >
      <Icon name="globe" size={18} color={on ? t.accent : t.faint} />
      <Txt v="title" style={{ flex: 1, fontSize: 15 }}>{cname(code)}</Txt>
      <Mark on={on} multi />
    </Press>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  counter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderRadius: 14, paddingHorizontal: 10 },
});
