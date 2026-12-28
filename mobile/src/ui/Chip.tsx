import { View } from "react-native";
import { Txt } from "./Txt";

export function Chip({ text, fg, bg }: { text: string; fg: string; bg: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" }}>
      <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
    </View>
  );
}
