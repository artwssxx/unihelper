import { describe, expect, it } from "vitest";
import { uniCountryKey, uniKey } from "./uniName";

describe("ключ названия вуза", () => {
  it("находит дубли с общими словами", () => {
    expect(uniKey("Akfa")).toBe(uniKey("Akfa University"));
    expect(uniKey("Amity")).toBe(uniKey("Amity University Tashkent"));
    expect(uniKey("Inha University in Tashkent")).toBe(uniKey("Inha"));
    expect(uniKey("Westminster International University in Tashkent")).toBe(uniKey("Westminster"));
  });
  it("разные вузы остаются разными", () => {
    expect(uniKey("Tashkent State University of Economics")).not.toBe(uniKey("Tashkent State Technical University"));
    expect(uniKey("Seoul National University")).not.toBe(uniKey("Pusan National University"));
  });
  it("название только из общих слов не превращается в пустую строку", () => {
    expect(uniKey("Tashkent University")).toBe("tashkent university");
  });

  it("один вуз на разных языках и в разном написании", () => {
    const vienna = uniKey("University of Vienna");
    for (const n of ["Universität Wien", "Universität Vienna", "Wiener Universität", "Vienna University", "Universitaet Wien"]) expect(uniKey(n)).toBe(vienna);
    expect(uniKey("Technische Universität Wien")).toBe(uniKey("Vienna University of Technology"));
    expect(uniKey("Technische Universität München")).toBe(uniKey("Technical University of Munich"));
    expect(uniKey("Università degli Studi di Milano")).toBe(uniKey("University of Milan"));
    expect(uniKey("Università di Padova")).toBe(uniKey("University of Padua"));
    expect(uniKey("Uniwersytet Warszawski")).toBe(uniKey("University of Warsaw"));
    expect(uniKey("Politechnika Warszawska")).toBe(uniKey("Warsaw University of Technology"));
    expect(uniKey("Københavns Universitet")).toBe(uniKey("University of Copenhagen"));
    expect(uniKey("Universidade de Lisboa")).toBe(uniKey("University of Lisbon"));
    expect(uniKey("Université de Genève")).toBe(uniKey("University of Geneva"));
    expect(uniKey("Univerzita Karlova")).toBe(uniKey("Charles University"));
    expect(uniKey("İstanbul Üniversitesi")).toBe(uniKey("Istanbul University"));
    expect(uniKey("İstanbul Teknik Üniversitesi")).toBe(uniKey("Istanbul Technical University"));
    expect(uniKey("Московский государственный университет")).toBe(uniKey("Moscow State University"));
    expect(uniKey("Universidad de Sevilla")).toBe(uniKey("University of Seville"));
  });

  it("известные сокращения = полное название", () => {
    expect(uniKey("KAIST")).toBe(uniKey("Korea Advanced Institute of Science & Technology"));
    expect(uniKey("Korea Advanced Institute of Science")).toBe(uniKey("KAIST"));
    expect(uniKey("MIT")).toBe(uniKey("Massachusetts Institute of Technology"));
    expect(uniKey("TU München")).toBe(uniKey("Technical University of Munich"));
    expect(uniKey("TUM")).toBe(uniKey("Technische Universität München"));
    expect(uniKey("LMU Munich")).toBe(uniKey("Ludwig-Maximilians-Universität München"));
    expect(uniKey("ELTE (Eötvös Loránd University)")).toBe(uniKey("Eötvös Loránd Tudományegyetem"));
    expect(uniKey("METU")).toBe(uniKey("Middle East Technical University"));
    expect(uniKey("ETH Zürich")).toBe(uniKey("Swiss Federal Institute of Technology Zurich"));
    expect(uniKey("TUM")).not.toBe(uniKey("LMU"));
  });

  it("разные вузы одного города не склеиваются", () => {
    const vienna = uniKey("University of Vienna");
    for (const n of ["Vienna University of Technology", "Technische Universität Wien", "Medizinische Universität Wien", "Wirtschaftsuniversität Wien", "Vienna University of Economics and Business"])
      expect(uniKey(n)).not.toBe(vienna);
    expect(uniKey("Technische Universität München")).not.toBe(uniKey("Ludwig-Maximilians-Universität München"));
    expect(uniKey("Politecnico di Milano")).not.toBe(uniKey("University of Milan"));
    expect(uniKey("Istanbul Technical University")).not.toBe(uniKey("Istanbul University"));
    expect(uniKey("Seoul National University")).not.toBe(uniKey("Seoul National University of Science and Technology"));
    expect(uniKey("Korea University")).not.toBe(uniKey("Korea Advanced Institute of Science and Technology"));
  });

  it("страна в ключе: одинаковые названия в разных странах — разные вузы", () => {
    expect(uniCountryKey({ university: "Inha University", country: "KR" })).not.toBe(uniCountryKey({ university: "Inha University in Tashkent", country: "UZ" }));
    expect(uniCountryKey({ university: "Universität Vienna", country: "at" })).toBe(uniCountryKey({ university: "University of Vienna", country: "AT" }));
  });
});
