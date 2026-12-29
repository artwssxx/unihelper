import { useEffect, useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { getConsent, setConsent } from "~/lib/analytics";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";

/** Согласие на аналитику (как плашка на сайте): без него — только обезличенные просмотры экранов. */
export function ConsentRow() {
  const { t } = useTheme();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { getConsent().then((c) => setOn(c === "granted")); }, []);
  if (on === null) return null;
  return (
    <Card style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
      <View style={styles.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title">Помогать улучшать UniHelper</Txt>
          <Txt v="tiny" color="faint">Какие функции нужны чаще — обезличенно: без имени, контактов, текстов и ID. Без согласия считаем только просмотры экранов.</Txt>
        </View>
        <Switch value={on} onValueChange={(v) => { setOn(v); void setConsent(v ? "granted" : "denied"); }} trackColor={{ true: t.blue, false: t.line2 }} thumbColor="#fff" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center", gap: 12 } });
