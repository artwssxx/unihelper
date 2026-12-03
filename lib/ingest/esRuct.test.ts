import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { decodeEntities, esAltHosts, esPrograms, numEs, ructFacts, ructList, ructTotal, ructUniversity, siiuIndex, type QeduItem } from "./esRuct";
import { colIndex, readXlsx } from "./xlsx";

const listHtml = `<span class="pagebanner">109 registros encontrados, mostrando del 1 al 10.</span><tbody>
<tr class="odd"><td>099&nbsp;</td><td><a href="/ruct/universidad.action;jsessionid=X?codigoUniversidad=099&amp;actual=universidades">Centros autorizados para impartir Ense&ntilde;anzas Art&iacute;sticas Superiores</a>&nbsp;</td></tr>
<tr class="even"><td>001&nbsp;</td><td>
   <a href="/ruct/universidad.action;jsessionid=X?codigoUniversidad=001&amp;actual=universidades">Universidad de Alicante</a>&nbsp;</td></tr>
<tr class="odd"><td>022&nbsp;</td><td><a href="/ruct/universidad.action;jsessionid=X?codigoUniversidad=022&amp;actual=universidades">Universidad Aut&oacute;noma de Barcelona</a></td></tr></tbody>`;

const uniHtml = `<h2>Universidad de Alicante</h2><h3>Datos de identificación</h3>
<dl><dt>Código de la universidad :</dt><dd>001</dd><dt>Acrónimo :</dt><dd>UA</dd><dt>Tipo :</dt><dd>P&uacute;blica</dd>
<dt>Con ánimo de lucro :</dt><dd>No</dd><dt>Localidad :</dt><dd>San Vicente del Raspeig/Sant Vicent del Raspeig</dd>
<dt>Comunidad Autónoma :</dt><dd>Comunidad Valenciana</dd><dt>URL :</dt><dd>www.ua.es/</dd></dl>`;

describe("RUCT", () => {
  it("сущности и испанские числа", () => {
    expect(decodeEntities("Aut&oacute;noma, Espa&ntilde;a, S&iacute;")).toBe("Autónoma, España, Sí");
    expect(numEs("19,43 €")).toBe(19.43);
    expect(numEs("12.78")).toBe(12.78);
    expect(numEs("1.234,5")).toBe(1234.5);
    expect(numEs("N/D")).toBeNull();
    expect(numEs("N/A")).toBeNull();
  });
  it("список: только университеты, названия без сущностей", () => {
    expect(ructList(listHtml)).toEqual([{ code: "001", name: "Universidad de Alicante" }, { code: "022", name: "Universidad Autónoma de Barcelona" }]);
    expect(ructTotal(listHtml)).toBe(109);
  });
  it("карточка университета и факты с цитатой", () => {
    const u = ructUniversity(uniHtml, "001")!;
    expect(u).toMatchObject({ name: "Universidad de Alicante", acronym: "UA", type: "Pública", forProfit: false, website: "https://www.ua.es/", region: "Comunidad Valenciana" });
    expect(ructUniversity(uniHtml, "002")).toBeNull();
    const f = ructFacts(u);
    expect(f.map((x) => x.field)).toEqual(["recognized_by", "institution_type"]);
    expect(f[0].excerpt.length).toBeLessThanOrEqual(250);
    expect(f[0].excerpt).toContain("Código de la universidad : 001");
    expect(f[1].value).toBe("государственный (pública)");
    expect(ructFacts({ ...u, type: "Privada", forProfit: true })[1].value).toContain("коммерческий");
  });
  it("другие зоны того же домена", () => {
    expect(esAltHosts("uab.es")).toEqual(["uab.cat", "uab.eus", "uab.gal", "uab.edu"]);
    expect(esAltHosts("sub.uab.es")).toEqual([]);
    expect(esAltHosts(null)).toEqual([]);
  });
});

const item = (over: Partial<QeduItem> = {}): QeduItem => ({
  codTitula: "2504344", codUniv: "010", codCentro: "28042899", nivel: "GRADO", titulacion: "Grado en Ingeniería de Datos e Inteligencia Artificial",
  nombreUniversidad: "Universidad Complutense de Madrid", tipoUniversidad: "Pública", nombreCentro: "Facultad de Informática", tipoCentro: "Propio",
  provincia: "Madrid", ccaa: "Madrid (Comunidad de)", modalidad: "1", idiomaextranjero: "0", notaCorte: "12.78", anio: "2025-2026", ambito: "480",
  ...over,
});

describe("QEDU + SIIU → программы", () => {
  const siiuRows = [
    ["Fuente: SIIU"],
    ["Curso académico", "CCAA de la universidad", "Universidad", "Rama de enseñanza", "Código de la unidad", "Unidad", "Tipo centro", "Código de la titulación", "Titulación", "IND III.1 Plazas ofertadas*", "IND III.2 Matrícula de nuevo ingreso por preinscripción", "IND III.3 x", "IND III.4 Admitidos de nuevo ingreso por preinscripción", "IND III.5 Preinscritos en primera opción", "IND III.6 y", "IND III.7 Nota mínima de admisión"],
    ["2024-2025", "Madrid", "Complutense", "Ingeniería", "28042899", "Facultad", "Centro propio", "2504344", "Grado", "25", "24", "20", "26", "300", "900", "12,5"],
    ["2025-2026", "Madrid", "Complutense", "Ingeniería", "28042899", "Facultad", "Centro propio", "2504344", "Grado", "30", "29", "25", "31", "350", "1000", "12,78"],
  ];
  it("SIIU: последний год по паре степень:центр", () => {
    const s = siiuIndex(siiuRows);
    expect(s.get("2504344:28042899")).toMatchObject({ year: "2025-2026", quota: 30, admitted: 31, applicantsFirst: 350, minScore: 12.78 });
  });
  it("одна строка на вуз:степень; центры, балл, места, цена кредита × 60", () => {
    const items = [item(), item({ codCentro: "28000001", nombreCentro: "Campus 2", notaCorte: "11.5", idiomaextranjero: "1" }), item({ codUniv: "024", nombreUniversidad: "UPC", codCentro: "08033018" })];
    const details = new Map([["010:2504344:28000001", { plazas: "40", precio: "19,43 €", creditos: "240", enlace: "https://www.ucm.es/estudios/grado" }]]);
    const unis = new Map([["010", { name: "Universidad Complutense de Madrid", host: "ucm.es", city: "Madrid" }]]);
    const recs = esPrograms(items, details, siiuIndex(siiuRows), unis);
    expect(recs).toHaveLength(2);
    const ucm = recs.find((r) => r.instKey === "010")!;
    expect(ucm.host).toBe("ucm.es");
    expect(ucm.row).toMatchObject({
      external_key: "es_ruct:010:2504344",
      degree_level: "bachelor",
      field: "Информатика и IT",
      tuition_min: 1166,
      currency: "EUR",
      duration_months: 48,
      academic_year: "2025/26",
      official_url: "https://www.ucm.es/estudios/grado",
      study_mode: "очно",
    });
    expect(ucm.row.extra).toMatchObject({ cutoff_score: 11.5, cutoff_year: "2025-2026", quota_total: 70, admitted: 31, foreign_language: true, price_per_credit: 19.43 });
    expect((ucm.row.extra.centres as unknown[]).length).toBe(2);
    expect(ucm.row.tuition_note).toContain("19,43 € за кредит");
  });
  it("нет балла в QEDU — берётся минимальный балл SIIU", () => {
    const [r] = esPrograms([item({ notaCorte: "N/A" })], new Map(), siiuIndex(siiuRows), new Map());
    expect(r.row.extra.cutoff_score).toBe(12.78);
  });
  it("магистратура без балла; двойная степень помечена", () => {
    const [m] = esPrograms([item({ nivel: "MASTERD", notaCorte: "N/A" })], new Map(), new Map(), new Map());
    expect(m.row).toMatchObject({ degree_level: "master", tuition_min: null });
    expect(m.row.extra).toMatchObject({ cutoff_score: null, double_degree: true });
  });
});

// ── xlsx: архив собираем в тесте (stored + deflate) ────────────────────────
function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content, "utf8");
    const data = name.endsWith(".rels") ? raw : deflateRawSync(raw);
    const method = name.endsWith(".rels") ? 0 : 8;
    const n = Buffer.from(name, "utf8");
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(data.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(n.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, data);
    central.push(ch, n);
    offset += lh.length + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

describe("xlsx", () => {
  it("номер столбца", () => {
    expect(colIndex("A1")).toBe(0);
    expect(colIndex("Z9")).toBe(25);
    expect(colIndex("AB12")).toBe(27);
  });
  it("лист: общие строки, числа, пропуски ячеек и строк", () => {
    const buf = zip({
      "xl/workbook.xml": `<workbook><sheets><sheet name="Metodología" sheetId="1" r:id="rId1"/><sheet name="Datos &amp; más" sheetId="2" r:id="rId2"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`,
      "xl/sharedStrings.xml": `<sst><si><t>Código</t></si><si><r><t>Plazas</t></r><r><t xml:space="preserve"> ofertadas</t></r></si><si><t>5,28</t></si></sst>`,
      "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>texto</t></is></c></row></sheetData></worksheet>`,
      "xl/worksheets/sheet2.xml": `<worksheet><sheetData><row r="3"><c r="A3" t="s"><v>0</v></c><c r="C3" t="s"><v>1</v></c></row><row r="4"><c r="A4"><v>2501717</v></c><c r="B4"/><c r="C4" t="s"><v>2</v></c></row></sheetData></worksheet>`,
    });
    const all = readXlsx(buf);
    expect([...all.keys()]).toEqual(["Metodología", "Datos & más"]);
    expect(all.get("Metodología")).toEqual([["texto"]]);
    expect(readXlsx(buf, (n) => n.startsWith("Datos")).get("Datos & más")).toEqual([["Código", "", "Plazas ofertadas"], ["2501717", "", "5,28"]]);
  });
});
