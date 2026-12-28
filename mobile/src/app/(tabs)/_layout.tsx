import { router } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { useEffect } from "react";
import { View } from "react-native";
import { dailyCheckin } from "~/features/coins/api";
import { refreshCoins } from "~/lib/coins";
import { useData } from "~/lib/data";
import { TabBar, TABS } from "~/ui/TabBar";

let askedQuiz = false;

/** Вкладки: список маршрутов спрятан (только настройка), рисуем свою панель с анимацией.
 *  Без анкеты функции не работают (как на сайте) — один раз за запуск открываем анкету. */
export default function TabsLayout() {
  const { me } = useData();
  // Ежедневная отметка (серия и монеты), как на каждой странице сайта: один запрос в день, дальше — свежий баланс.
  useEffect(() => { dailyCheckin().catch(() => {}).finally(() => refreshCoins()); }, []);
  useEffect(() => {
    if (me && !me.data.profile && !askedQuiz) { askedQuiz = true; router.push("/quiz"); }
  }, [me]);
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
