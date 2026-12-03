// Потоковый разбор больших выгрузок без библиотек: JSON-массив объектов (ROR, 300+ МБ) и CSV (College Scorecard).
// Чистые функции над кусками текста — тестируются на маленьких строках, разрезанных в любом месте.

/** Верхнеуровневые объекты JSON-массива «[ {...}, {...} ]» по одному, как строки (для JSON.parse). */
export async function* splitJsonArray(chunks: AsyncIterable<string> | Iterable<string>): AsyncGenerator<string> {
  let depth = 0; // 1 — внутри корневого массива, 2 — внутри объекта-элемента
  let inStr = false;
  let esc = false;
  let collecting = false;
  let buf = "";
  for await (const chunk of chunks) {
    let start = collecting ? 0 : -1;
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === "{" || c === "[") {
        depth++;
        if (depth === 2 && c === "{") { collecting = true; start = i; }
      } else if (c === "}" || c === "]") {
        if (depth === 2 && collecting && c === "}") {
          yield buf + chunk.slice(start, i + 1);
          buf = "";
          collecting = false;
          start = -1;
        }
        depth--;
      }
    }
    if (collecting) buf += chunk.slice(start);
  }
}

/** Строки CSV (RFC 4180: кавычки, "" внутри кавычек, переносы внутри поля, CRLF). */
export async function* parseCsv(chunks: AsyncIterable<string> | Iterable<string>): AsyncGenerator<string[]> {
  let field = "";
  let row: string[] = [];
  let inQ = false;
  let quoteSeen = false; // только что закрыли кавычку: следующая «"» — экранированная
  for await (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (inQ) {
        if (c === '"') { inQ = false; quoteSeen = true; }
        else field += c;
        continue;
      }
      if (c === '"') {
        if (quoteSeen) { field += '"'; inQ = true; quoteSeen = false; continue; }
        inQ = true;
        continue;
      }
      quoteSeen = false;
      if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n") { row.push(field); field = ""; if (row.length > 1 || row[0] !== "") yield row; row = []; }
      else if (c !== "\r") field += c;
    }
  }
  if (field !== "" || row.length) { row.push(field); yield row; }
}

/** Строки CSV как объекты по заголовку (только нужные колонки — экономим память на 3000+ колонках). */
export async function* csvRecords(chunks: AsyncIterable<string> | Iterable<string>, columns?: readonly string[]): AsyncGenerator<Record<string, string>> {
  let header: string[] | null = null;
  let idx: [string, number][] = [];
  for await (const row of parseCsv(chunks)) {
    if (!header) {
      header = row.map((h) => h.replace(/^﻿/, "").trim());
      const want = columns ?? header;
      idx = want.map((c) => [c, header!.indexOf(c)] as [string, number]).filter(([, i]) => i >= 0);
      continue;
    }
    const rec: Record<string, string> = {};
    for (const [c, i] of idx) rec[c] = row[i] ?? "";
    yield rec;
  }
}
