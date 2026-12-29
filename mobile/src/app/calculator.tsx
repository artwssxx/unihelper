import { router } from "expo-router";
import { KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Calculator } from "~/features/calc/Calculator";

// Графический калькулятор на весь экран (сайт: /mocks/calculator) — тот же, что в моке SAT Math, как Desmos в Bluebook.

export default function CalculatorScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/mocks"));
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Sky />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: ins.top + 6 }}>
        <Calculator
          mode="screen"
          head={
            <View style={styles.head}>
              <Press onPress={back} haptic="select" accessibilityLabel="Назад" style={[styles.round, { backgroundColor: t.surface, borderColor: t.line }]}>
                <Icon name="back" size={22} color={t.ink} />
              </Press>
              <View style={{ flex: 1 }}>
                <Txt v="eyebrow">Для SAT Math</Txt>
                <Txt v="h3" numberOfLines={1}>Графический калькулятор</Txt>
              </View>
            </View>
          }
        />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingBottom: 10 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
