import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useRef, useState } from "react";
import { Alert, RefreshControl, ScrollView, View, type ScrollViewInstance } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { careerProgress, careerResult, CAREER_ITEMS } from "@/lib/career";
import { tr } from "~/i18n";
import { track } from "~/lib/analytics";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { BackButton } from "~/ui/BackButton";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { CareerResultView } from "./Result";
import { finish, flushAnswers, restart, useCareer } from "./store";
import { CareerIntro, CareerTest } from "./Test";

// Профориентация (как /career сайта): тест интересов RIASEC (свои утверждения) + сильные стороны из оценок, олимпиад,
// активностей и моков. Порядок направлений с причинами и профессии считает код (lib/career.ts), ИИ только объясняет;
// кнопки меняют направления профиля, а значит, и подбор вузов.

export function CareerScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const { loaded, profile, career, answers, result, data } = useCareer();
  const [started, setStarted] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const { done } = careerProgress(answers);

  const onFinish = async () => {
    if (!profile) return;
    const r = careerResult({
      answers, profile,
      activities: data?.activities as Parameters<typeof careerResult>[0]["activities"],
      mocks: data?.mocks,
      scores: data?.scores as Parameters<typeof careerResult>[0]["scores"],
    });
    if (!r) return;
    setFinishing(true);
    const ok = await finish(r.code);
    setFinishing(false);
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (ok) track("career_test", { kind: "done" });
    else Alert.alert(tr("Результат не сохранился"), tr("Ответы на телефоне — проверь интернет, и мы отправим их снова."));
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const onRestart = () =>
    Alert.alert(tr("Начать тест заново?"), tr("Прошлые ответы сотрутся, выбранные направления в профиле останутся."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Начать заново"),
        style: "destructive",
        onPress: () => {
          setStarted(true);
          void restart();
          scroll.current?.scrollTo({ y: 0, animated: true });
        },
      },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await flushAnswers(); await refresh(); setPulling(false); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <BackButton fallback={"/more" as Href} />
        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
          <Txt v="eyebrow">Поступление</Txt>
          <Txt v="h1">Профориен<Txt v="h1" serif style={{ color: t.acc }}>тация</Txt></Txt>
          <Txt v="small" color="muted">Тест интересов на 5 минут плюс то, что уже знает UniHelper: оценки, олимпиады, активности и моки. Код покажет направления, где интерес и сильные стороны совпадают, и профессии в них. Это ориентир, а не вердикт.</Txt>
        </Animated.View>

        {!loaded ? (
          <Card style={{ gap: 12 }}><Skeleton w="40%" h={18} /><Skeleton h={14} /><Skeleton w="80%" h={14} /><Skeleton h={52} r={16} /></Card>
        ) : !profile ? (
          <Card enamel="navy" style={{ gap: 12 }}>
            <Txt v="h3" color="white">Сначала анкета</Txt>
            <Txt v="small" style={{ color: "rgba(255,255,255,0.82)" }}>Профориентация учитывает твои оценки и направления из анкеты — сначала заполни её.</Txt>
            <Button title="Заполнить анкету" onPress={() => router.push("/quiz")} />
          </Card>
        ) : result ? (
          <CareerResultView result={result} career={career} profile={profile} onRestart={onRestart} />
        ) : started ? (
          <CareerTest answers={answers} onFinish={() => void onFinish()} finishing={finishing} />
        ) : (
          <CareerIntro done={done} total={CAREER_ITEMS.length} onStart={() => setStarted(true)} />
        )}
      </ScrollView>
    </View>
  );
}
