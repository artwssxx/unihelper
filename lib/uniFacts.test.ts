import { describe, expect, it } from "vitest";
import { altNameOf, hasFacts, lookupBases, nameVariants, namesRelated, pickInstitution, scorecardRecord, withOfficialFacts, type InstCandidate, type UniFacts } from "./uniFacts";
import type { Program } from "./types";

const inst = (id: string, name: string, domains: string[], country = "US", parent_ror: string | null = null) => ({ id, name, domains, country_code: country, parent_ror });

describe("факты о вузе для списка «Все вузы мира»", () => {
  it("находит запись каталога по сайту: основной кампус раньше филиала", () => {
    const c = [inst("b", "Arizona State University Polytechnic", ["asu.edu"], "US", "ror-a"), inst("a", "Arizona State University", ["asu.edu"])];
    expect(pickInstitution({ name: "Arizona State University", country: "US", web: "http://www.asu.edu/" }, c)?.id).toBe("a");
    expect(pickInstitution({ name: "ASU", country: "US", web: "https://asu.edu" }, c)?.id).toBe("a");
  });

  it("общий домен и название — только вместе; другая страна не подходит", () => {
    const c = [inst("x", "Massachusetts Institute of Technology", ["mit.edu"]), inst("y", "Some Other Institute", ["other.edu"], "GB")];
    expect(pickInstitution({ name: "Massachusetts Institute of Technology", country: "US", web: "http://web.mit.edu/" }, c)?.id).toBe("x");
    expect(pickInstitution({ name: "MIT Sloan", country: "US", web: "http://sloan.mit.edu/" }, c)).toBeNull();
    expect(pickInstitution({ name: "Some Other Institute", country: "US", web: "http://other.edu" }, c)).toBeNull();
  });

  it("без сайта — по точному названию в стране", () => {
    const c = [inst("k", "Korea Advanced Institute of Science and Technology", ["kaist.ac.kr"], "KR")];
    expect(pickInstitution({ name: "Korea Advanced Institute of Science & Technology", country: "KR", web: null }, c)?.id).toBe("k");
  });

  it("общий домен без совпадения названия — только для главного сайта и одной основной записи", () => {
    const seoul = [{ ...inst("s", "University of Seoul", ["english.uos.ac.kr"], "KR"), base_domains: ["uos.ac.kr"] }];
    expect(pickInstitution({ name: "Seoul City University", country: "KR", web: "http://www.uos.ac.kr/" }, seoul)?.id).toBe("s");
    // Сайт факультета — не главный домен: чужую статистику не подставляем.
    const harvard = [{ ...inst("h", "Harvard University", ["harvard.edu"]), base_domains: ["harvard.edu"] }];
    expect(pickInstitution({ name: "Harvard Medical School", country: "US", web: "https://hms.harvard.edu" }, harvard)).toBeNull();
    // Несколько вузов на одном домене города — не угадываем.
    const lodz = [
      { ...inst("a", "University of Lodz", ["uni.lodz.pl"], "PL"), base_domains: ["lodz.pl"] },
      { ...inst("b", "Lodz University of Technology", ["p.lodz.pl"], "PL"), base_domains: ["lodz.pl"] },
    ];
    expect(pickInstitution({ name: "Lodz Film School", country: "PL", web: "http://lodz.pl" }, lodz)).toBeNull();
  });

  it("ключи поиска и другое название", () => {
    expect(lookupBases(["http://www.cs.ox.ac.uk/", null, "https://web.mit.edu", "http://ox.ac.uk"]).sort()).toEqual(["mit.edu", "ox.ac.uk"]);
    expect(altNameOf("Albert-Ludwigs-Universität Freiburg", "University of Freiburg")).toBe("University of Freiburg");
    expect(altNameOf("Seoul National University", "Seoul National University")).toBeNull();
    expect(altNameOf("The University of Tokyo", "University of Tokyo")).toBeNull();
  });

  it("официальные цифры США заменяют черновик ИИ, стоимость не занижается", () => {
    const p = { city: "", acceptanceRate: 0.2, typical: { gpa100: 95, ielts: 7, sat: 1450 }, tuitionUsd: 15000 } as unknown as Program;
    const f: UniFacts = {
      instId: "x", programs: 40, altName: null, city: "Cambridge", founded: 1861, acronym: "MIT", ai: null,
      us: { acceptance: 0.0455, sat25: 1520, sat75: 1580, undergrads: 4500, intlShare: 0.1, tuition: 61990, total: 85000, control: "private_nonprofit", release: "2026-11-02" },
    };
    const r = withOfficialFacts(p, f);
    expect(r.acceptanceRate).toBe(0.0455);
    expect(r.typical.sat).toBe(1550);
    expect(r.typical.gpa100).toBe(95);
    expect(r.tuitionUsd).toBe(61990);
    expect(r.city).toBe("Cambridge");
    expect(withOfficialFacts(p, { ...f, us: { ...f.us!, tuition: 9000 } }).tuitionUsd).toBe(15000);
    expect(withOfficialFacts(p, null)).toBe(p);
    expect(hasFacts(null)).toBe(false);
    expect(hasFacts({ ...f, us: null })).toBe(true);
  });
});

// Реальные записи каталога (декабрь 2026): ROR + College Scorecard; size — студенты бакалавриата, null — без цифр Scorecard.
type C = InstCandidate & { size?: number | null; data?: boolean };
const rec = (id: string, name: string, domains: string[], o: Partial<C> = {}): C => ({
  id, name, domains, base_domains: [...new Set(domains.map((d) => d.split(".").slice(-2).join(".")))], country_code: "US", parent_ror: null, ...o,
});
const hasData = (c: C) => Boolean(c.data ?? c.size != null);
const size = (c: C) => c.size ?? null;
const pick = (name: string, web: string | null, cands: C[]) => pickInstitution({ name, country: "US", web }, cands, hasData, size);
const usRecord = (name: string, web: string | null, cands: C[]) => {
  const hit = { name, country: "US", web };
  return scorecardRecord(hit, pickInstitution(hit, cands, hasData, size), cands, hasData, size);
};

describe("связка вузов США с College Scorecard", () => {
  it("Purdue: главный кампус Scorecard, а не система ROR без цифр", () => {
    const purdue = [
      rec("ind", "Purdue University in Indianapolis", ["purdue.edu"], { parent_ror: "sys" }),
      rec("wl", "Purdue University West Lafayette", ["purdue.edu"], { parent_ror: "sys" }),
      rec("sys", "Purdue University System", ["purdue.edu"]),
      rec("main", "Purdue University-Main Campus", ["purdue.edu"], { size: 44503 }),
      rec("and", "Purdue University - Purdue Polytechnic Anderson", ["polytechnic.purdue.edu"]),
    ];
    expect(pick("Purdue University", "http://www.purdue.edu/", purdue)?.id).toBe("main");
    expect(usRecord("Purdue University", "http://www.purdue.edu/", purdue)?.id).toBe("main");
  });

  it("University of Michigan - Ann Arbor: запись ROR вуза, а не центры на поддоменах", () => {
    const umich = [
      rec("mitre", "Michigan Institute for Teaching and Research in Economics", ["lsa.umich.edu"]),
      rec("um", "University of Michigan", ["umich.edu"], { size: 34177 }),
      rec("src", "Survey Research Center", ["src.isr.umich.edu"], { parent_ror: "x" }),
    ];
    expect(pick("University of Michigan - Ann Arbor", "http://www.umich.edu/", umich)?.id).toBe("um");
  });

  it("на общем домене — самое похожее название: Miami University, а не кампус Hamilton; UMass Amherst, а не центр", () => {
    const miami = [
      rec("mu", "Miami University", ["miamioh.edu"], { parent_ror: "sys", size: 16656 }),
      rec("ham", "Miami University-Hamilton", ["miamioh.edu"], { size: 2043 }),
      rec("mid", "Miami University-Middletown", ["miamioh.edu"], { size: 837 }),
    ];
    expect(pick("Miami University of Ohio", "http://www.miamioh.edu/", miami)?.id).toBe("mu");
    const umass = [
      rec("cafe", "Center for Agriculture, Food, and the Environment", ["umass.edu"]),
      rec("ua", "University of Massachusetts Amherst", ["umass.edu"], { parent_ror: "sys", size: 23671 }),
    ];
    expect(pick("University of Massachusetts at Amherst", "http://www.umass.edu/", umass)?.id).toBe("ua");
    const utrgv = [
      rec("rail", "University Transportation Center for Railway Safety", ["utrgv.edu"]),
      rec("rgv", "The University of Texas Rio Grande Valley", ["utrgv.edu"], { parent_ror: "ut", size: 28666 }),
    ];
    expect(pick("The University of Texas at Rio Grande Valley", "https://www.utrgv.edu/", utrgv)?.id).toBe("rgv");
  });

  it("чужой вуз на устаревшем домене справочника не подставляем: Central Methodist ≠ Claremont McKenna", () => {
    const cmc = rec("cmc", "Claremont McKenna College", ["cmc.edu"], { parent_ror: "cc", size: 1388, aliases: ["CMC"] });
    const cmu = rec("cmu", "Central Methodist University", ["centralmethodist.edu"], { size: 2092, aliases: ["Central Methodist College"] });
    expect(pick("Central Methodist College", "http://www.cmc.edu/", [cmc])).toBeNull();
    expect(pick("Central Methodist College", "http://www.cmc.edu/", [cmc, cmu])?.id).toBe("cmu");
    // Сайт в справочнике — поддомен; запись домена с более полным названием.
    const olin = rec("olin", "Franklin W. Olin College of Engineering", ["olin.edu"], { size: 377 });
    expect(pick("Olin College of Engineering", "http://www.students.olin.edu/", [olin])?.id).toBe("olin");
    expect(pick("University of Pittsburgh-Titusville", "http://www.upt.pitt.edu/", [rec("pitt", "University of Pittsburgh", ["pitt.edu"], { size: 20370 })])).toBeNull();
    // Вне США названия бывают на разных языках — по словам не отсекаем.
    expect(pickInstitution({ name: "Universität Wien", country: "AT", web: "https://www.univie.ac.at/" }, [{ ...rec("w", "University of Vienna", ["univie.ac.at"]), country_code: "AT" }])?.id).toBe("w");
  });

  it("сокращение и прежнее название из реестра: MIT с сайтом приёмной комиссии; своё название важнее чужого прежнего", () => {
    const mit = rec("mit", "Massachusetts Institute of Technology", ["mit.edu", "web.mit.edu"], { size: 4535, aliases: ["MIT"] });
    expect(pick("MIT", "https://mitadmissions.org", [mit])?.id).toBe("mit");
    const phillips = [rec("tc", "Texas College", ["texascollege.edu"], { size: 614, aliases: ["Phillips University"] }), rec("pu", "Phillips University", ["pulf.org"])];
    expect(pick("Phillips University", "http://www.phillips.edu/", phillips)?.id).toBe("pu");
  });

  it("цифры главного кампуса для вуза целиком: Rutgers → New Brunswick, South Carolina → Columbia, Indiana → Bloomington", () => {
    const rutgers = [
      rec("eohsi", "Environmental and Occupational Health Sciences Institute", ["eohsi.rutgers.edu"]),
      rec("ru", "Rutgers, The State University of New Jersey", ["rutgers.edu"]),
      rec("cam", "Rutgers University-Camden", ["camden.rutgers.edu"], { size: 3753 }),
      rec("nb", "Rutgers University-New Brunswick", ["newbrunswick.rutgers.edu"], { size: 37751 }),
      rec("nwk", "Rutgers University-Newark", ["newark.rutgers.edu"], { size: 7709 }),
    ];
    expect(pick("Rutgers University", "http://www.rutgers.edu/", rutgers)?.id).toBe("ru");
    expect(usRecord("Rutgers University", "http://www.rutgers.edu/", rutgers)?.id).toBe("nb");
    const usc = [
      rec("sys", "University of South Carolina System", ["sc.edu"]),
      rec("usc", "University of South Carolina", ["sc.edu"], { parent_ror: "sys" }),
      rec("col", "University of South Carolina-Columbia", ["sc.edu"], { size: 29820 }),
      rec("lan", "University of South Carolina Lancaster", ["usclancaster.sc.edu"]),
    ];
    expect(pick("University of South Carolina", "http://www.sc.edu/", usc)?.id).toBe("usc");
    expect(usRecord("University of South Carolina", "http://www.sc.edu/", usc)?.id).toBe("col");
    const iu = [
      rec("iu", "Indiana University", ["iu.edu"]),
      rec("blo", "Indiana University Bloomington", ["indiana.edu", "bloomington.iu.edu"], { parent_ror: "iu", size: 37806 }),
      rec("ind", "Indiana University Indianapolis", ["iupui.edu", "indianapolis.iu.edu"], { parent_ror: "iu", size: 13830 }),
      rec("nw", "Indiana University Northwest", ["northwest.iu.edu"], { parent_ror: "iu", size: 2661 }),
    ];
    expect(usRecord("Indiana University", "http://www.iu.edu/", iu)?.id).toBe("blo");
  });

  it("кампус не угадываем: у систем, при близких по размеру кампусах, дистанционное отделение не в счёт", () => {
    const alaska = [
      rec("sys", "University of Alaska System", ["alaska.edu"]),
      rec("uas", "University of Alaska Southeast", ["uas.alaska.edu"], { parent_ror: "sys", size: 907 }),
      rec("uaa", "University of Alaska Anchorage", ["uaa.alaska.edu"], { parent_ror: "sys", size: 7212 }),
    ];
    expect(usRecord("University of Alaska", "http://www.alaska.edu/", alaska)).toBeNull();
    // Университет Пуэрто-Рико: кампусы почти равны, Humacao выдавал себя за весь вуз.
    const upr = [
      rec("hum", "University of Puerto Rico-Humacao", ["upr.edu"], { size: 2529 }),
      rec("cay", "University of Puerto Rico at Cayey", ["cayey.upr.edu"], { size: 2069 }),
      rec("rcm", "University of Puerto Rico-Medical Sciences", ["rcm.upr.edu"], { size: 233 }),
    ];
    expect(pick("University of Puerto Rico", "http://www.upr.edu/", upr)).toBeNull();
    expect(usRecord("University of Puerto Rico", "http://www.upr.edu/", upr)).toBeNull();
    const erau = [
      rec("erau", "Embry–Riddle Aeronautical University", ["erau.edu"]),
      rec("ww", "Embry-Riddle Aeronautical University Worldwide & Online", ["worldwide.erau.edu"], { size: 9139 }),
      rec("pre", "Embry-Riddle Aeronautical University Prescott Arizona Campus", ["prescott.erau.edu"], { size: 3218 }),
      rec("db", "Embry-Riddle Aeronautical University Daytona Beach Florida Campus", ["daytonabeach.erau.edu"], { parent_ror: "x", size: 7860 }),
    ];
    expect(usRecord("Embry-Riddle Aeronautical University", "http://www.erau.edu/", erau)?.id).toBe("db");
  });

  it("дубль вуза: тот же вуз в ROR и в College Scorecard — на домене вуза или в том же городе", () => {
    const unca = [
      rec("ror", "University of North Carolina at Asheville", ["unca.edu"], { parent_ror: "unc" }),
      rec("sc", "University of North Carolina Asheville", ["new.unca.edu"], { size: 2910 }),
    ];
    expect(usRecord("University of North Carolina at Asheville", "http://www.unca.edu/", unca)?.id).toBe("sc");
    const brooklyn = [
      rec("ror", "Brooklyn College", ["brooklyn.cuny.edu"], { parent_ror: "cuny", city: "Brooklyn" }),
      rec("sc", "CUNY Brooklyn College", ["brooklyn.edu"], { size: 10543, city: "Brooklyn" }),
    ];
    expect(usRecord("CUNY Brooklyn College", "http://www.brooklyn.cuny.edu/", brooklyn)?.id).toBe("sc");
    // Одноимённый вуз в другом городе и на другом домене — не дубль.
    expect(usRecord("CUNY Brooklyn College", "http://www.brooklyn.cuny.edu/", [brooklyn[0], { ...brooklyn[1], city: "Bayamon" }])).toBeNull();
  });

  it("похожесть названий и варианты написания", () => {
    expect(namesRelated("Einsteinmed", "Albert Einstein College of Medicine")).toBe(true);
    expect(namesRelated("LaSalle University", "La Salle University")).toBe(true);
    expect(namesRelated("Bismark State College", "Bismarck State College")).toBe(true);
    expect(namesRelated("ASU", "Arizona State University")).toBe(true);
    expect(namesRelated("St. Joseph College (CT)", "St. John's College")).toBe(false);
    expect(namesRelated("Spelman College", "Atlantic Union College")).toBe(false);
    expect(nameVariants("Emory & Henry College")).toContain("Emory and Henry College");
    expect(nameVariants("University of Wisconsin - Madison")).toEqual(expect.arrayContaining(["University of Wisconsin-Madison", "University of Wisconsin–Madison", "University of Wisconsin, Madison"]));
    expect(nameVariants("University of Colorado at Denver")).toContain("University of Colorado Denver");
    expect(nameVariants("Saint Louis University")).toContain("St. Louis University");
    expect(nameVariants("Ohio State University")).toContain("The Ohio State University");
    expect(nameVariants("x".repeat(3) + " & y - z at w").length).toBeLessThanOrEqual(12);
  });
});

