import * as WebBrowser from "expo-web-browser";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { Alert, ScrollView, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { countryName } from "@/lib/countries";
import { evaluateProgram } from "@/lib/scoring/fit";
import { ADMISSION, FUNDING, admissionTone, fundingTone } from "~/lib/fit";
import { toggleMine, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Chip } from "~/ui/Chip";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";

const usd = (n: number) => `$${Math.round(n).toLocaleString("ru-RU")}`;

export default function ProgramScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me, content } = useData();
  const program = content?.programs.find((p) => p.id === id);
  const fit = useMemo(() => (program && me?.data.profile ? evaluateProgram(me.data.profile, program) : null), [program, me]);
  if (!program) return <View style={{ flex: 1 }}><Sky /></View>;
  const a = fit && admissionTone(fit.admission.label, t), f = fit && fundingTone(fit.funding.label, t);
  // Неизвестное — «нет данных», ноль не подставляем; обучение и проживание раздельно (правило сайта).
  const tuition = program.costMeta?.tuition === "unknown" || !program.tuitionUsd ? "нет данных" : usd(program.tuitionUsd);
  const living = program.costMeta?.living === "unknown" || !program.livingUsd ? "нет данных" : usd(program.livingUsd);
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, paddingHorizontal: 18, gap: 14 }}>
        <Press onPress={() => router.back()} haptic="select" style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12 }}>
          <Icon name="back" size={20} color={t.accent} /><Txt v="small" color="accent">Назад</Txt>
        </Press>
        <Animated.View entering={FadeInDown.duration(450)} style={{ gap: 6 }}>
          <Txt v="eyebrow">{countryName(program.country) || program.country}{program.city ? ` · ${program.city}` : ""}</Txt>
          <Txt v="h2">{program.university}</Txt>
          <Txt color="muted">{program.name}</Txt>
        </Animated.View>
        {fit && a && f && (
          <Animated.View entering={FadeInDown.delay(90).duration(450)} style={{ gap: 12 }}>
            <Card style={{ gap: 10 }}>
              <Chip text={`Поступление: ${ADMISSION[fit.admission.label]}`} fg={a.fg} bg={a.bg} />
              {fit.admission.reasons.map((r, i) => <Line key={i} text={r} />)}
              {fit.admission.unknown.length > 0 && <Txt v="small" color="faint">Пока не оценено: {fit.admission.unknown.join(", ")}</Txt>}
            </Card>
            <Card style={{ gap: 10 }}>
              <Chip text={`Финансирование: ${FUNDING[fit.funding.label]}`} fg={f.fg} bg={f.bg} />
              {fit.funding.reasons.map((r, i) => <Line key={i} text={r} />)}
            </Card>
          </Animated.View>
        )}
        <Animated.View entering={FadeInDown.delay(180).duration(450)}>
          <Card style={{ gap: 8 }}>
            <Txt v="title">Стоимость в год</Txt>
            <Row k="Обучение" v={tuition} />
            <Row k="Проживание" v={living} />
            {program.deadlineNote ? <Row k="Сроки" v={program.deadlineNote} /> : null}
          </Card>
        </Animated.View>
        <Button
          title={(me?.data.myPrograms ?? []).includes(program.id) ? "Убрать из моего списка" : "Добавить в мой список"}
          kind={(me?.data.myPrograms ?? []).includes(program.id) ? "ghost" : "primary"}
          icon={<Icon name="star" size={18} color={(me?.data.myPrograms ?? []).includes(program.id) ? t.ink : t.onCta} />}
          onPress={async () => {
            const r = await toggleMine(program.id);
            if (r === "limit") Alert.alert("Список заполнен", "В бесплатном тарифе в «Моём списке» до 3 программ. В Pro — без лимита.", [
              { text: "Понятно", style: "cancel" }, { text: "Про Pro", onPress: () => router.push("/pro") },
            ]);
            else if (r === "error") Alert.alert("Не сохранилось", "Проверь интернет и попробуй ещё раз.");
          }}
        />
        {program.url && <Button title="Официальный сайт" kind="ghost" icon={<Icon name="external" size={18} color={t.ink} />} onPress={() => WebBrowser.openBrowserAsync(program.url!)} />}
        {!program.verifiedAt && <Txt v="tiny" color="faint">Данные ещё не проверены экспертом — сверяй на официальном сайте.</Txt>}
      </ScrollView>
    </View>
  );
}

function Line({ text }: { text: string }) {
  const { t } = useTheme();
  return <View style={{ flexDirection: "row", gap: 8 }}><View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: t.accent, marginTop: 8 }} /><Txt v="small" color="muted" style={{ flex: 1 }}>{text}</Txt></View>;
}
function Row({ k, v }: { k: string; v: string }) {
  return <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}><Txt v="small" color="muted">{k}</Txt><Txt v="small" style={{ flex: 1, textAlign: "right" }}>{v}</Txt></View>;
}
