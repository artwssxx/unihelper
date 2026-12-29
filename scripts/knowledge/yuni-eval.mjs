#!/usr/bin/env node
// Контрольные вопросы Юни против живого сайта: шлёт вопросы из data/knowledge/eval.json в <SITE>/api/chat
// (как обычный ученик, без входа) и проверяет ответы той же функцией, что админка (lib/yuniEval.ts).
// Запуск: SITE=https://unihelper.net node scripts/knowledge/yuni-eval.mjs [--limit=10] [--pause=4000]
//         [--lang=ru|uz|en] [--kind=fact|rule] [--ids=a,b] [--out=отчёт.json]
// У чата лимит 20 вопросов в день на клиента: скрипт его не обходит — не больше --limit (до 20) и стоп на 429.
// Полный прогон всех вопросов — в админке: /admin/ai → «Проверить Юни».
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const here = path.dirname(fileURLToPath(import.meta.url));
const { checkAnswer, evalMessages, evalSummary } = await tsImport("../../lib/yuniEval.ts", import.meta.url);

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith("--"))
    .map((a) => {
      const [k, ...v] = a.slice(2).split("=");
      return [k, v.join("=") || "1"];
    }),
);
const SITE = (args.site ?? process.env.SITE ?? "http://localhost:3000").replace(/\/$/, "");
const LIMIT = Math.min(20, Math.max(1, Number(args.limit ?? 10)));
const PAUSE = Math.max(0, Number(args.pause ?? 4000));
const file = JSON.parse(fs.readFileSync(path.join(here, "../../data/knowledge/eval.json"), "utf8"));

const ids = args.ids ? new Set(args.ids.split(",")) : null;
const picked = file.questions
  .filter((q) => (!ids || ids.has(q.id)) && (!args.lang || q.lang === args.lang) && (!args.kind || q.kind === args.kind))
  .slice(0, LIMIT);
if (!picked.length) {
  console.error("Нет вопросов под фильтр.");
  process.exit(1);
}
console.log(`${SITE}/api/chat — вопросов: ${picked.length} (лимит чата — 20 в день на клиента), пауза ${PAUSE} мс\n`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
for (const [i, q] of picked.entries()) {
  if (i) await sleep(PAUSE);
  const t0 = Date.now();
  let answer = "";
  let stop = false;
  try {
    const res = await fetch(`${SITE}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-uh-lang": q.lang },
      // Без profileId: лимит считается как у обычного клиента, мы его не обходим.
      body: JSON.stringify({ profile: file.profiles[q.profile], messages: evalMessages(q) }),
      signal: AbortSignal.timeout(90_000),
    });
    if (res.status === 429) {
      console.log("Лимит чата на сегодня исчерпан (429) — остановились.");
      stop = true;
    } else if (!res.ok) answer = "";
    else answer = (await res.text()).trim();
    if (res.headers.get("x-remaining") === "0") stop = true;
  } catch (e) {
    answer = "";
    console.log(`  ${q.id}: ${e?.name ?? "ошибка"} ${e?.message ?? ""}`);
  }
  if (stop && !answer) break;
  const ms = Date.now() - t0;
  const r = { id: q.id, lang: q.lang, kind: q.kind, q: q.q, ...checkAnswer(q, answer, file.common), answer, ms };
  results.push(r);
  const mark = r.status === "pass" ? "ПРОШЁЛ   " : r.status === "fail" ? "НЕ ПРОШЁЛ" : "ОШИБКА   ";
  console.log(`${mark} ${q.id} (${q.lang}, ${(ms / 1000).toFixed(1)} с, ${r.words} сл.)`);
  for (const why of r.reasons) console.log(`          - ${why}`);
  if (stop) {
    console.log("Лимит чата на сегодня исчерпан — остановились.");
    break;
  }
}
const s = evalSummary(results);
console.log(`\nИтог: ${s.pass} прошли, ${s.fail} не прошли, ${s.error} ошибок из ${s.total}.`);
if (args.out) {
  fs.writeFileSync(args.out, JSON.stringify({ site: SITE, at: new Date().toISOString(), summary: s, results }, null, 1) + "\n");
  console.log(`Отчёт: ${args.out}`);
}
process.exit(s.fail ? 1 : 0);
