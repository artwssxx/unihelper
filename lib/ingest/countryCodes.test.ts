import { describe, expect, it } from "vitest";
import { ALL_COUNTRIES } from "@/lib/countries";
import { ISO3_TO_ISO2, iso2FromName, iso2Of } from "./countryCodes";

describe("коды стран", () => {
  it("ISO3 → ISO2, агрегаты OECD — null", () => {
    expect(iso2Of("UZB")).toBe("UZ");
    expect(iso2Of("gbr")).toBe("GB");
    expect(iso2Of("KOR")).toBe("KR");
    expect(iso2Of("OECD")).toBeNull();
    expect(iso2Of("EU25")).toBeNull();
    expect(iso2Of("")).toBeNull();
  });

  it("таблица ISO3 без повторов и покрывает все страны сайта", () => {
    const values = [...ISO3_TO_ISO2.values()];
    expect(new Set(values).size).toBe(values.length);
    for (const c of ALL_COUNTRIES) expect(values).toContain(c);
  });

  it("английские названия и названия Wikidata → ISO2", () => {
    expect(iso2FromName("People's Republic of China")).toBe("CN");
    expect(iso2FromName("Czech Republic")).toBe("CZ");
    expect(iso2FromName("Turkey")).toBe("TR");
    expect(iso2FromName("Ivory Coast")).toBe("CI");
    expect(iso2FromName("United States")).toBe("US");
    expect(iso2FromName("Uzbekistan")).toBe("UZ");
    expect(iso2FromName("Trinidad and Tobago")).toBe("TT");
    expect(iso2FromName("Saint Kitts and Nevis")).toBe("KN");
    expect(iso2FromName("The Gambia")).toBe("GM");
    expect(iso2FromName("Democratic Republic of the Congo")).toBe("CD");
    expect(iso2FromName("Russian Empire")).toBeNull();
    expect(iso2FromName("")).toBeNull();
  });
});
