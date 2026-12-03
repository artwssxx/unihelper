// Коды стран для импорта: ISO 3166-1 alpha-3 → alpha-2 (OECD SDMX) и английское название → alpha-2 (Wikidata, CSV-наборы).
// Исторические и непризнанные образования («Russian Empire», «East Germany») не угадываем — null.

const ISO3 =
  "AFG:AF ALA:AX ALB:AL DZA:DZ ASM:AS AND:AD AGO:AO AIA:AI ATA:AQ ATG:AG ARG:AR ARM:AM ABW:AW AUS:AU AUT:AT AZE:AZ BHS:BS BHR:BH BGD:BD " +
  "BRB:BB BLR:BY BEL:BE BLZ:BZ BEN:BJ BMU:BM BTN:BT BOL:BO BES:BQ BIH:BA BWA:BW BVT:BV BRA:BR IOT:IO BRN:BN BGR:BG BFA:BF BDI:BI CPV:CV " +
  "KHM:KH CMR:CM CAN:CA CYM:KY CAF:CF TCD:TD CHL:CL CHN:CN CXR:CX CCK:CC COL:CO COM:KM COG:CG COD:CD COK:CK CRI:CR CIV:CI HRV:HR CUB:CU " +
  "CUW:CW CYP:CY CZE:CZ DNK:DK DJI:DJ DMA:DM DOM:DO ECU:EC EGY:EG SLV:SV GNQ:GQ ERI:ER EST:EE SWZ:SZ ETH:ET FLK:FK FRO:FO FJI:FJ FIN:FI " +
  "FRA:FR GUF:GF PYF:PF ATF:TF GAB:GA GMB:GM GEO:GE DEU:DE GHA:GH GIB:GI GRC:GR GRL:GL GRD:GD GLP:GP GUM:GU GTM:GT GGY:GG GIN:GN GNB:GW " +
  "GUY:GY HTI:HT HMD:HM VAT:VA HND:HN HKG:HK HUN:HU ISL:IS IND:IN IDN:ID IRN:IR IRQ:IQ IRL:IE IMN:IM ISR:IL ITA:IT JAM:JM JPN:JP JEY:JE " +
  "JOR:JO KAZ:KZ KEN:KE KIR:KI PRK:KP KOR:KR KWT:KW KGZ:KG LAO:LA LVA:LV LBN:LB LSO:LS LBR:LR LBY:LY LIE:LI LTU:LT LUX:LU MAC:MO MDG:MG " +
  "MWI:MW MYS:MY MDV:MV MLI:ML MLT:MT MHL:MH MTQ:MQ MRT:MR MUS:MU MYT:YT MEX:MX FSM:FM MDA:MD MCO:MC MNG:MN MNE:ME MSR:MS MAR:MA MOZ:MZ " +
  "MMR:MM NAM:NA NRU:NR NPL:NP NLD:NL NCL:NC NZL:NZ NIC:NI NER:NE NGA:NG NIU:NU NFK:NF MKD:MK MNP:MP NOR:NO OMN:OM PAK:PK PLW:PW PSE:PS " +
  "PAN:PA PNG:PG PRY:PY PER:PE PHL:PH PCN:PN POL:PL PRT:PT PRI:PR QAT:QA REU:RE ROU:RO RUS:RU RWA:RW BLM:BL SHN:SH KNA:KN LCA:LC MAF:MF " +
  "SPM:PM VCT:VC WSM:WS SMR:SM STP:ST SAU:SA SEN:SN SRB:RS SYC:SC SLE:SL SGP:SG SXM:SX SVK:SK SVN:SI SLB:SB SOM:SO ZAF:ZA SGS:GS SSD:SS " +
  "ESP:ES LKA:LK SDN:SD SUR:SR SJM:SJ SWE:SE CHE:CH SYR:SY TWN:TW TJK:TJ TZA:TZ THA:TH TLS:TL TGO:TG TKL:TK TON:TO TTO:TT TUN:TN TUR:TR " +
  "TKM:TM TCA:TC TUV:TV UGA:UG UKR:UA ARE:AE GBR:GB USA:US UMI:UM URY:UY UZB:UZ VUT:VU VEN:VE VNM:VN VGB:VG VIR:VI WLF:WF ESH:EH YEM:YE " +
  "ZMB:ZM ZWE:ZW XKX:XK";

export const ISO3_TO_ISO2: ReadonlyMap<string, string> = new Map(ISO3.split(" ").map((p) => p.split(":") as [string, string]));

/** «UZB» → «UZ»; агрегаты (OECD, EU25, G20) и неизвестные коды → null. */
export function iso2Of(iso3: string | null | undefined): string | null {
  return ISO3_TO_ISO2.get((iso3 ?? "").trim().toUpperCase()) ?? null;
}

/** Ключ названия страны: без диакритики, регистра, «the», «&» → «and», «St.» → «saint». */
export function countryKey(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\bst\.\s*/g, "saint ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the /, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Названия из Wikidata и наборов данных, которые расходятся с английскими названиями Intl (CLDR).
const ALIASES: Record<string, string> = {
  "people s republic of china": "CN", "republic of china": "TW", "czech republic": "CZ", "turkey": "TR", "turkiye": "TR",
  "palestine": "PS", "state of palestine": "PS", "kingdom of the netherlands": "NL", "netherlands": "NL", "ivory coast": "CI",
  "democratic republic of the congo": "CD", "republic of the congo": "CG", "myanmar": "MM", "burma": "MM",
  "kingdom of denmark": "DK", "gambia": "GM", "bahamas": "BS", "hong kong": "HK", "british hong kong": "HK", "macau": "MO", "macao": "MO",
  "federated states of micronesia": "FM", "micronesia": "FM", "east timor": "TL", "timor leste": "TL", "cape verde": "CV",
  "vatican city": "VA", "swaziland": "SZ", "eswatini": "SZ", "united states of america": "US", "united states": "US", "usa": "US",
  "united kingdom": "GB", "uk": "GB", "england": "GB", "scotland": "GB", "wales": "GB", "northern ireland": "GB",
  "republic of ireland": "IE", "south korea": "KR", "republic of korea": "KR", "north korea": "KP", "russia": "RU",
  "russian federation": "RU", "vietnam": "VN", "viet nam": "VN", "laos": "LA", "syria": "SY", "iran": "IR", "moldova": "MD",
  "bolivia": "BO", "venezuela": "VE", "tanzania": "TZ", "brunei": "BN", "north macedonia": "MK", "macedonia": "MK",
  "kosovo": "XK", "taiwan": "TW", "sao tome and principe": "ST",
};

let BY_NAME: Map<string, string> | null = null;
function byName(): Map<string, string> {
  if (BY_NAME) return BY_NAME;
  const m = new Map<string, string>();
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    for (const iso2 of ISO3_TO_ISO2.values()) {
      const n = dn.of(iso2);
      if (n && n !== iso2) m.set(countryKey(n), iso2);
    }
  } catch {
    // Без ICU остаются только псевдонимы.
  }
  for (const [k, v] of Object.entries(ALIASES)) m.set(k, v);
  BY_NAME = m;
  return m;
}

/** Английское название страны → ISO2 («People's Republic of China» → «CN»); непонятное → null. */
export function iso2FromName(name: string | null | undefined): string | null {
  if (!name?.trim()) return null;
  return byName().get(countryKey(name)) ?? null;
}
