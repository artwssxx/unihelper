import { describe, expect, it } from "vitest";
import { factProblems } from "./factDraft";
import {
  aisheRecord, aisheVariants, czName, htmlText, mqrNextStart, mqrRecords, msmtRecord, parseCaa, parseMqr, parseMsmtDetail, parseMsmtList,
  recognitionFacts, titleCase, withoutAcronyms,
} from "./recognition";

const caaRow = (guid: string, name: string, ar: string, emirate: string, web: string | null, status: string) => `
  <tr>
    <td class=" align-middle"><a title='${name}' href='/Pages/Institutes/Details.aspx?GUID=${guid}'>${name}</a></td>
    <td class=" text-right">${ar}</td>
    <td class="d-none align-middle">${emirate}</td>
    <td class=" align-middle text-center"><span class="vuetable-actions">
      <a title='${web ?? "Not Available"}' href='${web ?? "javascript:void(0);"}'><i class='icon-link2'></i></a></span></td>
    <td class="d-none">${status}</td>
  </tr>`;

describe("общие функции", () => {
  it("текст HTML и регистр названий", () => {
    expect(htmlText("Asia e University &#x28;AeU&#x29;<br>  x &amp; y")).toBe("Asia e University (AeU) x & y");
    expect(titleCase("ABU DHABI UNIVERSITY OF SCIENCE AND TECHNOLOGY (ADU)")).toBe("Abu Dhabi University of Science and Technology (ADU)");
    expect(withoutAcronyms(["Universiti Malaya (UM)", "Asia e University"])).toEqual(["Universiti Malaya (UM)", "Universiti Malaya", "Asia e University"]);
  });
});

describe("ОАЭ — CAA", () => {
  it("разбирает таблицу: GUID, название, прежнее название, эмират, сайт, статус; неактивные без фактов", () => {
    const html = caaRow("9", "AL WASL UNIVERSITY (FORMERLY: ISLAMIC AND ARABIC STUDIES COLLEGE - DUBAI)", "جامعة الوصل", "Dubai", "http://www.alwasl.ac.ae", "A")
      + caaRow("152", "MENA COLLEGE OF MANAGEMENT (LICENSURE REVOKED)", "كلية مينا", "Dubai", null, "X")
      + caaRow("200", "SOME COLLEGE", "", "Dubai, Abu Dhabi", null, "T");
    const [wasl, mena, some] = parseCaa(html);
    expect(wasl).toMatchObject({ id: "9", name: "Al Wasl University", city: "Dubai", host: "alwasl.ac.ae", active: true, url: "https://www.caa.ae/Pages/Institutes/Details.aspx?GUID=9" });
    expect(wasl.aliases).toEqual(["AL WASL UNIVERSITY", "ISLAMIC AND ARABIC STUDIES COLLEGE - DUBAI", "جامعة الوصل"]);
    expect(mena).toMatchObject({ name: "Mena College of Management", active: false });
    expect(some).toMatchObject({ city: null, region: "Dubai, Abu Dhabi", active: true, status: "лицензия CAA: приём студентов приостановлен (Student Admissions Suspended)" });
    expect(recognitionFacts(mena, "2026-12-03")).toEqual([]);
    const facts = recognitionFacts(wasl, "2026-12-03");
    expect(facts.map((f) => f.field)).toEqual(["recognized_by", "license_status"]);
    for (const f of facts) expect(factProblems(f)).toEqual([]);
  });
});

describe("Малайзия — MQR", () => {
  const row = (href: string, name: string, former: string | null, state: string) => `
    <tr bgcolor="#ffffff"><td><div align="center"><font>1</font></div></td>
    <td><font><a href="${href}" style="text-decoration: none">${name}<br></a>${former ? `<font color="80000">(Previously known as : ${former})</font>` : ""}</font></td>
    <td><div align="center"><font>${state}</font></div></td></tr>`;

  it("разбирает строки, прежние названия со скобками, кампусы — одна запись с несколькими ID", () => {
    const html = row("eakrKPList.cfm?IDAkrIPTS=1", "AIMST University", "Asian Institute of Medicine, Science &amp; Technology &#x28;AIMST&#x29;", "Kedah")
      + row("eiptaKPList.cfm?IDAkrIPTS=7", "Universiti Kebangsaan Malaysia (UKM)", null, "Selangor")
      + row("eiptaKPList.cfm?IDAkrIPTS=8", "Universiti Kebangsaan Malaysia (UKM)", null, "Wilayah Persekutuan Kuala Lumpur")
      + row("eakrKPList.cfm?IDAkrIPTS=9", "", null, "Johor");
    const rows = parseMqr(html, "private_university");
    expect(rows).toHaveLength(3);
    expect(rows[0].former).toEqual(["Asian Institute of Medicine, Science & Technology (AIMST)"]);
    const recs = mqrRecords(rows, "public_university");
    expect(recs).toHaveLength(2);
    expect(recs[0].aliases).toEqual(["Asian Institute of Medicine, Science & Technology (AIMST)", "Asian Institute of Medicine, Science & Technology"]);
    expect(recs[1]).toMatchObject({ id: "7", extraIds: ["8"], aliases: ["Universiti Kebangsaan Malaysia"], city: null, type: "государственный университет", university: true });
    expect(mqrRecords([{ id: "3", name: "X College", former: [], state: "Wilayah Persekutuan Kuala Lumpur", listUrl: "u" }], "private_college")[0]).toMatchObject({ city: "Kuala Lumpur", university: false });
  });

  it("следующая страница: «Next 25 Records» и «17 Records», но не «Previous»", () => {
    expect(mqrNextStart(`<a href="/mqr/english/eakrbyipts.cfm?StartRow=26"><b>\n Next 25 \n Records</b></a>`)).toBe(26);
    expect(mqrNextStart(`<a href="/x.cfm?StartRow=26"><b>\n 17 \n Records</b></a>`)).toBe(26);
    expect(mqrNextStart(`<a href="/x.cfm?StartRow=1"><b>Previous 25 Records</b></a> | <a href="/x.cfm?StartRow=26"><b>Last Record</b></a>`)).toBeNull();
  });
});

describe("Чехия — реестр MŠMT", () => {
  it("список и карточка: RID, тип, форма, сайт, город по адресу; правовая форма отрезается", () => {
    const list = `<tr><td class="td_border">Metropolitní univerzita Praha, o. p. s.</td><td class="td_border">univerzitní</td><td class="td_border">soukromá</td><td class="td_border">Praha</td>
      <td class="td_border"><input type="submit" name="ctl00$ContentPlaceHolder1$VS_75000" value="Detail" /></td></tr>
      <tr><td>Hlavička</td></tr>`;
    const rows = parseMsmtList(list);
    expect(rows).toEqual([{ rid: "75000", name: "Metropolitní univerzita Praha, o. p. s.", typ: "univerzitní", forma: "soukromá", kraj: "Praha" }]);
    const det = parseMsmtDetail(`<td>Název školy (EN):</td><td>Metropolitan University Prague</td><td>Název školy (DE):</td><td></td><td>RID školy:</td><td>75000</td>
      <td>Sídlo školy:</td><td>Dubečská 900/10<br/>Strašnice<br/>100 00 Praha 10</td><td>Kraj (dle sídla):</td><td>Praha</td><td>Webové stránky:</td><td>www.mup.cz</td><td>Doplňující informace:</td>`);
    expect(det).toEqual({ nameEn: "Metropolitan University Prague", web: "www.mup.cz", city: "Praha" });
    expect(parseMsmtDetail("Sídlo školy: Žerotínovo nám. 617/9 601 77 Brno Kraj (dle sídla): Jihomoravský").city).toBe("Brno");
    const rec = msmtRecord(rows[0], det);
    expect(rec).toMatchObject({ id: "75000", name: "Metropolitní univerzita Praha", host: "mup.cz", city: "Praha", type: "университет, частный" });
    expect(rec.aliases).toEqual(["Metropolitní univerzita Praha, o. p. s.", "Metropolitan University Prague"]);
    expect(czName("ARCHIP s.r.o.")).toBe("ARCHIP");
    expect(czName("Univerzita Karlova")).toBe("Univerzita Karlova");
  });
});

describe("Индия — AISHE", () => {
  it("запись: код U-…, название без мусора, тип, район как подсказка города, варианты названия", () => {
    const r = aisheRecord({ id: "0594", name: ": CHILDREN'S RESEARCH UNIVERSITY", surveyYear: 2026, typeId: "02", stateCode: { name: "Gujarat" }, district: { name: "Gandhinagar" } });
    expect(r).toMatchObject({ id: "U-0594", name: "Children's Research University", city: "Gandhinagar", region: "Gujarat", type: "государственный университет штата (State Public University)" });
    const facts = recognitionFacts(r, "2026-12-03");
    expect(facts.map((f) => f.field)).toEqual(["recognized_by", "license_status", "institution_type"]);
    for (const f of facts) expect(factProblems(f)).toEqual([]);
    expect(aisheVariants("Akal University,bhatinda", "Bathinda", "Punjab")).toEqual(["Akal University"]);
    expect(aisheVariants("Amity University Patna", "Patna", "Bihar")).toEqual(["Amity University"]);
    expect(aisheVariants("Assam Womens University", "Jorhat", "Assam")).toEqual([]);
    expect(aisheVariants("Central University of Gujarat", "Gandhinagar", "Gujarat")).toEqual([]);
    expect(aisheRecord({ id: "1", name: "AMITY UNIVERSITY PATNA", surveyYear: 2026, typeId: "03", district: { name: "Patna" } })).toMatchObject({ aliases: ["AMITY UNIVERSITY PATNA"], matchNames: ["Amity University"] });
  });
});
