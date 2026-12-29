import { router, type Href } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { TopBar } from "~/features/unis/kit";
import { useUnis } from "~/features/unis/model";
import { WorldList, type WorldDone } from "~/features/unis/World";

// «Все вузы мира» отдельным экраном (ссылки из других разделов): тот же справочник, что во вкладке «Вузы».
// После «Добавить и оценить» — во вкладку «Вузы» на нужный список с подписью итога.

export default function UnisDirectory() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const u = useUnis();
  const done = (d: WorldDone) => {
    if (d.tab) router.navigate({ pathname: "/programs", params: { tab: d.tab, note: d.note ?? "", at: String(Date.now()) } } as unknown as Href);
  };
  const header = (
    <View style={{ gap: 10 }}>
      <TopBar />
      <Txt v="eyebrow">Справочник</Txt>
      <Txt v="h1">Все вузы <Txt v="h1" serif style={{ color: t.acc }}>мира</Txt></Txt>
      <Txt v="small" color="muted">10 000+ вузов. Карточку и оценку UniHelper соберёт сам — тебе ничего заполнять не нужно.</Txt>
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <WorldList
        header={header}
        lists={u.lists}
        catalog={u.catalog}
        limits={u.limits}
        major={u.profile?.major ?? "cs"}
        myCountries={u.profile?.targetCountries ?? []}
        onDone={done}
        padTop={ins.top + 8}
        padBottom={ins.bottom + 40}
      />
    </View>
  );
}
