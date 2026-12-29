// College Scorecard (U.S. Department of Education, открытые данные): строка «Most-Recent-Cohorts-Institution» →
// статистика приёма и стоимость. Только действующие 4-летние вузы, не только дистанционные.
// Net price — для получателей федеральной помощи (граждане США), к иностранцам не относится: так и подписываем.

import { hostOf, int, num } from "./normalize";

export const SCORECARD_COLUMNS = [
  "UNITID", "OPEID", "INSTNM", "CITY", "STABBR", "INSTURL", "CONTROL", "PREDDEG", "HIGHDEG", "ICLEVEL", "CURROPER", "DISTANCEONLY",
  "ADM_RATE", "SATVR25", "SATVR75", "SATMT25", "SATMT75", "SAT_AVG", "ACTCM25", "ACTCM75", "UGDS", "UGDS_NRA",
  "COSTT4_A", "TUITIONFEE_IN", "TUITIONFEE_OUT", "NPT4_PUB", "NPT4_PRIV", "C150_4", "RET_FT4", "MD_EARN_WNE_P10", "STUFACR",
] as const;

export interface ScorecardRecord {
  unitid: string;
  opeid: string | null;
  name: string;
  city: string | null;
  state: string | null;
  website: string | null;
  host: string | null;
  control: "public" | "private_nonprofit" | "private_forprofit" | null;
  stats: {
    acceptance_rate: number | null;
    sat_25: number | null;
    sat_75: number | null;
    act_25: number | null;
    act_75: number | null;
    enrolled: number | null;
    extra: Record<string, number | string | boolean | null>;
  };
  costs: { cost_type: "tuition" | "total" | "net_price"; applicant_category: string; amount: number; note: string }[];
}

const CONTROL = { "1": "public", "2": "private_nonprofit", "3": "private_forprofit" } as const;

/** Сумма двух секций SAT (процентили секций) — приблизительная оценка процентиля суммы. */
const satSum = (a: number | null, b: number | null) => (a != null && b != null ? a + b : null);

export function scorecardRow(r: Record<string, string>): ScorecardRecord | null {
  if (r.CURROPER !== "1" || r.ICLEVEL !== "1" || r.DISTANCEONLY === "1" || !r.UNITID || !r.INSTNM) return null;
  const control = (CONTROL as Record<string, ScorecardRecord["control"]>)[r.CONTROL] ?? null;
  const website = r.INSTURL ? (/^https?:\/\//i.test(r.INSTURL) ? r.INSTURL : `https://${r.INSTURL}`) : null;
  const vr25 = int(r.SATVR25), vr75 = int(r.SATVR75), mt25 = int(r.SATMT25), mt75 = int(r.SATMT75);
  const rate = num(r.ADM_RATE);
  const costs: ScorecardRecord["costs"] = [];
  const out = int(r.TUITIONFEE_OUT);
  if (out != null) costs.push({ cost_type: "tuition", applicant_category: "out_of_state", amount: out, note: "обучение и сборы для студентов из других штатов; иностранцы обычно платят не меньше — сверить у вуза" });
  const total = int(r.COSTT4_A);
  if (total != null) costs.push({ cost_type: "total", applicant_category: control === "public" ? "in_state" : "all", amount: total, note: "средняя полная стоимость года (обучение, жильё, питание, книги)" + (control === "public" ? "; у государственных вузов — по ставке для жителей штата" : "") });
  const net = int(control === "public" ? r.NPT4_PUB : r.NPT4_PRIV);
  if (net != null) costs.push({ cost_type: "net_price", applicant_category: "us_federal_aid", amount: net, note: "средняя цена после помощи для получателей федеральной помощи (граждане США); к иностранцам не относится" });
  return {
    unitid: r.UNITID,
    opeid: r.OPEID && r.OPEID !== "NULL" ? r.OPEID : null,
    name: r.INSTNM.trim(),
    city: r.CITY || null,
    state: r.STABBR || null,
    website,
    host: hostOf(website),
    control,
    stats: {
      // 0 — не «никого не приняли», а пропуск в отчёте вуза (Alliant University): не показываем.
      acceptance_rate: rate != null && rate > 0 && rate <= 1 ? rate : null,
      sat_25: satSum(vr25, mt25),
      sat_75: satSum(vr75, mt75),
      act_25: int(r.ACTCM25),
      act_75: int(r.ACTCM75),
      enrolled: int(r.UGDS),
      extra: {
        sat_composite_approx: vr25 != null && mt25 != null,
        sat_rw_25: vr25, sat_rw_75: vr75, sat_math_25: mt25, sat_math_75: mt75,
        sat_avg: int(r.SAT_AVG),
        intl_share: num(r.UGDS_NRA),
        completion_150: num(r.C150_4),
        retention: num(r.RET_FT4),
        median_earnings_10y: int(r.MD_EARN_WNE_P10),
        student_faculty_ratio: num(r.STUFACR),
        tuition_in_state: int(r.TUITIONFEE_IN),
        control,
        state: r.STABBR || null,
      },
    },
    costs,
  };
}
