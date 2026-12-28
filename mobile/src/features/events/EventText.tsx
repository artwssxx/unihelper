import * as WebBrowser from "expo-web-browser";
import { Fragment, type ReactNode } from "react";
import { View } from "react-native";
import { eventBlocks } from "@/lib/eventText";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Txt } from "~/ui/Txt";

// Описание ивента как на сайте (components/events/EventText.tsx): абзацы, списки и ссылки из простого текста.
// Текст организатора — без перевода и без HTML.

const LINK = /(https?:\/\/[^\s<>()«»"]+[^\s<>()«»".,!?;:'])/g;

function Linkified({ text }: { text: string }) {
  const { t } = useTheme();
  const parts: ReactNode[] = text.split(LINK).map((part, i) =>
    i % 2 ? (
      <Txt
        key={i}
        v="body"
        onPress={() => WebBrowser.openBrowserAsync(part).catch(() => {})}
        accessibilityRole="link"
        style={{ color: t.accent, textDecorationLine: "underline", fontFamily: FONT.bold }}
      >
        {part.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
      </Txt>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
  return <>{parts}</>;
}

export function EventText({ text }: { text: string }) {
  const { t } = useTheme();
  const blocks = eventBlocks(text);
  if (!blocks.length) return null;
  return (
    <View style={{ gap: 12 }}>
      {blocks.map((b, i) =>
        b.kind === "list" ? (
          <View key={i} style={{ gap: 8 }}>
            {b.items.map((it, j) => (
              <View key={j} style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.acc, marginTop: 9 }} />
                <Txt color="muted" style={{ flex: 1 }} selectable><Linkified text={it} /></Txt>
              </View>
            ))}
          </View>
        ) : (
          <Txt key={i} color="muted" selectable><Linkified text={b.text} /></Txt>
        ),
      )}
    </View>
  );
}
