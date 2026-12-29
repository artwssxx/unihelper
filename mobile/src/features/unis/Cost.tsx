import { View } from "react-native";
import { missingCost, programCost, usdText, type CostPart } from "@/lib/costs";
import type { CostOrigin, Program } from "@/lib/types";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "~/ui/Txt";
import { KV } from "./kit";

// Стоимость программы по частям (как components/programs/CostRows.tsx): обучение и проживание — отдельно,
// у каждой цифры — откуда она. Неизвестное — «нет данных», без подставленных сумм (lib/costs.ts).

/** Короткая пометка источника в карточке списка (каталог эксперта — без пометки). */
const TAG: Partial<Record<CostOrigin, string>> = { official: "официально", ai: "оценка ИИ", user: "твои данные" };

export const perYear = (part: Pick<CostPart, "usd" | "low">) => {
  const v = usdText(part);
  return v ? `${v}/год` : null;
};

/** Ячейки карточки списка: обучение, проживание и итог, если обе части известны. */
export function CostSummary({ program }: { program: Program }) {
  const { t } = useTheme();
  const c = programCost(program);
  const cell = (label: string, part: CostPart) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 6 }}>
      <Txt v="tiny" color="faint">{label}</Txt>
      {part.usd != null ? <Txt v="small">{perYear(part)}</Txt> : <Txt v="small" color="faint">нет данных</Txt>}
      {part.usd != null && TAG[part.origin] ? <Txt v="tiny" style={{ color: t.faint }}>{TAG[part.origin]}</Txt> : null}
    </View>
  );
  return (
    <View style={{ gap: 3 }}>
      {cell("Обучение", c.tuition)}
      {cell("Проживание", c.living)}
      {c.total != null ? cell("Всего без гранта", { usd: c.total, low: c.lowTotal, origin: "catalog", source: null }) : null}
    </View>
  );
}

/** Строки «Подробнее»: каждая цифра с источником, итог или что именно неизвестно. */
export function CostDetails({ program }: { program: Program }) {
  const c = programCost(program);
  const missing = missingCost(c);
  return (
    <View>
      <KV first k="Обучение" v={perYear(c.tuition) ?? "нет данных — сверь на сайте вуза"} sub={c.tuition.usd != null ? c.tuition.source : null} />
      <KV k="Проживание в стране" v={perYear(c.living) ?? "нет данных — сверь на сайте вуза"} sub={c.living.usd != null ? c.living.source : null} />
      <KV k="Всего без гранта" strong={c.total != null} v={c.total != null ? perYear({ usd: c.total, low: c.lowTotal })! : `не посчитать: нет данных — ${missing.join(" и ")}`} />
    </View>
  );
}
