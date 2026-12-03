import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { colIndex, readXlsx, rowsToRecords, sharedStrings, sheetRows, unzip } from "./xlsxSheet";

/** Маленький ZIP (deflate) без CRC-проверки — нашему чтению CRC не нужен. */
function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text, "utf8"));
    const nameBuf = Buffer.from(name, "utf8");
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(data.length, 18);
    lh.writeUInt32LE(text.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(text.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, nameBuf, data);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const SHEET =
  '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Fee</t></is></c></row>' +
  '<row r="2"/>' +
  '<row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3"><v>0.86</v></c><c r="C3" s="2"/><c r="D3"><v>75</v></c></row></sheetData></worksheet>';
const SHARED = '<sst><si><t>College</t></si><si><r><t>Retention</t></r><r><t xml:space="preserve"> rate</t></r></si><si><t>Smith &amp; Co</t></si></sst>';

describe("чтение XLSX", () => {
  it("номер колонки по букве", () => {
    expect(colIndex("A1")).toBe(0);
    expect(colIndex("Z9")).toBe(25);
    expect(colIndex("AB12")).toBe(27);
    expect(colIndex("DY176")).toBe(128);
  });

  it("общие строки из нескольких фрагментов и сущности XML", () => {
    expect(sharedStrings(SHARED)).toEqual(["College", "Retention rate", "Smith & Co"]);
  });

  it("строки листа: пропуски колонок, пустые ячейки и строки", () => {
    const rows = sheetRows(SHEET, sharedStrings(SHARED));
    expect(rows).toEqual([["College", "Retention rate", "", "Fee"], [], ["Smith & Co", "0.86", "", "75"]]);
    expect(rowsToRecords(rows)).toEqual([{ College: "Smith & Co", "Retention rate": "0.86", Fee: "75" }]);
  });

  it("ZIP и первый лист книги через связи workbook", () => {
    const buf = zip({
      "xl/workbook.xml": '<workbook><sheets><sheet name="Main" sheetId="1" r:id="rId1"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
      "xl/worksheets/sheet1.xml": SHEET,
      "xl/sharedStrings.xml": SHARED,
    });
    expect([...unzip(buf).keys()]).toContain("xl/sharedStrings.xml");
    expect(readXlsx(buf)[2]).toEqual(["Smith & Co", "0.86", "", "75"]);
  });
});
