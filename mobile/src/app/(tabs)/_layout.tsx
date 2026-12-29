import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, type Href } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { useEffect } from "react";
import { View } from "react-native";
import { dailyCheckin } from "~/features/coins/api";
import { isParentAccount } from "@/lib/familyForm";
import { refreshCoins, useCoins } from "~/lib/coins";
import { syncNoticeTask } from "~/lib/noticeTask";
import { syncReminders, useReminderTaps } from "~/lib/reminders";
import { resumePractice } from "~/features/flashcards/practice";
import { useData } from "~/lib/data";
import { TabBar, TABS } from "~/ui/TabBar";

let askedQuiz = false;

/** Вкладки: список маршрутов спрятан (только настройка), рисуем свою панель с анимацией.
 *  Без анкеты функции не работают (как на сайте) — один раз за запуск открываем анкету. */
export default function TabsLayout() {
  const { me } = useData();
  // Ежедневная отметка (серия и монеты), как на каждой странице сайта: один запрос в день, дальше — свежий баланс.
  const coins = useCoins();
  useReminderTaps(true);
  // Ответы карточек и повторения, не дошедшие до аккаунта (например, без сети), — досылаем после первой загрузки данных.
  const uid = me?.user.id;
  useEffect(() => { if (uid) resumePractice(uid); }, [uid]);
  // Напоминания пересчитываем, когда пришли свежие данные (записи на ивенты, план, серия).
  useEffect(() => { const id = setTimeout(() => { syncReminders(); void syncNoticeTask(true); }, 1500); return () => clearTimeout(id); }, [me, coins?.checkedInToday]);
  useEffect(() => { dailyCheckin().catch(() => {}).finally(() => refreshCoins()); }, []);
  useEffect(() => {
    if (me && !me.data.profile && !askedQuiz) {
      askedQuiz = true;
      // Родителю анкета ученика не нужна — сразу его кабинет (как на сайте).
      if (isParentAccount(me.data as { role?: unknown; profile?: unknown })) router.replace("/parent");
      else router.push("/quiz");
    }
  }, [me]);
  // Ссылка (например, на ивент), открытая до входа, — показываем после входа.
  useEffect(() => {
    AsyncStorage.getItem("uh-pending-link").then((to) => {
      if (!to) return;
      AsyncStorage.removeItem("uh-pending-link").catch(() => {});
      if (/^\/[a-z]/.test(to)) setTimeout(() => router.push(to as Href), 400);
    }).catch(() => {});
  }, []);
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
