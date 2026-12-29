import { router, type Href } from "expo-router";

// Нативный графический калькулятор: экран /calculator и лист CalcSheet (мок SAT Math, уроки).
export { CalcSheet } from "./CalcSheet";
export { Calculator } from "./Calculator";

/** Открыть калькулятор на весь экран. */
export const openCalculator = () => router.push("/calculator" as Href);
