// Разбор выгрузок Europass QDR (Turtle, ZIP по частям) без библиотек: ZIP по одному файлу и подмножество Turtle,
// которое пишет Apache Jena: @prefix, IRI, префиксные имена, «a», литералы (в т. ч. """…""", @язык, ^^тип), числа,
// списки «;» и «,», пустые узлы _:x и [ … ]. Коллекции ( … ) в выгрузках не встречаются — на них ошибка.
// Чистые функции с тестами (lib/ingest/europeRegistersTtl.test.ts).

import { inflateRawSync } from "node:zlib";

// ── ZIP ─────────────────────────────────────────────────────────────────────

export interface ZipEntry {
  name: string;
  size: number;
  /** Распаковать (stored или deflate). */
  read: () => Buffer;
}

/** Файлы ZIP-архива по центральному каталогу; содержимое распаковывается по одному (архивы QDR — сотни МБ). */
export function zipEntries(buf: Buffer): ZipEntry[] {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("не ZIP: нет конца центрального каталога");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("ZIP: битый центральный каталог");
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    p += 46 + nameLen + extraLen + commentLen;
    out.push({
      name,
      size,
      read: () => {
        if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`ZIP: нет локального заголовка ${name}`);
        const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        const data = buf.subarray(start, start + csize);
        if (method === 0) return Buffer.from(data);
        if (method === 8) return inflateRawSync(data);
        throw new Error(`ZIP: метод сжатия ${method} не поддерживается (${name})`);
      },
    });
  }
  return out;
}

// ── Turtle ──────────────────────────────────────────────────────────────────

export type TtlTerm = { t: "iri"; v: string } | { t: "lit"; v: string; lang?: string; dt?: string };
/** Ресурс: предикат (короткое имя «elm:status» для известных словарей, иначе полный IRI) → значения. */
export type TtlNode = Record<string, TtlTerm[]>;
export type TtlGraph = Map<string, TtlNode>;

/**
 * Пространства имён → короткий префикс. У QDR словарь ELM встречается под двумя IRI (…/model/elm/ и …/model/ontology/),
 * поэтому сравниваем предикаты по короткому имени, а не по префиксу, объявленному в файле.
 */
const NS: [string, string][] = [
  ["http://www.w3.org/1999/02/22-rdf-syntax-ns#", "rdf"],
  ["http://www.w3.org/2000/01/rdf-schema#", "rdfs"],
  ["http://purl.org/dc/terms/", "dct"],
  ["http://data.europa.eu/snb/model/elm/", "elm"],
  ["http://data.europa.eu/snb/model/ontology/", "elm"],
  ["http://www.w3.org/ns/adms#", "adms"],
  ["http://www.w3.org/2004/02/skos/core#", "skos"],
  ["http://xmlns.com/foaf/0.1/", "foaf"],
  ["http://www.w3.org/ns/regorg#", "rov"],
  ["http://www.w3.org/ns/org#", "org"],
  ["http://www.w3.org/ns/locn#", "locn"],
  ["http://www.w3.org/2001/XMLSchema#", "xsd"],
  ["http://www.w3.org/ns/dcat#", "dcat"],
];

/** Полный IRI → «префикс:имя» для известных словарей (иначе как есть). */
export function shortIri(iri: string): string {
  for (const [ns, p] of NS) if (iri.startsWith(ns) && iri.length > ns.length) return `${p}:${iri.slice(ns.length)}`;
  return iri;
}

type Tok =
  | { k: "iri"; v: string }
  | { k: "pname"; v: string }
  | { k: "bnode"; v: string }
  | { k: "lit"; v: string; lang?: string; dt?: Tok }
  | { k: "num"; v: string; dt: string }
  | { k: "bool"; v: string }
  | { k: "punct"; v: string }
  | { k: "dir"; v: string };

const DELIM = new Set([";", ",", "(", ")", "[", "]", "<", '"', "'", "#"]);
const isWs = (c: string) => c === " " || c === "\n" || c === "\r" || c === "\t";

function unescapeString(s: string): string {
  if (!s.includes("\\")) return s;
  return s.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (_, e: string) => {
    if (e[0] === "u" || e[0] === "U") return String.fromCodePoint(parseInt(e.slice(1), 16));
    return ({ t: "\t", n: "\n", r: "\r", b: "\b", f: "\f", '"': '"', "'": "'", "\\": "\\" } as Record<string, string>)[e] ?? e;
  });
}

function* tokens(text: string): Generator<Tok> {
  const n = text.length;
  let i = 0;
  while (i < n) {
    const c = text[i];
    if (isWs(c)) { i++; continue; }
    if (c === "#") { while (i < n && text[i] !== "\n") i++; continue; }
    if (c === "<") {
      const j = text.indexOf(">", i + 1);
      if (j < 0) throw new Error(`Turtle: незакрытый IRI в позиции ${i}`);
      yield { k: "iri", v: unescapeString(text.slice(i + 1, j)) };
      i = j + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      const long = text.startsWith(c.repeat(3), i);
      const q = long ? c.repeat(3) : c;
      let j = i + q.length;
      let raw = "";
      for (;;) {
        if (j >= n) throw new Error(`Turtle: незакрытая строка в позиции ${i}`);
        const ch = text[j];
        if (ch === "\\") { raw += text.slice(j, j + 2); j += 2; continue; }
        if (long ? text.startsWith(q, j) : ch === c) break;
        if (!long && (ch === "\n" || ch === "\r")) throw new Error(`Turtle: перенос строки внутри «${c}» в позиции ${j}`);
        raw += ch;
        j++;
      }
      i = j + q.length;
      const lit: Tok = { k: "lit", v: unescapeString(raw) };
      if (text[i] === "@") {
        let k = i + 1;
        while (k < n && /[A-Za-z0-9-]/.test(text[k])) k++;
        lit.lang = text.slice(i + 1, k).toLowerCase();
        i = k;
      } else if (text.startsWith("^^", i)) {
        i += 2;
        const dt = tokens(text.slice(i, Math.min(n, i + 2048))).next().value as Tok | undefined;
        if (!dt || (dt.k !== "iri" && dt.k !== "pname")) throw new Error(`Turtle: нет типа после ^^ в позиции ${i}`);
        // Длина токена типа: IRI в угловых скобках или префиксное имя до разделителя.
        if (dt.k === "iri") i = text.indexOf(">", i) + 1;
        else { while (i < n && !isWs(text[i]) && !DELIM.has(text[i])) i++; if (text[i - 1] === ".") i--; }
        lit.dt = dt;
      }
      yield lit;
      continue;
    }
    if (c === ";" || c === "," || c === "[" || c === "]" || c === "(" || c === ")") { yield { k: "punct", v: c }; i++; continue; }
    if (c === "@") {
      let k = i + 1;
      while (k < n && /[A-Za-z]/.test(text[k])) k++;
      yield { k: "dir", v: text.slice(i + 1, k).toLowerCase() };
      i = k;
      continue;
    }
    // Слово: префиксное имя, «a», число, true/false, PREFIX/BASE, _:метка или одиночная точка.
    let k = i;
    while (k < n && !isWs(text[k]) && !DELIM.has(text[k])) k++;
    let word = text.slice(i, k);
    let dots = 0;
    // Префиксное имя не кончается точкой: хвостовые точки — конец утверждения (у чисел «7560.0» точка внутри).
    while (word.length > 1 && word.endsWith(".") && !/^[+-]?\d+\.$/.test(word)) { word = word.slice(0, -1); dots++; }
    if (word === ".") { yield { k: "punct", v: "." }; }
    else if (/^[+-]?(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?)$/.test(word)) {
      yield { k: "num", v: word, dt: /[eE]/.test(word) ? "xsd:double" : word.includes(".") ? "xsd:decimal" : "xsd:integer" };
    } else if (word === "true" || word === "false") yield { k: "bool", v: word };
    else if (/^prefix$/i.test(word) || /^base$/i.test(word)) yield { k: "dir", v: word.toLowerCase() };
    else if (word.startsWith("_:")) yield { k: "bnode", v: word };
    else if (word === "a" || word.includes(":")) yield { k: "pname", v: word };
    else if (word) throw new Error(`Turtle: неожиданное «${word.slice(0, 40)}» в позиции ${i}`);
    for (let d = 0; d < dots; d++) yield { k: "punct", v: "." };
    i = k;
  }
}

/** Разбор Turtle в граф: субъект (полный IRI или _:метка) → предикаты → значения. */
export function parseTurtle(text: string): TtlGraph {
  const graph: TtlGraph = new Map();
  const prefixes = new Map<string, string>();
  const it = tokens(text);
  let buf: Tok | null = null;
  let gen = 0;
  const peek = (): Tok | null => {
    if (!buf) { const r = it.next(); buf = r.done ? null : r.value; }
    return buf;
  };
  const next = (): Tok => {
    const t = peek();
    if (!t) throw new Error("Turtle: неожиданный конец");
    buf = null;
    return t;
  };
  const expect = (v: string) => {
    const t = next();
    if (t.k !== "punct" || t.v !== v) throw new Error(`Turtle: ожидалось «${v}», получено ${JSON.stringify(t).slice(0, 80)}`);
  };
  const expand = (pname: string): string => {
    if (pname === "a") return "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
    const i = pname.indexOf(":");
    const ns = prefixes.get(pname.slice(0, i));
    if (ns == null) throw new Error(`Turtle: неизвестный префикс в «${pname}»`);
    return ns + pname.slice(i + 1).replace(/\\([^\s])/g, "$1");
  };
  const add = (s: string, p: string, o: TtlTerm) => {
    let node = graph.get(s);
    if (!node) { node = {}; graph.set(s, node); }
    (node[p] ??= []).push(o);
  };
  const resource = (t: Tok): string => {
    if (t.k === "iri") return t.v;
    if (t.k === "pname") return expand(t.v);
    if (t.k === "bnode") return t.v;
    throw new Error(`Turtle: ожидался ресурс, получено ${JSON.stringify(t).slice(0, 80)}`);
  };
  const object = (): TtlTerm => {
    const t = next();
    if (t.k === "lit") {
      const o: TtlTerm = { t: "lit", v: t.v };
      if (t.lang) o.lang = t.lang;
      if (t.dt) o.dt = shortIri(resource(t.dt));
      return o;
    }
    if (t.k === "num") return { t: "lit", v: t.v, dt: t.dt };
    if (t.k === "bool") return { t: "lit", v: t.v, dt: "xsd:boolean" };
    if (t.k === "punct" && t.v === "[") {
      const b = `_:gen${++gen}`;
      const nx = peek();
      if (!(nx && nx.k === "punct" && nx.v === "]")) predicateObjects(b);
      expect("]");
      return { t: "iri", v: b };
    }
    if (t.k === "punct" && t.v === "(") throw new Error("Turtle: коллекции ( … ) не поддерживаются");
    return { t: "iri", v: resource(t) };
  };
  const predicateObjects = (s: string) => {
    for (;;) {
      const p = shortIri(resource(next()));
      for (;;) {
        add(s, p, object());
        const nx = peek();
        if (nx && nx.k === "punct" && nx.v === ",") { next(); continue; }
        break;
      }
      let more = false;
      for (;;) {
        const nx = peek();
        if (nx && nx.k === "punct" && nx.v === ";") { next(); more = true; continue; }
        break;
      }
      const nx = peek();
      if (!more || !nx || (nx.k === "punct" && (nx.v === "." || nx.v === "]"))) return;
    }
  };
  for (;;) {
    const t = peek();
    if (!t) break;
    if (t.k === "dir") {
      next();
      if (t.v === "prefix") {
        const p = next();
        const iri = next();
        if (p.k !== "pname" || !p.v.endsWith(":") || iri.k !== "iri") throw new Error("Turtle: битая директива prefix");
        prefixes.set(p.v.slice(0, -1), iri.v);
      } else if (t.v === "base") {
        next();
      } else throw new Error(`Turtle: директива @${t.v} не поддерживается`);
      const nx = peek();
      if (nx && nx.k === "punct" && nx.v === ".") next();
      continue;
    }
    let s: string;
    if (t.k === "punct" && t.v === "[") {
      next();
      s = `_:gen${++gen}`;
      const nx = peek();
      if (!(nx && nx.k === "punct" && nx.v === "]")) predicateObjects(s);
      expect("]");
      const after = peek();
      if (after && !(after.k === "punct" && after.v === ".")) predicateObjects(s);
    } else {
      s = resource(next());
      predicateObjects(s);
    }
    expect(".");
  }
  return graph;
}

// ── Чтение графа ────────────────────────────────────────────────────────────

/** Значения предиката. */
export const vals = (node: TtlNode | undefined, p: string): TtlTerm[] => node?.[p] ?? [];
/** Первое значение-строка (литерал или IRI). */
export const val = (node: TtlNode | undefined, p: string): string | null => vals(node, p)[0]?.v ?? null;
/** Ссылки (IRI) предиката. */
export const refs = (node: TtlNode | undefined, p: string): string[] => vals(node, p).filter((t) => t.t === "iri").map((t) => t.v);
/** Типы ресурса (короткие имена). */
export const typesOf = (node: TtlNode | undefined): string[] => vals(node, "rdf:type").map((t) => shortIri(t.v));

/** Литерал на нужном языке: сначала по списку языков, иначе первый. */
export function textIn(node: TtlNode | undefined, p: string, langs: string[] = ["en"]): { v: string; lang: string | null } | null {
  const lits = vals(node, p).filter((t): t is Extract<TtlTerm, { t: "lit" }> => t.t === "lit" && t.v.trim() !== "");
  for (const l of langs) {
    const hit = lits.find((t) => t.lang === l);
    if (hit) return { v: hit.v, lang: l };
  }
  return lits[0] ? { v: lits[0].v, lang: lits[0].lang ?? null } : null;
}
