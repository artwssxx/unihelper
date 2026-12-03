import { describe, expect, it } from "vitest";
import { etabTypeRu, exitYears, isParcoursupDuplicate, nameOverlap, onisepCost, onisepLevel, onisepMonths, onisepParents, onisepRow, psBachelorEntry, psSpecific } from "./onisep";

const base = {
  action_de_formation_af_identifiant_onisep: "AF.61953",
  formation_for_libelle: "diplôme d'ingénieur de l'École polytechnique (Institut polytechnique de Paris)",
  for_url_et_id_onisep: "https://www.onisep.fr/http/redirection/formation/slug/FOR.7615",
  for_indexation_domaine_web_onisep: "sciences/mathématiques| sciences/physique",
  for_type: "diplôme d'ingénieur",
  for_nature_du_certificat: "Titre habilité par la Commission des titres d'ingénieur (CTI)",
  for_niveau_de_sortie: "bac + 5",
  lieu_denseignement_ens_libelle: "École polytechnique",
  ens_url_et_id_onisep: "https://www.onisep.fr/http/redirection/etablissement/slug/ENS.1",
  ens_code_uai: "0911568k",
  ens_statut: "public",
  ens_commune: "Palaiseau",
  ens_site_web: "https://www.polytechnique.edu",
  af_duree_cycle_standard: "3 ans",
  af_modalites_scolarite: "temps plein, cours en présentiel",
  af_cout_scolarite: "",
  af_page_web: "https://www.polytechnique.edu/cycle-ingenieur",
};

describe("ONISEP: уровни и длительность", () => {
  it("bac+3 → бакалавриат, bac+5 → магистратура, Mastère spécialisé → другое; Parcoursup/Mon Master и краткие циклы — нет", () => {
    expect(onisepLevel("diplôme d'ingénieur", "bac + 5")).toBe("master");
    expect(onisepLevel("licence pro", "bac + 3")).toBe("bachelor");
    expect(onisepLevel("Master of Science", "bac + 5")).toBe("master");
    expect(onisepLevel("mastère spécialisé", "bac + 6")).toBe("other");
    expect(onisepLevel("licence", "bac + 3")).toBeNull();
    expect(onisepLevel("master", "bac + 5")).toBeNull();
    expect(onisepLevel("bachelor universitaire de technologie", "bac + 3")).toBeNull();
    expect(onisepLevel("brevet de technicien supérieur", "bac + 2")).toBeNull();
    expect(onisepLevel("diplôme national des métiers d'art et du design", "bac + 3")).toBeNull();
    expect(onisepLevel("diplôme d'État du paramédical", "bac + 3")).toBeNull();
    expect(onisepLevel("formation d'école spécialisée", "bac + 4")).toBeNull();
    expect(exitYears("bac + 9 et plus")).toBe(9);
    expect(onisepMonths("1 an")).toBe(12);
    expect(onisepMonths("5 ans")).toBe(60);
    expect(onisepMonths("")).toBeNull();
  });
});

describe("ONISEP: стоимость", () => {
  it("в год — только «par an» или цикл в один год; весь цикл — отдельно", () => {
    expect(onisepCost("29850 euros en 2026 (9950 euros par an)", 36)).toEqual({ annualMin: 9950, annualMax: 9950, nonEu: false, totalMin: 29850, totalMax: 29850, year: 2026 });
    expect(onisepCost("15500 euros en 2026", 24)).toMatchObject({ annualMin: null, annualMax: null, totalMax: 15500 });
    expect(onisepCost("16900 euros en 2026", 12)).toMatchObject({ annualMin: 16900, annualMax: 16900 });
    expect(onisepCost("29300 euros en 2026 (14300 euros en M1 et 15000 euros en M2)", 12)).toMatchObject({ annualMin: null });
    expect(onisepCost("de 10410 euros jusqu'à 19800 euros en 2026 (de 3470 à 6600 euros par an, selon les revenus)", 36)).toMatchObject({ annualMin: 3470, annualMax: 6600, totalMin: 10410, totalMax: 19800 });
  });

  it("сумма для ЕС не выдаётся за плату иностранцев; «hors UE» — берётся; ноль — не плата", () => {
    expect(onisepCost("1884 euros en 2026 (628 euros par an pour les étudiants UE et 3941 euros par an pour les étudiants hors UE, gratuit pour les boursiers)", 36)).toMatchObject({ annualMin: 3941, annualMax: 3941, nonEu: true });
    expect(onisepCost("1890 euros en 2026 (630 euros par an pour les étudiants UE)", 36)).toMatchObject({ annualMin: null });
    expect(onisepCost("0 euros en 2026", 12)).toMatchObject({ annualMin: null, totalMax: 0 });
    expect(onisepCost("1884 euros en 2026 (628 euros par an pour les étudiants européens. Droits différenciés pour les étudiants extracommunautaires : 11637 euros sur 3 ans)", 36)).toMatchObject({ annualMin: null, totalMax: 1884 });
    // Государственная школа: национальный тариф без суммы для студентов не из ЕС — не плата для иностранца.
    expect(onisepCost("1884 euros en 2026 (628 euros par an)", 36, true)).toMatchObject({ annualMin: null, totalMax: 1884 });
    expect(onisepCost("11850 euros en 2026 (3950 euros par an pour les étudiants hors UE)", 36, true)).toMatchObject({ annualMin: 3950, nonEu: true });
    expect(onisepCost("", 12)).toBeNull();
    expect(onisepCost("gratuit", 12)).toBeNull();
  });
});

describe("ONISEP: строка программы", () => {
  it("признанный диплом → catalog_programs: UAI, длительность, сертификация, вход после bac+N, fiche ONISEP", () => {
    const r = onisepRow(base)!;
    expect(r.instKey).toBe("0911568K");
    expect(r.host).toBe("polytechnique.edu");
    expect(r.row).toMatchObject({
      external_key: "onisep:AF.61953", source_id: "onisep", country_code: "FR", city: "Palaiseau", degree_level: "master", field: "sciences", duration_months: 36,
      name: "Diplôme d'ingénieur de l'École polytechnique (Institut polytechnique de Paris)", official_url: "https://www.polytechnique.edu/cycle-ingenieur", tuition_min: null,
    });
    expect(r.row.extra).toMatchObject({ onisep_formation: "FOR.7615", entry_after_bac: 2, public: true, certification_ru: "диплом инженера, аккредитован CTI" });
  });

  it("плата в год с пометкой; RNCP и сертификаты школ, нет UAI — не берём", () => {
    const r = onisepRow({ ...base, ens_statut: "privé", af_cout_scolarite: "31500 euros en 2026 (10500 euros par an)" })!;
    expect(r.row).toMatchObject({ tuition_min: 10500, tuition_max: 10500, currency: "EUR", tuition_note: "в год, по данным школы в ONISEP (2026)" });
    expect(r.row.extra).toMatchObject({ public: false, cost_total_max: 31500, cost_year: 2026 });
    expect(onisepRow({ ...base, for_nature_du_certificat: "Formation inscrite au RNCP" })).toBeNull();
    expect(onisepRow({ ...base, for_nature_du_certificat: "Certificat délivré par l'école" })).toBeNull();
    expect(onisepRow({ ...base, ens_code_uai: "" })).toBeNull();
    expect(onisepRow({ ...base, for_type: "master" })).toBeNull();
  });

  it("UFR/IUT → вуз по справочнику; тип места обучения по-русски", () => {
    const p = onisepParents([
      { code_uai: "0134231e", universite_de_rattachement_libelle_et_uai: "Aix-Marseille Université (0134009M)" },
      { code_uai: "0134009M", universite_de_rattachement_libelle_et_uai: "" },
    ]);
    expect(p.get("0134231E")).toBe("0134009M");
    expect(p.has("0134009M")).toBe(false);
    expect(etabTypeRu("école d'ingénieurs", "privé sous contrat")).toBe("Инженерная школа; статус — частное, по договору с государством");
    expect(etabTypeRu("CREPS", "public")).toBeNull();
  });
});

describe("ONISEP: дубли с Parcoursup", () => {
  const rec = (name: string, type = "diplôme d'école de commerce visé (bac + 3)") => ({ type, row: { degree_level: "bachelor" as const, name } });

  it("общая часть названия Parcoursup отрезается; 5-летние и DN MADE — не приём на бакалавриат", () => {
    expect(psSpecific("Formation des écoles de commerce et de management Bac + 3 - Bachelor in Management")).toBe("Bachelor in Management");
    expect(psSpecific("Formation Bac + 3")).toBe("");
    expect(psSpecific("Formation valant grade de licence - Bachelor of Science")).toBe("Bachelor of Science");
    expect(psBachelorEntry({ name: "Formation des écoles de commerce et de management Bac + 5 - Programme Grande école", type: "Ecole de Commerce" })).toBe(false);
    expect(psBachelorEntry({ name: "DN MADE - Objet", type: "Autre formation" })).toBe(false);
    expect(psBachelorEntry({ name: "Licence - Droit", type: "Licence" })).toBe(false);
    expect(nameOverlap("Bachelor en management (EDC)", "Bachelor de responsable en gestion et management des entreprises")).toBe(0.5);
  });

  it("бакалавр школы — дубль общей записи «Bac + 3» или похожего названия; другое название, магистратура и licence pro — нет", () => {
    const generic = [{ name: "Formation des écoles de commerce et de management Bac + 3", type: "Ecole de Commerce" }];
    const named = [{ name: "Formation des écoles de commerce et de management Bac + 3 - Bachelor en management du tourisme et de l'hôtellerie", type: "Ecole de Commerce" }];
    expect(isParcoursupDuplicate(rec("Diplôme supérieur en marketing, commerce et gestion (EGC Brive)"), generic)).toBe(true);
    expect(isParcoursupDuplicate(rec("Bachelor en management du tourisme et de l'hôtellerie", "formation d'école spécialisée"), named)).toBe(true);
    expect(isParcoursupDuplicate(rec("Diplôme d'études supérieures en communication multimédia"), named)).toBe(false);
    expect(isParcoursupDuplicate(rec("Licence pro mention commerce", "licence pro"), generic)).toBe(false);
    expect(isParcoursupDuplicate({ type: "diplôme d'école de commerce visé de niveau bac + 4 ou 5", row: { degree_level: "master", name: "Programme grande école" } }, generic)).toBe(false);
    expect(isParcoursupDuplicate(rec("Bachelor de Sciences-Po", "formation d'école spécialisée"), [{ name: "Sciences Po / Instituts d'études politiques - Sciences Humaines et Sociales - Campus de Paris", type: "Autre formation" }])).toBe(true);
    expect(isParcoursupDuplicate(rec("Bachelor in Management"), [])).toBe(false);
  });
});
