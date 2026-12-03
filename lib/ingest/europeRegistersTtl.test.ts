import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { parseTurtle, refs, shortIri, textIn, typesOf, val, zipEntries } from "./europeRegistersTtl";

const TTL = `@prefix rdf:      <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix elm:      <http://data.europa.eu/snb/model/ontology/> .
@prefix dct:      <http://purl.org/dc/terms/> .
@prefix xsd:      <http://www.w3.org/2001/XMLSchema#> .
@prefix skos:     <http://www.w3.org/2004/02/skos/core#> .

# комментарий
<http://ex.org/amount/1>
        rdf:type   elm:Amount;
        rdf:value  7560.0;
        elm:unit   <http://publications.europa.eu/resource/authority/currency/EUR> .

<http://ex.org/lo/1>
        a                    elm:LearningOpportunity;
        elm:limitEQFLevel    <http://data.europa.eu/snb/eqf/7> , <http://data.europa.eu/snb/eqf/6>;
        elm:status           "released";
        dct:title            "Allgemeine \\"Linguistik\\""@de , "General Linguistics"@en;
        dct:description      """Zeile 1
Zeile 2 mit "Zitat" """@de;
        dct:issued           "2012-09-06T00:00:00"^^xsd:dateTime;
        skos:notation        "PL6750002118"^^<https://backend.deqar.eu/reports/europass-v2/PL.xml>;
        elm:credits          60 ;
        elm:open             true ;
        elm:note             [ skos:prefLabel "inline"@en ] ;
.
_:b1 skos:prefLabel 'single' .
`;

describe("parseTurtle", () => {
  const g = parseTurtle(TTL);

  it("разбирает субъекты, типы и списки объектов", () => {
    const lo = g.get("http://ex.org/lo/1");
    expect(typesOf(lo)).toEqual(["elm:LearningOpportunity"]);
    expect(refs(lo, "elm:limitEQFLevel")).toEqual(["http://data.europa.eu/snb/eqf/7", "http://data.europa.eu/snb/eqf/6"]);
    expect(val(lo, "elm:status")).toBe("released");
  });

  it("литералы: экранирование, язык, тип, длинные строки, числа и логические", () => {
    const lo = g.get("http://ex.org/lo/1");
    expect(textIn(lo, "dct:title", ["en"])).toEqual({ v: "General Linguistics", lang: "en" });
    expect(textIn(lo, "dct:title", ["de"])?.v).toBe('Allgemeine "Linguistik"');
    expect(val(lo, "dct:description")).toBe('Zeile 1\nZeile 2 mit "Zitat" ');
    expect(lo?.["dct:issued"][0]).toEqual({ t: "lit", v: "2012-09-06T00:00:00", dt: "xsd:dateTime" });
    expect(lo?.["skos:notation"][0]).toMatchObject({ v: "PL6750002118", dt: "https://backend.deqar.eu/reports/europass-v2/PL.xml" });
    expect(g.get("http://ex.org/amount/1")?.["rdf:value"][0]).toEqual({ t: "lit", v: "7560.0", dt: "xsd:decimal" });
    expect(val(lo, "elm:credits")).toBe("60");
    expect(lo?.["elm:open"][0]).toEqual({ t: "lit", v: "true", dt: "xsd:boolean" });
  });

  it("пустые узлы: [ … ] и _:метка", () => {
    const lo = g.get("http://ex.org/lo/1");
    const b = refs(lo, "elm:note")[0];
    expect(b).toMatch(/^_:gen/);
    expect(val(g.get(b), "skos:prefLabel")).toBe("inline");
    expect(val(g.get("_:b1"), "skos:prefLabel")).toBe("single");
  });

  it("одинаковое короткое имя для обоих IRI словаря ELM", () => {
    expect(shortIri("http://data.europa.eu/snb/model/elm/status")).toBe("elm:status");
    expect(shortIri("http://data.europa.eu/snb/model/ontology/status")).toBe("elm:status");
    expect(shortIri("http://other.org/x")).toBe("http://other.org/x");
  });

  it("ошибка на незакрытой строке и неизвестном префиксе", () => {
    expect(() => parseTurtle('<a> <b> "x .')).toThrow(/строка/);
    expect(() => parseTurtle("<a> zz:b <c> .")).toThrow(/префикс/);
  });
});

/** Минимальный ZIP: один файл deflate + центральный каталог. */
function makeZip(name: string, content: string): Buffer {
  const data = Buffer.from(content, "utf8");
  const comp = deflateRawSync(data);
  const nameBuf = Buffer.from(name, "utf8");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(comp.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(comp.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  const cdStart = local.length + nameBuf.length + comp.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + nameBuf.length, 12);
  eocd.writeUInt32LE(cdStart, 16);
  return Buffer.concat([local, nameBuf, comp, central, nameBuf, eocd]);
}

describe("zipEntries", () => {
  it("читает файл по центральному каталогу (размер — из каталога, как у архивов с дескриптором данных)", () => {
    const entries = zipEntries(makeZip("accreditations-0001.ttl", "<a> <b> <c> ."));
    expect(entries.map((e) => [e.name, e.size])).toEqual([["accreditations-0001.ttl", 13]]);
    expect(entries[0].read().toString("utf8")).toBe("<a> <b> <c> .");
  });

  it("не ZIP — ошибка", () => {
    expect(() => zipEntries(Buffer.from("not a zip at all, definitely not"))).toThrow(/не ZIP/);
  });
});
