// Государства — члены ООН (193) и государства-наблюдатели для инструмента чеира uniMUNs: английские названия,
// как их называют на заседаниях, код ISO 3166-1 alpha-2 (плашка вместо флага) и запасные названия для поиска.
// Свой список; меняется вместе с составом ООН (последнее изменение — South Sudan, 2011).

export interface Nation {
  name: string;
  iso: string;
  /** Как ещё ищут: USA, UK, Russia… */
  aka?: string[];
  observer?: boolean;
}

const M = (name: string, iso: string, ...aka: string[]): Nation => (aka.length ? { name, iso, aka } : { name, iso });

export const UN_MEMBERS: Nation[] = [
  M("Afghanistan", "AF"), M("Albania", "AL"), M("Algeria", "DZ"), M("Andorra", "AD"), M("Angola", "AO"),
  M("Antigua and Barbuda", "AG"), M("Argentina", "AR"), M("Armenia", "AM"), M("Australia", "AU"), M("Austria", "AT"),
  M("Azerbaijan", "AZ"), M("Bahamas", "BS"), M("Bahrain", "BH"), M("Bangladesh", "BD"), M("Barbados", "BB"),
  M("Belarus", "BY"), M("Belgium", "BE"), M("Belize", "BZ"), M("Benin", "BJ"), M("Bhutan", "BT"),
  M("Bolivia", "BO"), M("Bosnia and Herzegovina", "BA"), M("Botswana", "BW"), M("Brazil", "BR"), M("Brunei Darussalam", "BN", "Brunei"),
  M("Bulgaria", "BG"), M("Burkina Faso", "BF"), M("Burundi", "BI"), M("Cabo Verde", "CV", "Cape Verde"), M("Cambodia", "KH"),
  M("Cameroon", "CM"), M("Canada", "CA"), M("Central African Republic", "CF", "CAR"), M("Chad", "TD"), M("Chile", "CL"),
  M("China", "CN", "PRC"), M("Colombia", "CO"), M("Comoros", "KM"), M("Congo", "CG", "Republic of the Congo"), M("Costa Rica", "CR"),
  M("Côte d'Ivoire", "CI", "Cote d'Ivoire", "Ivory Coast"), M("Croatia", "HR"), M("Cuba", "CU"), M("Cyprus", "CY"), M("Czechia", "CZ", "Czech Republic"),
  M("Democratic People's Republic of Korea", "KP", "DPRK", "North Korea"), M("Democratic Republic of the Congo", "CD", "DRC"), M("Denmark", "DK"), M("Djibouti", "DJ"), M("Dominica", "DM"),
  M("Dominican Republic", "DO"), M("Ecuador", "EC"), M("Egypt", "EG"), M("El Salvador", "SV"), M("Equatorial Guinea", "GQ"),
  M("Eritrea", "ER"), M("Estonia", "EE"), M("Eswatini", "SZ", "Swaziland"), M("Ethiopia", "ET"), M("Fiji", "FJ"),
  M("Finland", "FI"), M("France", "FR"), M("Gabon", "GA"), M("Gambia", "GM"), M("Georgia", "GE"),
  M("Germany", "DE"), M("Ghana", "GH"), M("Greece", "GR"), M("Grenada", "GD"), M("Guatemala", "GT"),
  M("Guinea", "GN"), M("Guinea-Bissau", "GW"), M("Guyana", "GY"), M("Haiti", "HT"), M("Honduras", "HN"),
  M("Hungary", "HU"), M("Iceland", "IS"), M("India", "IN"), M("Indonesia", "ID"), M("Iran", "IR", "Islamic Republic of Iran"),
  M("Iraq", "IQ"), M("Ireland", "IE"), M("Israel", "IL"), M("Italy", "IT"), M("Jamaica", "JM"),
  M("Japan", "JP"), M("Jordan", "JO"), M("Kazakhstan", "KZ"), M("Kenya", "KE"), M("Kiribati", "KI"),
  M("Kuwait", "KW"), M("Kyrgyzstan", "KG", "Kyrgyz Republic"), M("Lao People's Democratic Republic", "LA", "Laos"), M("Latvia", "LV"), M("Lebanon", "LB"),
  M("Lesotho", "LS"), M("Liberia", "LR"), M("Libya", "LY"), M("Liechtenstein", "LI"), M("Lithuania", "LT"),
  M("Luxembourg", "LU"), M("Madagascar", "MG"), M("Malawi", "MW"), M("Malaysia", "MY"), M("Maldives", "MV"),
  M("Mali", "ML"), M("Malta", "MT"), M("Marshall Islands", "MH"), M("Mauritania", "MR"), M("Mauritius", "MU"),
  M("Mexico", "MX"), M("Micronesia", "FM", "Federated States of Micronesia"), M("Monaco", "MC"), M("Mongolia", "MN"), M("Montenegro", "ME"),
  M("Morocco", "MA"), M("Mozambique", "MZ"), M("Myanmar", "MM", "Burma"), M("Namibia", "NA"), M("Nauru", "NR"),
  M("Nepal", "NP"), M("Netherlands", "NL", "Kingdom of the Netherlands", "Holland"), M("New Zealand", "NZ"), M("Nicaragua", "NI"), M("Niger", "NE"),
  M("Nigeria", "NG"), M("North Macedonia", "MK", "Macedonia"), M("Norway", "NO"), M("Oman", "OM"), M("Pakistan", "PK"),
  M("Palau", "PW"), M("Panama", "PA"), M("Papua New Guinea", "PG"), M("Paraguay", "PY"), M("Peru", "PE"),
  M("Philippines", "PH"), M("Poland", "PL"), M("Portugal", "PT"), M("Qatar", "QA"), M("Republic of Korea", "KR", "South Korea", "Korea"),
  M("Republic of Moldova", "MD", "Moldova"), M("Romania", "RO"), M("Russian Federation", "RU", "Russia"), M("Rwanda", "RW"), M("Saint Kitts and Nevis", "KN"),
  M("Saint Lucia", "LC"), M("Saint Vincent and the Grenadines", "VC"), M("Samoa", "WS"), M("San Marino", "SM"), M("Sao Tome and Principe", "ST"),
  M("Saudi Arabia", "SA", "KSA"), M("Senegal", "SN"), M("Serbia", "RS"), M("Seychelles", "SC"), M("Sierra Leone", "SL"),
  M("Singapore", "SG"), M("Slovakia", "SK"), M("Slovenia", "SI"), M("Solomon Islands", "SB"), M("Somalia", "SO"),
  M("South Africa", "ZA"), M("South Sudan", "SS"), M("Spain", "ES"), M("Sri Lanka", "LK"), M("Sudan", "SD"),
  M("Suriname", "SR"), M("Sweden", "SE"), M("Switzerland", "CH"), M("Syrian Arab Republic", "SY", "Syria"), M("Tajikistan", "TJ"),
  M("Thailand", "TH"), M("Timor-Leste", "TL", "East Timor"), M("Togo", "TG"), M("Tonga", "TO"), M("Trinidad and Tobago", "TT"),
  M("Tunisia", "TN"), M("Türkiye", "TR", "Turkiye", "Turkey"), M("Turkmenistan", "TM"), M("Tuvalu", "TV"), M("Uganda", "UG"),
  M("Ukraine", "UA"), M("United Arab Emirates", "AE", "UAE", "Emirates"), M("United Kingdom", "GB", "UK", "Great Britain", "Britain"),
  M("United Republic of Tanzania", "TZ", "Tanzania"), M("United States of America", "US", "USA", "United States", "America"),
  M("Uruguay", "UY"), M("Uzbekistan", "UZ"), M("Vanuatu", "VU"), M("Venezuela", "VE"), M("Viet Nam", "VN", "Vietnam"),
  M("Yemen", "YE"), M("Zambia", "ZM"), M("Zimbabwe", "ZW"),
];

export const UN_OBSERVERS: Nation[] = [
  { name: "Holy See", iso: "VA", aka: ["Vatican"], observer: true },
  { name: "State of Palestine", iso: "PS", aka: ["Palestine"], observer: true },
];

export const ALL_NATIONS: Nation[] = [...UN_MEMBERS, ...UN_OBSERVERS];

/** Не члены ООН, которые входят в региональные организации (Африканский союз). Флаг — своим рисунком в пульте. */
export const OTHER_NATIONS: Nation[] = [{ name: "Sahrawi Arab Democratic Republic", iso: "EH", aka: ["SADR", "Western Sahara"] }];

/** Постоянные члены Совета Безопасности. */
export const P5 = ["CN", "FR", "RU", "GB", "US"];

/** Европейский союз — 27 государств (с 2020 года, после выхода Великобритании). */
export const EU_MEMBERS = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
];

/** НАТО — 32 государства (последней вступила Швеция, март 2024). */
export const NATO_MEMBERS = [
  "AL", "BE", "BG", "CA", "HR", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IS", "IT", "LV", "LT", "LU", "ME", "NL",
  "MK", "NO", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "TR", "GB", "US",
];

/** Африканский союз — 55 членов: 54 африканских государства ООН и Сахарская Арабская Демократическая Республика. */
export const AU_MEMBERS = [
  "DZ", "AO", "BJ", "BW", "BF", "BI", "CV", "CM", "CF", "TD", "KM", "CG", "CD", "CI", "DJ", "EG", "GQ", "ER", "SZ", "ET",
  "GA", "GM", "GH", "GN", "GW", "KE", "LS", "LR", "LY", "MG", "MW", "ML", "MR", "MU", "MA", "MZ", "NA", "NE", "NG", "RW",
  "ST", "SN", "SC", "SL", "SO", "ZA", "SS", "SD", "TZ", "TG", "TN", "UG", "ZM", "ZW", "EH",
];

export type PresetId = "unsc" | "ga" | "eu" | "nato" | "au";
export interface Preset {
  id: PresetId;
  /** Как называют комитет на конференциях. */
  committee: string;
  label: string;
  hint: string;
  isos: string[];
  /** Сколько членов чеир выбирает сам (10 непостоянных членов СБ). */
  pick?: number;
  /** Правила Совета Безопасности: 9 голосов из 15, вето постоянных членов. */
  council?: boolean;
}

export const PRESETS: Preset[] = [
  { id: "unsc", committee: "Security Council", label: "Совет Безопасности", hint: "P5 сразу, 10 непостоянных — выберите сами", isos: P5, pick: 10, council: true },
  { id: "ga", committee: "General Assembly", label: "Генеральная Ассамблея", hint: "все 193 члена ООН", isos: UN_MEMBERS.map((n) => n.iso) },
  { id: "eu", committee: "European Council", label: "Евросоюз", hint: "27 государств", isos: EU_MEMBERS },
  { id: "nato", committee: "North Atlantic Council", label: "НАТО", hint: "32 государства", isos: NATO_MEMBERS },
  { id: "au", committee: "African Union", label: "Африканский союз", hint: "55 членов", isos: AU_MEMBERS },
];

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9а-яё]+/g, " ").trim();

const BY_NAME = new Map<string, Nation>();
for (const n of [...ALL_NATIONS, ...OTHER_NATIONS]) {
  BY_NAME.set(norm(n.name), n);
  for (const a of n.aka ?? []) BY_NAME.set(norm(a), n);
}
const BY_ISO = new Map([...ALL_NATIONS, ...OTHER_NATIONS].map((n) => [n.iso, n]));

/** Государство по названию, сокращению или коду ISO; нет — null (своя делегация: Hogwarts, ICJ-судья…). */
export function findNation(input: string): Nation | null {
  const t = input.trim();
  if (!t) return null;
  if (/^[A-Za-z]{2}$/.test(t)) {
    const byIso = BY_ISO.get(t.toUpperCase());
    if (byIso && t === t.toUpperCase()) return byIso;
  }
  return BY_NAME.get(norm(t)) ?? null;
}

export const nationByIso = (iso: string | null | undefined) => (iso ? BY_ISO.get(iso) ?? null : null);

/**
 * Поиск для подсказок: начало названия важнее вхождения; extra — названия на другом языке по ISO
 * (на клиенте — Intl.DisplayNames для русского: «Германия» находит Germany).
 */
export function searchNations(q: string, extra?: (iso: string) => string | null, limit = 8): Nation[] {
  const k = norm(q);
  if (!k) return [];
  const scored: { n: Nation; s: number }[] = [];
  for (const n of [...ALL_NATIONS, ...OTHER_NATIONS]) {
    const names = [n.name, ...(n.aka ?? []), extra?.(n.iso) ?? ""].filter(Boolean).map(norm);
    let s = 0;
    if (n.iso.toLowerCase() === k) s = 4;
    else if (names.some((x) => x === k)) s = 4;
    else if (names.some((x) => x.startsWith(k))) s = 3;
    else if (names.some((x) => x.split(" ").some((w) => w.startsWith(k)))) s = 2;
    else if (k.length >= 3 && names.some((x) => x.includes(k))) s = 1;
    if (s) scored.push({ n, s });
  }
  return scored.sort((a, b) => b.s - a.s || a.n.name.localeCompare(b.n.name)).slice(0, limit).map((x) => x.n);
}

/** Есть ли SVG-флаг в public/flags (скопированы для всех членов ООН и наблюдателей). */
const FLAG_ISOS = new Set([...UN_MEMBERS, ...UN_OBSERVERS].map((n) => n.iso));
export const hasFlag = (iso: string) => FLAG_ISOS.has(iso.toUpperCase());

/** Состав набора: государства по порядку набора (P5 — только постоянные члены). */
export function presetNations(id: PresetId): Nation[] {
  const p = PRESETS.find((x) => x.id === id);
  return p ? p.isos.map((iso) => BY_ISO.get(iso)).filter((n): n is Nation => Boolean(n)) : [];
}
