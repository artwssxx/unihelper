#!/usr/bin/env node
// Чтение официальной страницы для базы знаний: текст страницы, поиск фрагментов для дословной цитаты, ссылки, проверка цитаты.
// Запуск (сеть через прокси окружения — NODE_USE_ENV_PROXY=1):
//   node scripts/knowledge/page.mjs <url>                          — заголовок и начало текста
//   node scripts/knowledge/page.mjs <url> --grep="ielts|toefl"     — фрагменты вокруг совпадений (копировать цитату отсюда)
//   node scripts/knowledge/page.mjs <url> --links="admission|apply" — ссылки страницы (куда идти дальше)
//   node scripts/knowledge/page.mjs <url> --check="дословная цитата" — найдётся ли цитата при сверке (как verify.mjs)
//   --browser — открыть в браузере (страницы, которые рисуют текст скриптом); --max=12 — сколько фрагментов; --width=320
// Страницы с защитой от ботов («Performing security verification», Cloudflare) не обходим — берём другую официальную страницу.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--"));
const opt = Object.fromEntries(
  args
    .filter((a) => a.startsWith("--"))
    .map((a) => {
      const i = a.indexOf("=");
      return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)];
    }),
);
if (!url) {
  console.log("usage: page.mjs <url> [--grep=re] [--links=re] [--check=quote] [--browser]");
  process.exit(1);
}
const MAX = Number(opt.max ?? 12);
const WIDTH = Number(opt.width ?? 320);
const CACHE = process.env.PAGE_CACHE || path.join(os.tmpdir(), "uh-page-cache");
fs.mkdirSync(CACHE, { recursive: true });

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

// Тот же порядок, что у verify.mjs: скрипты и стили — прочь, теги — пробел, пробелы схлопнуть.
const plain = (html) =>
  decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();

const norm = (s) =>
  String(s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\u00a0/g, " ")
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const BLOCKED = /performing security verification|verify you are human|checking your browser|just a moment\.\.\.|attention required! \| cloudflare|access denied|request unsuccessful\. incapsula/i;
// Ответ системы защиты от ботов (Incapsula, Cloudflare, DataDome, PerimeterX, Anubis, Akamai, DDoS-Guard, Sucuri):
// такую страницу не открываем и браузером — это был бы обход защиты.
const GUARD = /_incapsula_resource|incapsula incident|request unsuccessful\. incapsula|cf-chl|cf_chl_opt|challenge-platform|attention required! \| cloudflare|just a moment\.\.\.|performing security verification|verify you are human|datadome|perimeterx|px-captcha|anubis|making sure you('|&#39;)re not a bot|ddos-guard|sucuri website firewall|access denied[\s\S]{0,400}reference #/i;
export function isGuarded(status, html, headers = {}) {
  if (headers["cf-mitigated"] === "challenge" || headers["x-datadome"] || /ddos-guard/i.test(headers.server ?? "")) return true;
  const short = plain(html).length < 2500;
  return (status === 403 || status === 429 || status === 503 || status === 202 || short) && GUARD.test(html);
}

async function viaFetch(u) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(u, { signal: ctl.signal, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; UniHelper-knowledge-check/1.0)", accept: "text/html,application/xhtml+xml,application/pdf,*/*", "accept-language": "en,ru;q=0.8" } });
    const type = r.headers.get("content-type") ?? "";
    if (/pdf/.test(type) || /\.pdf($|\?)/i.test(u)) {
      const buf = Buffer.from(await r.arrayBuffer());
      const { execFileSync } = await import("node:child_process");
      const text = execFileSync("pdftotext", ["-q", "-", "-"], { input: buf, maxBuffer: 64 * 1024 * 1024 }).toString("utf8").replace(/\s+/g, " ").trim();
      return { status: r.status, final: r.url, title: "(PDF)", text, html: "" };
    }
    const html = await r.text();
    const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim());
    const guard = isGuarded(r.status, html, { "cf-mitigated": r.headers.get("cf-mitigated"), "x-datadome": r.headers.get("x-datadome"), server: r.headers.get("server") ?? "" });
    return { status: r.status, final: r.url, title, text: plain(html), html, guard };
  } catch (e) {
    return { status: 0, err: String(e?.cause?.code ?? e?.name ?? e).slice(0, 80), text: "", html: "" };
  } finally {
    clearTimeout(t);
  }
}

// Не больше 3 браузеров одновременно на машину (сборщики работают параллельно): слоты — файлы-замки в кеше.
async function browserSlot() {
  for (let tries = 0; tries < 180; tries++) {
    for (let n = 0; n < 3; n++) {
      const lock = path.join(CACHE, `browser-${n}.lock`);
      try {
        if (fs.existsSync(lock) && Date.now() - fs.statSync(lock).mtimeMs > 120_000) fs.rmSync(lock, { force: true });
        fs.writeFileSync(lock, String(process.pid), { flag: "wx" });
        return () => fs.rmSync(lock, { force: true });
      } catch {
        /* занят */
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return () => {};
}

async function viaBrowser(u) {
  const { createRequire } = await import("node:module");
  const { chromium } = createRequire(import.meta.url)("playwright");
  const release = await browserSlot();
  const browser = await chromium.launch().catch((e) => {
    release();
    throw e;
  });
  try {
    const ctx = await browser.newContext({ locale: "en-US" });
    const pg = await ctx.newPage();
    const r = await pg.goto(u, { waitUntil: "networkidle", timeout: 35000 }).catch(() => null);
    await pg.waitForTimeout(1500);
    const data = await pg.evaluate(() => {
      document.querySelectorAll("details").forEach((d) => d.setAttribute("open", ""));
      return { text: document.body.innerText, html: document.documentElement.outerHTML, title: document.title };
    });
    return { status: r?.status() ?? 0, final: pg.url(), title: data.title, text: data.text.replace(/\s+/g, " ").trim(), html: data.html, via: "browser" };
  } catch (e) {
    return { status: 0, err: String(e?.message ?? e).slice(0, 80), text: "", html: "" };
  } finally {
    await browser.close();
    release();
  }
}

async function load(u) {
  const key = crypto.createHash("sha1").update(`${opt.browser ? "b:" : ""}${u}`).digest("hex");
  const file = path.join(CACHE, `${key}.json`);
  if (fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < 6 * 3600_000) return JSON.parse(fs.readFileSync(file, "utf8"));
  // Сначала обычная загрузка: если отвечает защита от ботов — дальше не идём (ни браузером, ни как-то ещё).
  const plainLoad = await viaFetch(u);
  if (plainLoad.guard) return { ...plainLoad, text: "Performing security verification (защита от ботов)", html: "" };
  let p = opt.browser ? await viaBrowser(u) : plainLoad;
  // Мало текста (страница рисует его скриптом) или ошибка без защиты от ботов — пробуем браузер.
  if (!opt.browser && (p.status >= 400 || p.status === 0 || p.text.length < 600) && !BLOCKED.test(p.text)) {
    const b = await viaBrowser(u);
    if (b.text && b.text.length > p.text.length) p = b;
  }
  if (p.text && !p.guard) fs.writeFileSync(file, JSON.stringify(p));
  return p;
}

const p = await load(url);
const blocked = p.guard || (BLOCKED.test(p.text.slice(0, 2000)) && p.text.length < 3000);
console.log(`status ${p.status}${p.via ? ` (${p.via})` : ""} · ${p.final ?? url} · ${p.text.length} знаков · ${p.title ?? ""}`);
if (p.err) console.log(`ошибка: ${p.err}`);
if (blocked) {
  console.log("ЗАЩИТА ОТ БОТОВ — эту страницу не используем и не обходим (никакими инструментами). Возьми другую официальную страницу вуза или следующий вуз.");
  process.exit(0);
}

if (opt.check) {
  const text = norm(p.text);
  const ex = norm(opt.check).replace(/^[."'…\s]+|[."'…\s]+$/g, "");
  const parts = ex.split(/\s*(?:…|\.\.\.)\s*/).filter((x) => x.length >= 12);
  const ok = parts.length > 1 ? parts.every((x) => text.includes(x)) : text.includes(ex);
  console.log(ok ? "CHECK ok — цитата есть на странице" : "CHECK missing — такой цитаты нет: копируй дословно из вывода --grep");
  if (!ok && parts.length > 1) for (const x of parts) console.log(`  ${text.includes(x) ? "есть" : "НЕТ "}  ${x.slice(0, 90)}`);
} else if (opt.links) {
  const re = new RegExp(opt.links, "i");
  const seen = new Set();
  let n = 0;
  for (const m of (p.html ?? "").matchAll(/<a\b[^>]*href=["']([^"'#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let href;
    try {
      href = new URL(decode(m[1]), p.final ?? url).href;
    } catch {
      continue;
    }
    const label = plain(m[2]).slice(0, 90);
    if (seen.has(href) || !(re.test(href) || re.test(label))) continue;
    seen.add(href);
    console.log(`- ${label || "(без текста)"} → ${href}`);
    if (++n >= Number(opt.max ?? 40)) break;
  }
  if (!n) console.log("ссылок по шаблону нет");
} else if (opt.grep) {
  const re = new RegExp(opt.grep, "gi");
  const t = p.text;
  const spans = [];
  for (const m of t.matchAll(re)) {
    let s = Math.max(0, m.index - Math.floor(WIDTH / 2));
    let e = Math.min(t.length, m.index + m[0].length + Math.floor(WIDTH / 2));
    // Расширить до границ предложений, если они рядом.
    const before = t.lastIndexOf(". ", m.index);
    if (before >= 0 && m.index - before < WIDTH) s = before + 2;
    const after = t.indexOf(". ", m.index + m[0].length);
    if (after >= 0 && after - m.index < WIDTH) e = after + 1;
    const last = spans[spans.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else spans.push([s, e]);
  }
  if (!spans.length) console.log("совпадений нет");
  spans.slice(0, MAX).forEach(([s, e], i) => console.log(`[${i + 1}] ${t.slice(s, e).trim()}`));
  if (spans.length > MAX) console.log(`… ещё ${spans.length - MAX} (сузь --grep или --max=)`);
} else {
  console.log(p.text.slice(0, Number(opt.head ?? 1500)));
}
