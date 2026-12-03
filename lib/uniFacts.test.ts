import { describe, expect, it } from "vitest";
import { altNameOf, hasFacts, lookupBases, pickInstitution, withOfficialFacts, type UniFacts } from "./uniFacts";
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
