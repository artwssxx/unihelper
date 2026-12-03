import { describe, expect, it } from "vitest";
import { cricosCourse, cricosLevel, cricosProvider, fosRow, frCityOf, frRorIndex, money, monMasterRows, parcoursupRow } from "./programs";

describe("национальные базы программ", () => {
  it("Parcoursup: бакалавриат и инженерные школы берём, BTS — нет; доля принятых 0–100", () => {
    const base = { cod_aff_form: "12345", cod_uai: "0755976n", g_ea_lib_vx: "Université Paris Cité", ville_etab: "Paris", lib_for_voe_ins: "Licence - Mathématiques", fili: "Licence", form_lib_voe_acc: "Licence - Sciences - technologies - santé", session: "2025", select_form: "formation non sélective", contrat_etab: "Public", capa_fin: 200, voe_tot: 3100, prop_tot: 900, acc_tot: 210, taux_acces_ens: 63, lien_form_psup: "https://dossierappel.parcoursup.fr/Candidats/public/fiches/afficherFicheFormation?g_ta_cod=12345" };
    const r = parcoursupRow(base)!;
    expect(r.instKey).toBe("0755976N");
    expect(r.row.external_key).toBe("parcoursup:12345");
    expect(r.row.degree_level).toBe("bachelor");
    expect(r.row.academic_year).toBe("2025/26");
    expect(r.row.extra).toMatchObject({ access_rate: 63, capacity: 200, applications: 3100, public: true, selective: false });
    expect(parcoursupRow({ ...base, fili: "BTS" })).toBeNull();
    expect(parcoursupRow({ ...base, fili: "Autre formation", lib_for_voe_ins: "Diplôme de comptabilité" })).toBeNull();
    expect(parcoursupRow({ ...base, fili: "Autre formation", lib_for_voe_ins: "Bachelor en management" })?.row.degree_level).toBe("bachelor");
    expect(parcoursupRow({ ...base, taux_acces_ens: 140 })?.row.extra.access_rate).toBeNull();
  });

  it("Mon Master: самая свежая сессия парcours, город из места обучения", () => {
    const rows = monMasterRows([
      { session: "2024", inmp: "A-1", eta_uai: "0755976N", eta_nom: "Université Paris Cité", mention: "PHYSIQUE", parcours: "Physique fondamentale", lieux: "UFR Physique - PARIS (75)", col: 40 },
      { session: "2026", inmp: "A-1", eta_uai: "0755976N", eta_nom: "Université Paris Cité", mention: "PHYSIQUE", parcours: "Physique fondamentale", lieux: "UFR Physique - PARIS (75)", col: 53, n_can_pp: 466, n_prop_total: 120 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].row.name).toBe("Master Physique — Physique fondamentale");
    expect(rows[0].row.extra).toMatchObject({ session: "2026", capacity: 53, candidates: 466, offers: 120 });
    expect(rows[0].row.city).toBe("Paris");
    expect(frCityOf("Campus - SAINT-ÉTIENNE (42),Autre - LYON (69)")).toBe("Saint-Étienne");
  });

  it("справочник вузов Франции: UAI, прежние UAI и Paysage → ROR", () => {
    const idx = frRorIndex([{ uai: "0840685N", anciens_codes_uai: ["0840001A"], identifiant_ror: ["00mfpxb84"], etablissement_id_paysage: "vxHYt" }, { uai: "X", identifiant_ror: null }]);
    expect(idx.byUai.get("0840685N")).toBe("00mfpxb84");
    expect(idx.byUai.get("0840001A")).toBe("00mfpxb84");
    expect(idx.byPaysage.get("vxHYt")).toBe("00mfpxb84");
    expect(idx.byUai.has("X")).toBe(false);
  });

  it("CRICOS: уровни, стоимость за курс и в год, просроченные курсы и VET — не берём", () => {
    expect(cricosLevel("Bachelor Honours Degree", "No")).toBe("bachelor");
    expect(cricosLevel("Masters Degree (Coursework)", "No")).toBe("master");
    expect(cricosLevel("Non AQF Award", "Yes")).toBe("foundation");
    expect(cricosLevel("Certificate IV", "No")).toBeNull();
    expect(money("$13,300.00")).toBe(13300);
    const prov = cricosProvider({ "CRICOS Provider Code": "00002J", "Trading Name": "Macquarie University", "Institution Name": "Macquarie University (Macquarie)", "Institution Type": "Government", "Institution Capacity": "15,000", Website: "www.mq.edu.au" })!;
    expect(prov).toMatchObject({ name: "Macquarie University", host: "mq.edu.au", capacity: 15000 });
    const course = { "CRICOS Course Code": "012345A", "Course Name": "Bachelor of Computer Science", "Course Level": "Bachelor Degree", "Foundation Studies": "No", "Duration (Weeks)": "156", "Tuition Fee": "$150,000.00", "Non Tuition Fee": "$0.00", "Estimated Total Course Cost": "$150,000.00", "Course Language": "English", "Field of Education 1 Narrow Field": "0201 - Computer Science", Expired: "No" };
    const r = cricosCourse(course, prov, "Sydney")!;
    expect(r.row).toMatchObject({ external_key: "cricos:012345A", degree_level: "bachelor", tuition_min: 150000, currency: "AUD", duration_months: 36, languages: ["en"], field: "Computer Science", country_code: "AU" });
    expect(r.row.extra.annual_tuition).toBe(50000);
    expect(cricosCourse({ ...course, Expired: "Yes" }, prov, null)).toBeNull();
    expect(cricosCourse({ ...course, "Course Level": "Certificate III" }, prov, null)).toBeNull();
    expect(cricosCourse(course, undefined, null)).toBeNull();
  });

  it("Scorecard по направлениям: только бакалавриат и не полностью дистанционный", () => {
    const r = { UNITID: "166683", INSTNM: "Massachusetts Institute of Technology", CIPCODE: "1107", CIPDESC: "Computer Science.", CREDLEV: "3", CREDDESC: "Bachelor's Degree", DISTANCE: "1", IPEDSCOUNT1: "PrivacySuppressed", IPEDSCOUNT2: "300", EARN_MDN_HI_1YR: "130000", DEBT_ALL_STGP_EVAL_MDN: "NULL" };
    const p = fosRow(r)!;
    expect(p.row).toMatchObject({ external_key: "scorecard_fos:166683:1107", name: "Computer Science", degree_level: "bachelor", field: "Информатика и IT" });
    expect(p.row.extra).toMatchObject({ graduates: 300, median_earnings_1y: 130000, median_debt: null });
    expect(fosRow({ ...r, CREDLEV: "5" })).toBeNull();
    expect(fosRow({ ...r, DISTANCE: "2" })).toBeNull();
  });
});
