import { useState } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, withSpring } from "react-native-reanimated";
import { useTheme } from "~/theme/ThemeProvider";
import { Floating } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";

// Знакомство до входа: что умеет приложение — листается пальцем, точки показывают позицию.
const SLIDES = [
  { img: require("../../../assets/renders/fox.webp"), ratio: 1.16, title: "Поступай по плану,", accent: "а не наугад", text: "Подбор вузов и грантов, честная оценка профиля и план до подачи — в одном приложении." },
  { img: require("../../../assets/renders/letter.webp"), ratio: 0.85, title: "Вузы и гранты", accent: "под тебя", text: "Две отдельные оценки — поступление и финансирование. Без выдуманных процентов шансов." },
  { img: require("../../../assets/renders/plane.webp"), ratio: 0.75, title: "Моки SAT и IELTS", accent: "каждый день", text: "Пробные экзамены, флеш-карточки и повторение ошибок — прогресс виден по баллам." },
  { img: require("../../../assets/renders/coin.webp"), ratio: 1, title: "Ивенты, Юни", accent: "и UniCoins", text: "Олимпиады и MUN рядом, ИИ-советник Юни и монеты за прогресс, которые открывают Pro." },
];

export function Intro() {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  const imgW = Math.min(width * 0.5, 230);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setI(Math.round(e.nativeEvent.contentOffset.x / width));
  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }}>
        {SLIDES.map((s, k) => (
          <View key={k} style={[styles.slide, { width }]}>
            <View style={styles.art}><Floating source={s.img} w={imgW} h={Math.min(imgW * s.ratio, 260)} amp={8} delay={k * 150} /></View>
            <Animated.View entering={FadeIn.duration(600)} style={{ paddingHorizontal: 28 }}>
              <Txt v="h1" style={{ textAlign: "center" }}>{s.title}{"\n"}<Txt v="h1" serif style={{ color: t.acc }}>{s.accent}</Txt></Txt>
              <Txt color="muted" style={{ textAlign: "center", marginTop: 10 }}>{s.text}</Txt>
            </Animated.View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots}>{SLIDES.map((_, k) => <Dot key={k} on={k === i} />)}</View>
    </View>
  );
}

function Dot({ on }: { on: boolean }) {
  const { t } = useTheme();
  const a = useAnimatedStyle(() => ({ width: withSpring(on ? 22 : 7, { damping: 16 }), opacity: withSpring(on ? 1 : 0.45) }));
  return <Animated.View style={[styles.dot, { backgroundColor: on ? t.acc : t.faint }, a]} />;
}

const styles = StyleSheet.create({
  slide: { flex: 1, justifyContent: "flex-end", paddingBottom: 6 },
  art: { flex: 1, alignItems: "center", justifyContent: "center" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6, paddingVertical: 10 },
  dot: { height: 7, borderRadius: 4 },
});
