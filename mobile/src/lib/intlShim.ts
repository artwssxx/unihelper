import { RU } from "~/features/quiz/countryNames";

// В Hermes (движок JS на телефоне) нет Intl.DisplayNames — общий код сайта (countryName в lib/countries.ts)
// тогда показал бы код страны («GB»). Подставляем русские названия из списка анкеты.
const I = Intl as unknown as { DisplayNames?: unknown };
if (typeof I.DisplayNames !== "function") {
  I.DisplayNames = class {
    of(code: string) { return RU[code] ?? code; }
  };
}
