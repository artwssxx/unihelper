import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { baseDomain, buildUniReqIndex, countryUniList, findUniReqs, formatUniReqs, isOfficialSource, reqProblems, type UniReq } from "./uniRequirements";

const fact = (key: string, field: UniReq["facts"][number]["field"], text: string, url: string) => ({
  id: `${key}-${field}`,
  field,
  text,
  source_url: url,
  excerpt: "A verbatim quote from the official page.",
  as_of: "2026-12-30",
});

const SAMPLE: UniReq[] = [
  {
    key: "fr-sciences-po",
    name: "Sciences Po",
    aliases: ["Sciences-Po", "Science Po", "Сьянс По", "Сайнс По", "Institut d'études politiques de Paris"],
    country: "FR",
    city: "Париж",
    site: "https://www.sciencespo.fr",
    facts: [fact("fr-sciences-po", "english", "Для программ на английском нужен сертификат.", "https://www.sciencespo.fr/admissions/en/undergraduate"), fact("fr-sciences-po", "apply", "Заявка на сайте вуза.", "https://www.sciencespo.fr/admissions/en/")],
  },
  {
    key: "fr-sorbonne",
    name: "Sorbonne Université",
    aliases: ["Sorbonne University", "Сорбонна", "Sorbonna"],
    country: "FR",
    site: "https://www.sorbonne-universite.fr",
    facts: [fact("fr-sorbonne", "apply", "Через Études en France.", "https://www.campusfrance.org/en")],
  },
  {
    key: "us-mit",
    name: "Massachusetts Institute of Technology",
    aliases: ["MIT", "Массачусетский технологический институт", "МИТ"],
    country: "US",
    site: "https://www.mit.edu",
    domains: ["mitadmissions.org"],
    facts: [fact("us-mit", "tests", "SAT или ACT обязателен.", "https://mitadmissions.org/apply/firstyear/tests-scores/")],
  },
  {
    key: "de-tum",
    name: "Technical University of Munich",
    aliases: ["TUM", "Technische Universität München", "TU München", "Мюнхенский технический университет"],
    country: "DE",
    site: "https://www.tum.de",
    facts: [fact("de-tum", "cost", "Плата для студентов не из ЕС.", "https://www.tum.de/en/studies/fees")],
  },
  {
    key: "de-lmu",
    name: "LMU Munich",
    aliases: ["Ludwig Maximilian University of Munich", "University of Munich", "Мюнхенский университет"],
    country: "DE",
    site: "https://www.lmu.de",
    facts: [fact("de-lmu", "language", "Нужен немецкий C1.", "https://www.lmu.de/en/study/")],
  },
];

describe("uniRequirements: поиск вузов в вопросе", () => {
  const idx = buildUniReqIndex(SAMPLE);
  const keys = (t: string) => findUniReqs(idx, t).map((u) => u.key);

  it("находит вуз с опечаткой и по-русски с окончанием", () => {
    expect(keys("какие у меня шансы поступить в Science Po на IR")).toEqual(["fr-sciences-po"]);
    expect(keys("хочу в Сорбонну на право")).toEqual(["fr-sorbonne"]);
    expect(keys("Sorbonnaga qanday kirish mumkin?")).toEqual(["fr-sorbonne"]);
  });

  it("короткое сокращение — только заглавными", () => {
    expect(keys("What SAT score for MIT?")).toEqual(["us-mit"]);
    expect(keys("ich gehe mit freunden")).toEqual([]);
    expect(keys("MITga topshirsam bo'ladimi")).toEqual(["us-mit"]);
  });

  it("название-слово (Brown, Columbia) — только с заглавной и не «British Columbia»", () => {
    const idx2 = buildUniReqIndex([
      ...SAMPLE,
      { key: "us-brown", name: "Brown University", aliases: ["Brown", "Университет Брауна"], country: "US", site: "https://www.brown.edu", facts: [] },
      { key: "us-columbia", name: "Columbia University", aliases: ["Columbia"], country: "US", site: "https://www.columbia.edu", facts: [] },
      { key: "ca-ubc", name: "University of British Columbia", aliases: ["UBC"], country: "CA", site: "https://www.ubc.ca", facts: [] },
    ]);
    const k = (t: string) => findUniReqs(idx2, t).map((u) => u.key);
    expect(k("Brown или Columbia?")).toEqual(["us-brown", "us-columbia"]);
    expect(k("a brown fox and rice")).toEqual([]);
    expect(k("I live in British Columbia")).toEqual([]);
    expect(k("University of British Columbia requirements")).toEqual(["ca-ubc"]);
    expect(k("Browndagi talablar")).toEqual(["us-brown"]);
  });

  it("длинное название не путается с вложенным коротким", () => {
    expect(keys("Technical University of Munich или LMU Munich?")).toEqual(["de-tum", "de-lmu"]);
    expect(keys("поступить в Мюнхенский технический университет")).toEqual(["de-tum"]);
    expect(keys("учиться в Мюнхенском техническом университете")).toEqual(["de-tum"]);
  });

  it("порядок — как в вопросе, без повторов", () => {
    expect(keys("Сорбонна или Sciences Po? А может Сорбонну всё же")).toEqual(["fr-sorbonne", "fr-sciences-po"]);
  });

  it("блок для промпта: факты, ссылки и чего нет в базе", () => {
    const text = formatUniReqs([SAMPLE[0]], (c) => (c === "FR" ? "Франция" : c));
    expect(text).toContain("Sciences Po — Франция, Париж");
    expect(text).toContain("Как подать: Заявка на сайте вуза.");
    expect(text).toContain("[источник: https://www.sciencespo.fr/admissions/en/undergraduate]");
    expect(text.indexOf("Как подать")).toBeLessThan(text.indexOf("Английский"));
    expect(text).toMatch(/Нет в базе: .*тесты/);
  });

  it("под вопрос о стоимости в блок попадают стоимость и гранты, даже если места мало", () => {
    const long = (k: string, field: UniReq["facts"][number]["field"]) => ({ ...fact("fr-x", field, `${k} `.repeat(200), "https://x.fr/a"), id: `fr-x-${field}` });
    const uni: UniReq = { key: "fr-x", name: "X", aliases: [], country: "FR", site: "https://x.fr", facts: [long("a", "apply"), long("d", "deadline"), long("s", "school"), long("e", "english"), long("c", "cost"), long("g", "aid")] };
    const text = formatUniReqs([uni], (c) => c, 1400, "сколько стоит учёба и есть ли гранты?");
    expect(text).toContain("Стоимость:");
    expect(text).toContain("Гранты и финпомощь:");
    expect(text).toMatch(/Ещё в базе \(не вошло сюда\): .*английский/);
    expect(text).toMatch(/Нет в базе: тесты/);
  });

  it("список вузов страны", () => {
    expect(countryUniList(idx, "DE")).toMatch(/Technical University of Munich — Стоимость/);
  });
});

describe("uniRequirements: официальные источники", () => {
  it("домен вуза, его поддомены и национальные порталы", () => {
    expect(baseDomain("https://admissions.cam.ac.uk/x")).toBe("cam.ac.uk");
    expect(baseDomain("www.tum.de")).toBe("tum.de");
    expect(isOfficialSource(SAMPLE[2], "https://mitadmissions.org/apply/")).toBe(true);
    expect(isOfficialSource(SAMPLE[3], "https://www.tum.de/en/studies")).toBe(true);
    expect(isOfficialSource(SAMPLE[3], "https://www.uni-assist.de/en/")).toBe(true);
    expect(isOfficialSource(SAMPLE[3], "https://www.topuniversities.com/universities/tum")).toBe(false);
    expect(isOfficialSource(SAMPLE[3], "https://tum.de.example.com/")).toBe(false);
  });
});

// Данные: data/knowledge/unis/<страна>.json. UNI_FILE=de — проверить один файл (сборщики).
describe("uniRequirements: файлы данных", () => {
  const dir = path.join(process.cwd(), "data/knowledge/unis");
  const only = process.env.UNI_FILE?.toLowerCase();
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && (!only || f === `${only}.json`));
  const all: UniReq[] = [];

  for (const f of files) {
    it(`${f}: формат, официальные источники`, () => {
      const list = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as UniReq[];
      expect(Array.isArray(list)).toBe(true);
      const problems = list.flatMap((u) => reqProblems(u, f.replace(".json", "").toUpperCase()));
      expect(problems, `problems:\n${problems.join("\n")}`).toEqual([]);
      all.push(...list);
    });
  }

  it("ключи вузов и id фактов уникальны, названия не пересекаются", () => {
    const keys = all.map((u) => u.key);
    expect(keys.length - new Set(keys).size).toBe(0);
    const ids = all.flatMap((u) => u.facts.map((x) => x.id));
    const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    expect(dup).toEqual([]);
    // Каждый вуз находится по своему названию, и именно он.
    const idx = buildUniReqIndex(all);
    const wrong = all.filter((u) => findUniReqs(idx, `Хочу поступить в ${u.name}`, 1)[0]?.key !== u.key).map((u) => u.key);
    expect(wrong, `не находятся по названию: ${wrong.join(", ")}`).toEqual([]);
  });
});
