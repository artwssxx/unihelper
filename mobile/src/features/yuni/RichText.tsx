import * as WebBrowser from "expo-web-browser";
import { Fragment, type ReactNode } from "react";
import { View } from "react-native";
import { openPath } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Txt } from "~/ui/Txt";

// Ответ Юни без HTML — как components/advisor/RichText.tsx на сайте: абзацы, списки, **жирный**, ссылки https
// и пути разделов сайта, которые открывают нужный экран приложения.
const WEB_TITLE: Record<string, string> = { "/profile": "Профиль", "/portfolio": "Портфолио", "/mocks/speaking": "IELTS Speaking" };

export const openSitePath = (path: string) => openPath(path, WEB_TITLE[path] ?? "UniHelper");

const RE = /\*\*([^*]+)\*\*|(https:\/\/[^\s)\]]+)|(?<![\w/.])(\/(?:programs|roadmap|mocks|lessons|flashcards|essays|activities|review|events|diary|profile|coins|portfolio|community|dashboard)(?:\/[a-z-]+)?)(?![\w/])/g;

function inline(text: string, key: string, link: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, i = 0;
  let m: RegExpExecArray | null;
  RE.lastIndex = 0;
  while ((m = RE.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<Txt noTranslate key={`${key}b${i++}`} style={{ fontFamily: FONT.heavy }}>{m[1]}</Txt>);
    else if (m[3]) { const p = m[3]; out.push(<Txt noTranslate key={`${key}l${i++}`} onPress={() => openSitePath(p)} style={{ color: link, textDecorationLine: "underline", fontFamily: FONT.bold }}>{p}</Txt>); }
    else { const u = m[2]; out.push(<Txt noTranslate key={`${key}a${i++}`} onPress={() => WebBrowser.openBrowserAsync(u)} style={{ color: link, textDecorationLine: "underline", fontFamily: FONT.bold }}>{u.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "")}</Txt>); }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text }: { text: string }) {
  const { t } = useTheme();
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const k = `l${blocks.length}`, ordered = list.ordered;
    blocks.push(
      <View key={k} style={{ gap: 4, marginVertical: 2 }}>
        {list.items.map((it, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 8 }}>
            <Txt noTranslate style={{ color: t.accent, fontFamily: FONT.heavy, minWidth: 14 }}>{ordered ? `${i + 1}.` : "•"}</Txt>
            <Txt noTranslate style={{ flex: 1 }} selectable>{inline(it, `${k}-${i}`, t.accent)}</Txt>
          </View>
        ))}
      </View>,
    );
    list = null;
  };
  text.split("\n").forEach((raw, i) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*(?:[-•*]|(\d+)[.)])\s+(.*)$/);
    if (bullet) {
      const ordered = Boolean(bullet[1]);
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push(bullet[2]);
      return;
    }
    flush();
    if (!line.trim()) return;
    const h = line.match(/^#{1,4}\s+(.*)$/);
    blocks.push(h
      ? <Txt noTranslate key={`h${i}`} v="title" style={{ marginTop: 4 }} selectable>{inline(h[1].replace(/\*\*/g, ""), `h${i}`, t.accent)}</Txt>
      : <Txt noTranslate key={`p${i}`} selectable>{inline(line, `p${i}`, t.accent)}</Txt>);
  });
  flush();
  return <View style={{ gap: 6 }}><Fragment>{blocks}</Fragment></View>;
}
