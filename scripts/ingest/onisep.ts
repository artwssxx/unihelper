// Заготовка адаптера (заполняет агент импорта). См. docs/data-sources/SOURCE_AUDIT.md.
import type { Ctx } from "./run";

export async function run(_ctx: Ctx): Promise<Record<string, number>> {
  throw new Error("адаптер ещё не готов");
}
