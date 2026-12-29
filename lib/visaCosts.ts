// Деньги на визу по странам — официальные суммы (исследование декабря 2026, data/knowledge):
// «сбор» — обязательные платежи сверх обучения и жизни (входят в бюджет первого года),
// «подтверждение» — сколько нужно показать на счёте (это деньги на жизнь, а не доплата, но их нужно иметь сразу).
import { FX_USD, type Currency } from "./costs";

export interface VisaItem {
  kind: "fee" | "proof";
  label: string;
  /** Сумма как в источнике, в местной валюте. */
  amount: string;
  /** Для сборов — в долларах на первый год (по примерному курсу FX_USD). */
  usdFirstYear: number | null;
  source: string;
}

const usd = (n: number, c: Currency) => Math.round(n * FX_USD[c]);

const VISA: Record<string, VisaItem[]> = {
  GB: [
    { kind: "fee", label: "Визовый сбор Student visa", amount: "£558 разово", usdFirstYear: usd(558, "GBP"), source: "https://www.gov.uk/student-visa" },
    { kind: "fee", label: "Медицинский сбор (IHS)", amount: "£776 за каждый год визы", usdFirstYear: usd(776, "GBP"), source: "https://www.gov.uk/healthcare-immigration-application/how-much-pay" },
    { kind: "proof", label: "Подтверждение средств", amount: "£1 203 в месяц вне Лондона (£1 570 в Лондоне) × до 9 месяцев + плата за первый год; на счёте 28 дней подряд", usdFirstYear: null, source: "https://www.gov.uk/student-visa/money" },
  ],
  US: [{ kind: "fee", label: "Сбор SEVIS (I-901) для визы F-1", amount: "$350 разово", usdFirstYear: 350, source: "https://www.ice.gov/sevis/i901" }],
  DE: [{ kind: "proof", label: "Блокированный счёт для визы", amount: "11 904 € на первый год (992 € в месяц)", usdFirstYear: null, source: "https://taschkent.diplo.de/uz-ru/service/05-visaeinreise/2447024-2447024" }],
  CA: [{ kind: "proof", label: "Подтверждение средств для study permit", amount: "23 448 CAD в год сверх платы за обучение и дороги", usdFirstYear: null, source: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents/financial-support.html" }],
  IT: [{ kind: "proof", label: "Подтверждение средств для визы D", amount: "10 179,85 € в год", usdFirstYear: null, source: "https://universitaly-private.cineca.it/uploads/universitaly-pubblico/Circolare_2026-2027_studenti_internazionali.pdf" }],
  NL: [{ kind: "proof", label: "Подтверждение средств (IND)", amount: "1 130,77 € в месяц (норма 2026)", usdFirstYear: null, source: "https://ind.nl/en/required-amounts-income-requirements" }],
  FI: [{ kind: "proof", label: "Подтверждение средств (Migri)", amount: "800 € в месяц (9 600 € в год)", usdFirstYear: null, source: "https://www.studyinfinland.fi/funding-your-studies/fees-and-cost-living" }],
  FR: [{ kind: "proof", label: "Подтверждение средств для учебной визы", amount: "7 380 € на год (615 € в месяц)", usdFirstYear: null, source: "https://www.ouzbekistan.campusfrance.org/dolgosrochnaya-viza-dlya-poezdki-na-uchyobu" }],
};

export function visaCosts(country: string): VisaItem[] {
  return VISA[String(country).toUpperCase()] ?? [];
}

/** Обязательные визовые сборы первого года в долларах (0 — нет данных или сборов). */
export function visaFeesUsd(country: string): number {
  return visaCosts(country).reduce((s, v) => s + (v.kind === "fee" ? v.usdFirstYear ?? 0 : 0), 0);
}
