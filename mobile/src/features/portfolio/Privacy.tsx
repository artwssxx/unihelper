import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { PortfolioState } from "@/lib/clientStore";
import type { PortfolioContact } from "@/lib/portfolioKit";
import type { Profile } from "@/lib/types";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "~/ui/Txt";
import type { GlyphName } from "./glyphs";
import { Block, SwitchRow, Toggle } from "./kit";
import { ProLockCard, ProTag } from "./ProLock";
import { updatePortfolio } from "./store";

const SHOW: { id: "phone" | "email" | "city" | "scores"; label: string; glyph: GlyphName }[] = [
  { id: "phone", label: "Показывать телефон", glyph: "phone" },
  { id: "email", label: "Показывать email", glyph: "mail" },
  { id: "city", label: "Показывать город", glyph: "pin" },
  { id: "scores", label: "Показывать баллы тестов", glyph: "chart" },
];

/** Приватность: контакты и баллы скрыты, пока ученик сам их не включит (скрытое даже не уходит на сервер). */
export function PrivacyBlock({ pf, contact, profile, canHideBadge, delay }: { pf: PortfolioState; contact: PortfolioContact; profile: Profile; canHideBadge: boolean; delay?: number }) {
  const { t } = useTheme();
  const [lockOpen, setLockOpen] = useState(false);
  // Чего нет в профиле — подскажем, что переключатель ничего не покажет.
  const missing: Record<string, string | null> = {
    phone: contact?.phone ? null : "в профиле не указан",
    email: contact?.email ? null : "в профиле не указан",
    city: profile.city ? null : "в анкете не указан",
    scores: profile.ielts || profile.sat ? null : "нет баллов IELTS и SAT в анкете",
  };
  return (
    <Block glyph="shield" title="Приватность" delay={delay} tone={t.good}>
      <Txt v="tiny" color="faint">Контакты и баллы скрыты, пока ты сам их не включишь, — скрытое даже не уходит на сервер.</Txt>
      <View style={{ gap: 4 }}>
        {SHOW.map((s) => (
          <SwitchRow
            key={s.id}
            glyph={s.glyph}
            title={s.label}
            sub={missing[s.id]}
            on={pf.showFields[s.id] ?? false}
            onChange={(v) => updatePortfolio((p) => ({ showFields: { ...p.showFields, [s.id]: v } }))}
          />
        ))}
        <View style={[styles.sep, { backgroundColor: t.line }]} />
        <SwitchRow
          glyph="badge"
          title="Скрыть «Сделано в UniHelper»"
          sub={canHideBadge ? "Значок внизу страницы" : null}
          right={canHideBadge
            ? <Toggle on={Boolean(pf.hideBadge)} onChange={(v) => updatePortfolio({ hideBadge: v })} label="Скрыть значок UniHelper" />
            : <ProTag title="без значка" onPress={() => setLockOpen((x) => !x)} />}
        />
      </View>
      {!canHideBadge && lockOpen && <ProLockCard onUnlocked={() => setLockOpen(false)} />}
      <Txt v="tiny" color="faint">Точный адрес не публикуется никогда.</Txt>
    </Block>
  );
}

const styles = StyleSheet.create({
  sep: { height: 1, marginVertical: 6 },
});
