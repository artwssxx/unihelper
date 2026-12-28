import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { View } from "react-native";
import { TabBar, TABS } from "~/ui/TabBar";

/** Вкладки: список маршрутов спрятан (только настройка), рисуем свою панель с анимацией. */
export default function TabsLayout() {
  return (
    <Tabs>
      <View style={{ flex: 1 }}>
        <TabSlot />
      </View>
      <TabBar />
      <TabList style={{ display: "none" }}>
        {TABS.map((t) => <TabTrigger key={t.name} name={t.name} href={t.href} />)}
      </TabList>
    </Tabs>
  );
}
