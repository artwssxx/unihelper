import { describe, expect, it } from "vitest";
import { altNames, catalogueRange, decodeEntities, emDuration, emField, emRow, iso2, parseCatalogueCards, parseRss, projectOf, prpProject, rootSiteOf, tokenKey } from "./erasmusMundus";
import { normName } from "./normalize";

const card = (href: string, title: string, desc: string) => `<div class="contextual-region"><article
  class="ecl-card"

><div class="ecl-card__body"><div
  class="ecl-content-block ecl-card__content-block"
  data-ecl-content-block
><div class="ecl-content-block__title"><a
  href="${href}"
  class="ecl-link ecl-link--standalone ecl-link--icon"
   data-ecl-title-link
><span
      class="ecl-link__label">${title}</span><span class="wt-icon--external"></span></a></div><div class="ecl-content-block__description">${desc}</div></div></div></article></div>`;

const PAGE = `<button>Clear filters</button><h2>Projects (189)</h2><div>Showing results 20 to 40</div>
${card("https://www.quanteem.eu/", "Quantum Technologies and Engineering Erasmus Mundus Master Plus", '<p>QuanTEEM plus - Project overview<br /><a href="https://erasmus-plus.ec.europa.eu/projects/search/details/101325739">https://erasmus-plus.ec.europa.eu/…</a></p>')}
${card("https://www.cle.unibo.it/", "Cultures Littéraires Européennes - CLE", '<p>CLE - project overview<br /><a href="https://erasmus-plus.ec.europa.eu/projects/search/details/599186-EPP-1-2018-1-IT-EPPKA1-JMD-MOB">x</a></p>')}
${card("https://www.mamaself.eu/", "Master in Materials Science powEred by Large-Scale Facilities", '<p>MaMaSELF - project overview<br /><a href="https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/projects-details/43353764/101082454/ERASMUS2027">x</a></p>')}`;

const RSS = `<rss><channel><title>EACEA</title>
<item>
  <title>Erasmus Mundus Master Nanoscience and Nanotechnology</title>
  <atom:id>https://www.eacea.ec.europa.eu/node/372</atom:id>
  <link>http://www.emm-nano.org/</link>
  <description>&lt;p&gt;EMMNano - Project overview&lt;br&gt;&lt;a href="https://erasmus-plus.ec.europa.eu/projects/search/details/619804-EPP-1-2020-1-BE-EPPKA1-JMD-MOB"&gt;x&lt;/a&gt;&lt;/p&gt;</description>
<category domain="Studies">Information Science and Engineering (ENG)</category>
<category domain="Studies">Physics (PHY)</category>
<category domain="Studies">QUANTIC</category>
<category domain="Years for EMJMD">2022</category>
<category domain="ECTS Duration">24 months / 120 ECTS</category>
<category domain="Years for EMJMD">2021</category>
<category domain="EMJMD Universities">KATHOLIEKE UNIVERSITEIT LEUVEN</category>
<category domain="EMJMD Universities">DUN LAOGHAIRE INSTITUTE OF ART, DESIGN &amp; TECHNOLOGY</category>
</item></channel></rss>`;

const PRP = {
  total: 1,
  projectDocuments: [
    {
      projectName: "101325739",
      projectTitle: "QuanTEEM plus",
      projectCallYear: "2026",
      projectStatus: "ongoing",
      projectStartDate: "2026-09-30T22:00:00.000+0000",
      projectEndDate: "2032-11-29T23:00:00.000+0000",
      projectCoverage: "FR|IT|EL",
      coordinator: { organisationName: "UNIVERSITE BOURGOGNE EUROPE", organisationRole: "coordinator", organisationCountry: "FR", organisationCity: "DIJON", organisationWebsite: "www.ube.fr", organisationPIC: "873979604" },
      organisations: [
        { organisationName: "UNIVERSITE BOURGOGNE EUROPE", organisationRole: "coordinator", organisationCountry: "FR" },
        { organisationName: "UNIVERSITA DEGLI STUDI DI MILANO", organisationRole: "partner", organisationCountry: "IT", organisationWebsite: "www.unimi.it" },
        { organisationName: "UNIVERSITY OF GLASGOW", organisationRole: "partner", organisationCountry: "UK", organisationCity: "GLASGOW" },
      ],
    },
  ],
};

describe("Erasmus Mundus: каталог EACEA", () => {
  it("карточки: название, сайт консорциума, аббревиатура, номер проекта (Erasmus+ и Funding & Tenders)", () => {
    const cards = parseCatalogueCards(PAGE);
    expect(cards).toHaveLength(3);
    expect(cards[0]).toEqual({
      title: "Quantum Technologies and Engineering Erasmus Mundus Master Plus", url: "https://www.quanteem.eu/", acronym: "QuanTEEM plus",
      project: "101325739", projectUrl: "https://erasmus-plus.ec.europa.eu/projects/search/details/101325739",
    });
    expect(cards[1].project).toBe("599186-EPP-1-2018-1-IT-EPPKA1-JMD-MOB");
    expect(cards[1].title).toBe("Cultures Littéraires Européennes - CLE");
    expect(cards[2].project).toBe("101082454");
    expect(catalogueRange(PAGE)).toEqual({ total: 189, from: 20, to: 40 });
    expect(projectOf("https://example.org/")).toBeNull();
    expect(decodeEntities("Dun &amp; Co &#039;x&#039; &#x41;")).toBe("Dun & Co 'x' A");
  });

  it("RSS: направления, длительность, годы, вузы консорциума", () => {
    const [it] = parseRss(RSS);
    expect(it).toMatchObject({ node: "372", link: "http://www.emm-nano.org/", project: "619804-EPP-1-2020-1-BE-EPPKA1-JMD-MOB", ects: "24 months / 120 ECTS", years: [2021, 2022] });
    expect(it.universities).toEqual(["KATHOLIEKE UNIVERSITEIT LEUVEN", "DUN LAOGHAIRE INSTITUTE OF ART, DESIGN & TECHNOLOGY"]);
    expect(emField(it.fields)).toBe("Information Science and Engineering, Physics, Quantum");
    expect(emField([])).toBeNull();
    expect(emDuration("18 months / 90 ECTS")).toEqual({ months: 18, ects: 90 });
    expect(emDuration(null)).toEqual({ months: null, ects: null });
  });
});

describe("Erasmus Mundus: проект Erasmus+ и строка программы", () => {
  it("координатор, партнёры, страны (EL → GR, UK → GB), даты по Брюсселю; только точный номер", () => {
    const p = prpProject(PRP, "101325739")!;
    expect(p.coordinator).toEqual({ name: "UNIVERSITE BOURGOGNE EUROPE", country: "FR", city: "Dijon", website: "https://www.ube.fr", pic: "873979604" });
    expect(p.partners.map((x) => x.country)).toEqual(["IT", "GB"]);
    expect(p.countries).toEqual(["FR", "IT", "GB", "GR"]);
    expect(p).toMatchObject({ callYear: 2026, start: "2026-10-01", end: "2032-11-30", status: "ongoing" });
    expect(prpProject(PRP, "10132573")).toBeNull();
    expect(iso2("el")).toBe("GR");
    expect(iso2("XYZ")).toBeNull();
  });

  it("строка: магистратура, вуз — координатор, стипендия — ссылка и цитата без сумм", () => {
    const [c] = parseCatalogueCards(PAGE);
    const r = emRow(c, prpProject(PRP, "101325739"), parseRss(RSS)[0])!;
    expect(r).toMatchObject({ instKey: "873979604", instName: "UNIVERSITE BOURGOGNE EUROPE", city: "Dijon", host: "ube.fr" });
    expect(r.row).toMatchObject({
      external_key: "erasmus_mundus:101325739", source_id: "eacea_erasmus_mundus_catalogue", country_code: "FR", degree_level: "master", duration_months: 24,
      official_url: "https://www.quanteem.eu/", tuition_min: null, languages: [],
    });
    expect(r.row.extra).toMatchObject({ scholarship: "Erasmus Mundus", consortium_countries: ["FR", "IT", "GB", "GR"], ects: 120 });
    expect(JSON.stringify(r.row.extra)).not.toMatch(/€|\bEUR\b|\d\s*euros?\b/i);
    expect(emRow({ ...c, project: null }, null, null)).toBeNull();
  });

  it("варианты названия для сопоставления: части через «/», правовая форма, AE → A, римские цифры, порядок слов", () => {
    expect(altNames("UNIVERSIDAD DEL PAIS VASCO/ EUSKAL HERRIKO UNIBERTSITATEA")).toContain("UNIVERSIDAD DEL PAIS VASCO");
    expect(altNames("CEU GMBH")).toContain("CEU");
    expect(altNames("TECHNISCHE UNIVERSITAET DRESDEN")).toContain("TECHNISCHE UNIVERSITAT DRESDEN");
    expect(altNames("UNIVERSITE RENNES II")).toContain("UNIVERSITE RENNES 2");
    expect(tokenKey(normName("UNIVERSITE LYON 1 CLAUDE BERNARD"))).toBe(tokenKey(normName("Université Claude Bernard Lyon 1")));
    const cands = [
      { id: "tu", website: "https://tu-dresden.de" },
      { id: "ihi", website: "https://tu-dresden.de/ihi-zittau" },
    ];
    expect(rootSiteOf(cands, "tu-dresden.de")).toBe("tu");
    expect(rootSiteOf(cands, "uol.de")).toBeNull();
  });
});
