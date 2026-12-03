// Заготовка адаптера (заполняет агент импорта). Части — флагом --part=<id источника>.
import type { Ctx } from "./run";

export async function run(_ctx: Ctx): Promise<Record<string, number>> {
  throw new Error("адаптер ещё не готов");
}
