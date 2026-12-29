import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rowsOf } from "@/lib/uniList";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { CompareColumns, CompareRows, dotsOf } from "~/features/unis/Compare";
import { Glyph } from "~/features/unis/glyphs";
import { Empty, TopBar } from "~/features/unis/kit";
import { useUnis } from "~/features/unis/model";

// «Сравнить программы»: 2–4 программы из «Моего списка» рядом — деньги (обучение и проживание отдельно), обе метки правил,
// язык, SAT, доля принятых и сроки. Колонки листаются вбок, или строки по пунктам.

const MAX = 4;

export default function CompareScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const u = useUnis();
  const rows = u.lists ? rowsOf(u.lists, "mine") : [];
  const [picked, setPicked] = useState<string[] | null>(null);
  const [view, setView] = useState<"cols" | "rows">("cols");
  // По умолчанию — первые три из списка (как на сайте); выбор ученика — дальше его.
  const ids = (picked ?? rows.slice(0, 3).map((r) => r.program.id)).filter((id) => rows.some((r) => r.program.id === id));
  const chosen = ids.map((id) => rows.find((r) => r.program.id === id)!).filter(Boolean);
  const DOTS = dotsOf(t);
  const toggle = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setPicked(ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX ? [...ids.slice(1), id] : [...ids, id]);
  };

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }} showsVerticalScrollIndicator={false}>
        <TopBar />
        <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 4 }}>
          <Txt v="eyebrow">Мой список</Txt>
          <Txt v="h1">Сравнить <Txt v="h1" serif style={{ color: t.acc }}>программы</Txt></Txt>
          <Txt v="small" color="muted">Выбери от двух до четырёх программ — деньги, метки правил, требования и сроки рядом.</Txt>
        </Animated.View>

        {!u.lists ? (
          <Card style={{ gap: 10 }}><Skeleton w="60%" h={16} /><Skeleton h={120} r={18} /></Card>
        ) : rows.length < 2 ? (
          <Empty icon="compare" title="Нужно хотя бы две программы" text="Добавь программы в «Мой список» звёздочкой — и сравни их здесь." action={<Button title="К подбору" onPress={() => router.navigate({ pathname: "/programs", params: { tab: "match" } } as unknown as Href)} />} />
        ) : (
          <>
            <View style={{ gap: 8 }}>
              {rows.map((r) => {
                const n = ids.indexOf(r.program.id);
                const on = n >= 0;
                return (
                  <Press key={r.program.id} onPress={() => toggle(r.program.id)} haptic={false} scale={0.98} style={[styles.pick, { backgroundColor: t.surface, borderColor: on ? DOTS[n % DOTS.length] : t.line }]} accessibilityState={{ selected: on }}>
                    <View style={[styles.box, { borderColor: on ? DOTS[n % DOTS.length] : t.line2, backgroundColor: on ? DOTS[n % DOTS.length] : "transparent" }]}>
                      {on ? <Glyph name="check" size={14} color="#fff" width={2.4} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt v="small" noTranslate numberOfLines={1}>{r.program.university}</Txt>
                      <Txt v="tiny" color="faint" noTranslate numberOfLines={1}>{r.program.name}</Txt>
                    </View>
                  </Press>
                );
              })}
              <Txt v="tiny" color="faint">{`Выбрано ${chosen.length} из ${Math.min(MAX, rows.length)}. Пятая отметка заменит первую.`}</Txt>
            </View>
            {chosen.length >= 2 ? (
              <Animated.View entering={FadeIn.duration(250)} style={{ gap: 14 }}>
                <Segmented items={[{ key: "cols", label: "Колонки" }, { key: "rows", label: "По пунктам" }]} value={view} onChange={setView} />
                {view === "cols" ? <CompareColumns items={chosen} /> : <CompareRows items={chosen} />}
              </Animated.View>
            ) : (
              <Card><Txt v="small" color="muted">Отметь хотя бы две программы.</Txt></Card>
            )}
            <Txt v="tiny" color="faint">Суммы — ориентир: каталог, официальные данные страны или оценка ИИ (откуда цифра — в «Подробнее» программы). Точные цифры и сроки сверяй на официальных сайтах программ.</Txt>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pick: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, minHeight: 56, paddingVertical: 8 },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
