#!/usr/bin/env node
// Сверка базы знаний Юни с первоисточниками: открывает source_url каждого факта и ищет на странице цитату (excerpt).
// Запуск: node scripts/knowledge/verify.mjs <файл.json …> [--out=отчёт.json] [--concurrency=6]
// Отчёт базы знаний Юни (дата сверки, итоги, не найденные цитаты — их показывает админка «Свежесть базы знаний»):
//   [NODE_PATH=<папка с playwright>] node --max-http-header-size=65536 scripts/knowledge/verify.mjs data/knowledge/*.json --out=data/knowledge/verify-report.json
// Требования вузов: node --max-http-header-size=65536 scripts/knowledge/verify.mjs data/knowledge/unis/<страна>.json
// Файлы не со списком фактов (eval.json — контрольные вопросы, прошлый отчёт) пропускаются.
// Итог по факту: ok — цитата найдена; partial — найдена заметная часть; missing — страница открылась, цитаты нет;
// unreachable — страница не открылась (блокировка ботов, PDF, сеть). В базу берём ok/partial; остальное — на ручную проверку.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const CONC = Number(opt.concurrency ?? 6);

const norm = (s) =>
  String(s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;|&#160;|\u00a0/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const textOf = (html) =>
  norm(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  );

// Один хост — по очереди и с паузой: сайты отвечают заглушкой на частые запросы.
const hostQueue = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function viaHost(url, fn) {
  const host = new URL(url).host;
  const prev = hostQueue.get(host) ?? Promise.resolve();
  const next = prev.then(() => sleep(400)).then(fn);
  hostQueue.set(host, next.catch(() => {}));
  return next;
}

// Ответ системы защиты от ботов: такую страницу не открываем и браузером (это был бы обход), факт — на ручную проверку.
const GUARD = /_incapsula_resource|incapsula incident|request unsuccessful\. incapsula|cf-chl|cf_chl_opt|challenge-platform|attention required! \| cloudflare|just a moment\.\.\.|performing security verification|verify you are human|datadome|perimeterx|px-captcha|anubis|making sure you('|&#39;)re not a bot|ddos-guard|sucuri website firewall|access denied[\s\S]{0,400}reference #/i;
const guarded = (status, html, h) =>
  h.get("cf-mitigated") === "challenge" ||
  Boolean(h.get("x-datadome")) ||
  /ddos-guard/i.test(h.get("server") ?? "") ||
  ((status === 403 || status === 429 || status === 503 || status === 202 || textOf(html).length < 2500) && GUARD.test(html));

const pages = new Map();
async function page(url, fresh = false) {
  if (!fresh && pages.has(url)) return pages.get(url);
  const p = viaHost(url, async () => {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(url, { signal: ctl.signal, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; UniHelper-knowledge-check/1.0)", accept: "text/html,application/xhtml+xml,*/*" } });
      clearTimeout(t);
      if (!r.ok || r.status === 202) {
        const body = await r.text().catch(() => "");
        return guarded(r.status, body, r.headers) ? { err: "защита от ботов", guard: true } : { err: `HTTP ${r.status}` };
      }
      const type = r.headers.get("content-type") ?? "";
      // PDF (положения, руководства) — текст через pdftotext, если он установлен.
      if (/pdf/.test(type) || /\.pdf($|\?)/i.test(url)) {
        const buf = Buffer.from(await r.arrayBuffer());
        const { execFileSync } = await import("node:child_process");
        try {
          return { text: norm(execFileSync("pdftotext", ["-q", "-", "-"], { input: buf, maxBuffer: 64 * 1024 * 1024 }).toString("utf8")), via: "pdf" };
        } catch {
          return { err: "тип application/pdf" };
        }
      }
      if (!/text|html|json|xml/.test(type)) return { err: `тип ${type.split(";")[0]}` };
      const html = await r.text();
      if (guarded(r.status, html, r.headers)) return { err: "защита от ботов", guard: true };
      return { text: textOf(html) };
    } catch (e) {
      return { err: String(e?.cause?.code ?? e?.name ?? e).slice(0, 60) };
    }
  });
  pages.set(url, p);
  return p;
}

// Браузер (Playwright из окружения) — только для страниц, где обычной загрузки не хватило.
let browser = null;
const renderedPages = new Map();
async function rendered(url) {
  if (renderedPages.has(url)) return renderedPages.get(url);
  const p = viaHost(url, async () => {
    try {
      if (!browser) {
        const { createRequire } = await import("node:module");
        const { chromium } = createRequire(import.meta.url)("playwright");
        browser = await chromium.launch();
      }
      const ctx = await browser.newContext({ locale: "en-US" });
      const pg = await ctx.newPage();
      await pg.goto(url, { waitUntil: "networkidle", timeout: 30000 }).catch(() => pg.waitForTimeout(3000));
      // Раскрыть аккордеоны и вкладки, где часто прячется нужный абзац.
      const text = await pg.evaluate(() => {
        document.querySelectorAll("details").forEach((d) => d.setAttribute("open", ""));
        return document.body.innerText + " " + document.body.textContent;
      });
      await ctx.close();
      return { text: norm(text), via: "browser" };
    } catch (e) {
      return { err: String(e?.message ?? e).slice(0, 60) };
    }
  });
  renderedPages.set(url, p);
  return p;
}

// Цитата найдена целиком, или большая часть её «кусков» по 6 слов.
function match(text, excerpt) {
  const ex = norm(excerpt).replace(/^[."'…\s]+|[."'…\s]+$/g, "");
  if (!ex) return "no-excerpt";
  if (text.includes(ex)) return "ok";
  // Цитата из нескольких кусков через «…» — каждый кусок ищем отдельно.
  const parts = ex.split(/\s*(?:…|\.\.\.)\s*/).filter((x) => x.length >= 12);
  if (parts.length > 1) {
    const found = parts.filter((x) => text.includes(x) || match(text, x) !== "missing").length / parts.length;
    return found === 1 ? "ok" : found >= 0.6 ? "partial" : "missing";
  }
  const words = ex.split(" ");
  if (words.length < 6) return text.includes(ex.slice(0, 40)) ? "ok" : "missing";
  const chunks = [];
  for (let i = 0; i + 6 <= words.length; i += 3) chunks.push(words.slice(i, i + 6).join(" "));
  const hit = chunks.filter((c) => text.includes(c)).length / chunks.length;
  return hit >= 0.6 ? "partial" : "missing";
}

const only = opt.only ? new Set(fs.existsSync(opt.only) ? JSON.parse(fs.readFileSync(opt.only, "utf8")) : opt.only.split(",")) : null;
const outPath = opt.out ? path.resolve(opt.out) : null;
const used = [];
const facts = files
  .filter((f) => path.resolve(f) !== outPath)
  .flatMap((f) => {
    const list = JSON.parse(fs.readFileSync(f, "utf8"));
    // Не список фактов (контрольные вопросы, отчёт) — пропускаем.
    if (!Array.isArray(list)) return [];
    // Требования вузов (data/knowledge/unis): факты вложены в вуз — разворачиваем.
    const flat = list.flatMap((x) => (x && Array.isArray(x.facts) ? x.facts : [x]));
    const withSource = flat.filter((x) => x && typeof x === "object" && (x.source_url || x.official_url));
    if (withSource.length) used.push(f.split("/").pop());
    return withSource.map((x) => ({ ...x, _file: f }));
  })
  .filter((x) => !only || only.has(x.id ?? `${x.country ?? ""}:${x.field ?? ""}`));
const out = [];
let i = 0;
async function worker() {
  while (i < facts.length) {
    const f = facts[i++];
    const url = f.source_url ?? f.official_url;
    const excerpt = f.excerpt ?? f.evidence?.[0]?.quote;
    let p = await page(url);
    let status = p.err ? "unreachable" : match(p.text, excerpt);
    // Не нашли — ещё одна попытка с новой загрузкой (сайт мог отдать заглушку).
    if (status === "missing") {
      p = await page(url, true);
      status = p.err ? "unreachable" : match(p.text, excerpt);
    }
    // Страница рисует текст скриптом (DAAD, study-in-germany) — открываем в браузере.
    if (!p.guard && (status === "missing" || (status === "unreachable" && !/тип application\/pdf/.test(p.err ?? "")))) {
      const b = await rendered(url);
      if (b.text) {
        status = match(b.text, excerpt);
        p = b;
      }
    }
    out.push({ id: f.id ?? `${f.country ?? ""}:${f.field ?? ""}`, file: f._file.split("/").pop(), status, url, note: p.err ?? p.via ?? null });
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
if (browser) await browser.close();

const by = (s) => out.filter((x) => x.status === s).length;
console.log(`проверено ${out.length}: ok ${by("ok")}, partial ${by("partial")}, missing ${by("missing")}, unreachable ${by("unreachable")}, без цитаты ${by("no-excerpt")}`);
for (const x of out.filter((x) => x.status === "missing" || x.status === "no-excerpt")) console.log(`  ${x.status.padEnd(10)} ${x.id}  ${x.url}`);
if (opt.out) {
  // Отчёт — объект: дата сверки, команда, итоги и результат по каждому факту (порядок стабильный — удобно сравнивать в git).
  const results = out.sort((a, b) => a.file.localeCompare(b.file) || a.id.localeCompare(b.id));
  const summary = { total: out.length, ok: by("ok"), partial: by("partial"), missing: by("missing"), unreachable: by("unreachable"), "no-excerpt": by("no-excerpt") };
  const report = {
    checked_at: new Date().toISOString(),
    command: `node scripts/knowledge/verify.mjs ${used.map((f) => `data/knowledge/${f}`).join(" ")} --out=${opt.out}`,
    files: used,
    summary,
    results,
  };
  fs.writeFileSync(opt.out, JSON.stringify(report, null, 1) + "\n");
}
