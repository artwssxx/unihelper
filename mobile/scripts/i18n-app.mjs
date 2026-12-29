// Словари приложения mobile/src/i18n/{uz,en}.json — только строки, которые приложение может показать.
// Источник переводов — словари сайта lib/i18n/dict/{uz,en}.json (тот же ключ: русская строка, числа → «#»).
//
//   node mobile/scripts/i18n-app.mjs                 собрать словари, вывести размеры и сколько строк без перевода
//   node mobile/scripts/i18n-app.mjs --list=<файл>   выписать строки без перевода в файл (JSON)
//   node mobile/scripts/i18n-app.mjs --extra         дописать их в scripts/i18n-extra.json; затем из корня
//                                                    `npm run -s i18n:translate` переведёт их ИИ, и снова запустить этот скрипт
//
// Строки берём из mobile/src (JSX-текст, строки, шаблоны — как scripts/i18n-extract.mjs; `${n} ${plural(n, "день", "дня", "дней")}`
// раскрывается во все формы) и из общего кода сайта, который приложение импортирует (lib/, data/, config/ — по цепочке импортов).
// В словарь попадают ровно те ключи, которые для этих строк находит lib/i18n/translate.ts (вместе с частями составных строк).
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";

process.removeAllListeners("warning"); // импорт .ts напрямую (Node 22+) печатает предупреждение о типе модуля
const ROOT = resolve(new URL("../..", import.meta.url).pathname);
const APP = join(ROOT, "mobile/src");
const OUT = join(APP, "i18n");
const EXTRA = join(ROOT, "scripts/i18n-extra.json");
const ts = createRequire(join(ROOT, "package.json"))("typescript");
const { translateText, hasCyrillic } = await import(join(ROOT, "lib/i18n/translate.ts"));

const SITE = { uz: JSON.parse(readFileSync(join(ROOT, "lib/i18n/dict/uz.json"), "utf8")), en: JSON.parse(readFileSync(join(ROOT, "lib/i18n/dict/en.json"), "utf8")) };
// Общий код, который сайт сам не переводит (бот, промпты, разбор текста) — его строки не интерфейс.
const SKIP = [/\.test\.tsx?$/, /lib\/server\//, /lib\/telegram\//, /lib\/i18n\/(landing|translate|dom|lang)\.ts$/, /lib\/uniProfileSchema\.ts$/, /lib\/gradeAliases\.ts$/, /lib\/scores\.ts$/, /lib\/advisorContext\.ts$/, /lib\/detectLang\.ts$/, /lib\/uniName\.ts$/];
// Как в scripts/i18n-translate.mjs: обрывки регулярных выражений, одиночные буквы, имена файлов.
const junk = (s) => s.length < 2 || /\(\?:|\\[bdsw]|\[а-я|^[а-яё]$|^[а-яё]{1,2}$/i.test(s) || /^[\w.-]+\.(ts|tsx|json)$/.test(s);
// Строки, которые собираются на экране из частей и в исходниках целиком не встречаются.
const RUNTIME = [
  // «Прошлая попытка (12 дек.): уровень ≈ 5, сейчас выше на 1.» — app/mocks/result.tsx, переводится по частям
  "Прошлая попытка", "уровень ≈ #", "band ≈ #", "≈ #–#", "сейчас выше на #", "сейчас ниже на #", "сейчас выше примерно на #", "сейчас ниже примерно на #", "столько же", "примерно столько же",
  // «верно 7 из 10 · уровень 5 из 9» — главная и история моков
  "верно # из #", "уровень # из #",
];
// Перевод сайта, который в приложении звучит не так: «# из #» на сайте — баллы («# (# balldan)»), в приложении это и места,
// и задания, и шаги плана — нейтральное «#/#».
const OVERRIDES = { uz: { "# из #": "# / #" }, en: {} };

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (p !== OUT) walk(p, out); }
    else if (/\.tsx?$/.test(f)) out.push(p);
  }
  return out;
}

const parse = (file) => ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** Формы слова в `plural(n, "день", "дня", "дней")` / `plural(n, ["вопрос", …])`; иначе null. */
function pluralForms(expr) {
  if (!ts.isCallExpression(expr) || !/plural/i.test(expr.expression.getText())) return null;
  const lits = expr.arguments.flatMap((a) => (ts.isArrayLiteralExpression(a) ? [...a.elements] : [a])).filter(ts.isStringLiteral).map((s) => s.text);
  return lits.length ? lits : null;
}

/** Русские строки файла: JSX-текст, строки, шаблоны (подстановки → «#», plural → каждая форма). */
function stringsOf(file, add) {
  const visit = (n) => {
    if (ts.isJsxText(n)) add(n.text);
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (!ts.isImportDeclaration(n.parent) && !ts.isExportDeclaration(n.parent) && !ts.isExternalModuleReference(n.parent)) add(n.text);
    } else if (ts.isTemplateExpression(n)) {
      let variants = [n.head.text];
      for (const span of n.templateSpans) {
        const forms = pluralForms(span.expression) ?? ["#"];
        variants = variants.flatMap((v) => forms.map((f) => v + f + span.literal.text)).slice(0, 27);
      }
      variants.forEach(add);
    }
    ts.forEachChild(n, visit);
  };
  visit(parse(file));
}

/** Общий код сайта, который приложение действительно импортирует (без `import type`), по цепочке. */
function sharedFiles(appFiles) {
  const seen = new Set();
  const queue = [];
  const resolveSpec = (from, spec) => {
    let base;
    if (spec.startsWith("@/")) base = join(ROOT, spec.slice(2));
    else if (spec.startsWith(".") && !from.startsWith(APP)) base = resolve(dirname(from), spec);
    else return null;
    for (const p of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) if (existsSync(p) && statSync(p).isFile()) return p;
    return null;
  };
  const scan = (file) => {
    for (const st of parse(file).statements) {
      const spec = (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? st.moduleSpecifier.text : null;
      if (!spec) continue;
      if (ts.isImportDeclaration(st) && st.importClause?.isTypeOnly) continue;
      if (ts.isExportDeclaration(st) && st.isTypeOnly) continue;
      const p = resolveSpec(file, spec);
      if (!p || !/\.tsx?$/.test(p) || seen.has(p) || SKIP.some((r) => r.test(p))) continue;
      seen.add(p);
      queue.push(p);
    }
  };
  appFiles.forEach(scan);
  while (queue.length) scan(queue.shift());
  return [...seen].sort();
}

function collect() {
  const found = new Map(); // строка → «app» | «shared»
  const adder = (origin) => (raw) => {
    if (/\n\s*\n|\n## |\n- /.test(raw)) { for (const line of raw.split("\n")) adder(origin)(line.trim().replace(/^## |^- /, "")); return; }
    let t = raw.replace(/\s+/g, " ").trim();
    // Шаблон с подстановкой и числом в тексте («GPA ≈ ${g} из 100»): на экране все числа станут «#» (keyOf в translate.ts),
    // поэтому и ключ — со всеми числами «#», иначе перевод не найдётся.
    if (t.includes("#") && /\d/.test(t)) t = t.replace(/\d+(?:[  .,]\d+)*/g, "#");
    if (!t || !hasCyrillic(t) || junk(t)) return;
    if (found.get(t) !== "app") found.set(t, origin);
    // Хвост или начало, которые на экране приклеиваются к другой строке («Ивент ·», «· ориентировочно»):
    // переводчик делит строку по « · », « — », «: » — нужен ключ без разделителя.
    const bare = t.replace(/^[·—:;,]\s*/, "").replace(/\s*[·—:;]$/, "").trim();
    if (bare !== t) adder(origin)(bare);
  };
  const appFiles = walk(APP);
  appFiles.forEach((f) => stringsOf(f, adder("app")));
  const shared = sharedFiles(appFiles);
  shared.forEach((f) => stringsOf(f, adder("shared")));
  RUNTIME.forEach(adder("app"));
  return { found, appFiles, shared };
}

/** Перевод строки и ключи словаря, которые для него понадобились. */
function lookup(dict, text) {
  const used = new Set();
  const rec = new Proxy(dict, { get: (d, k) => { const v = d[k]; if (v != null && typeof k === "string") used.add(k); return v; } });
  return { out: translateText(rec, text), used };
}

function writeDict(path, d) {
  const keys = Object.keys(d).sort((a, b) => a.localeCompare(b, "ru"));
  writeFileSync(path, `{\n${keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(d[k])}`).join(",\n")}\n}\n`);
}

const { found, appFiles, shared } = collect();
if (process.argv.includes("--shared")) console.log(shared.map((f) => relative(ROOT, f)).join("\n"));
const dicts = { uz: {}, en: {} };
const missing = { app: [], shared: [] };
for (const [text, origin] of found) {
  let ok = true;
  for (const l of ["uz", "en"]) {
    const { out, used } = lookup(SITE[l], text);
    for (const k of used) dicts[l][k] = OVERRIDES[l][k] ?? SITE[l][k];
    if (out == null || hasCyrillic(out)) ok = false;
  }
  if (!ok) missing[origin].push(text);
}
writeDict(join(OUT, "uz.json"), dicts.uz);
writeDict(join(OUT, "en.json"), dicts.en);

const kb = (l) => (statSync(join(OUT, `${l}.json`)).size / 1024).toFixed(0);
console.log(`файлов приложения: ${appFiles.length}, общих модулей: ${shared.length}`);
console.log(`строк: ${found.size}; словари: uz ${Object.keys(dicts.uz).length} ключей (${kb("uz")} КБ), en ${Object.keys(dicts.en).length} ключей (${kb("en")} КБ)`);
console.log(`без перевода: приложение ${missing.app.length}, общий код ${missing.shared.length}`);
if (process.argv.includes("--verbose")) console.log(["— приложение:", ...missing.app, "— общий код:", ...missing.shared].join("\n"));

const listTo = process.argv.find((a) => a.startsWith("--list="))?.slice(7);
if (listTo) writeFileSync(listTo, JSON.stringify(missing, null, 1));
if (process.argv.includes("--extra")) {
  // Строки общего кода сайт добирает своим сбором (lib/ целиком), но ключи шаблонов там другие (число в тексте остаётся числом),
  // поэтому дописываем и их — в том виде, в каком их ищет приложение.
  const extra = JSON.parse(readFileSync(EXTRA, "utf8"));
  const have = new Set(extra);
  const add = [...missing.app, ...missing.shared].filter((s) => !have.has(s));
  writeFileSync(EXTRA, JSON.stringify([...extra, ...add], null, 1) + "\n");
  console.log(`в ${relative(ROOT, EXTRA)} добавлено: ${add.length}`);
}
