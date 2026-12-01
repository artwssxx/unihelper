// Лист-превью: все варианты на светлом и тёмном фоне.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [, , OUT, PNG, scale = "1"] = process.argv;
const f = (n) => readFileSync(`${OUT}/${n}`, "utf8").replace(/ width="\d+(\.\d+)?" height="\d+(\.\d+)?"/, "");
const cell = (n, label, bg, h = 220) => `<figure style="margin:0;background:${bg};border-radius:20px;padding:20px;display:flex;flex-direction:column;align-items:center;gap:10px"><div style="height:${h}px;display:flex;align-items:center;justify-content:center">${f(n).replace("<svg", `<svg style="height:${h}px;width:auto;max-width:100%"`)}</div><figcaption style="font:600 13px system-ui;color:${bg === "#111834" ? "#c9d0ea" : "#4a5270"}">${label}</figcaption></figure>`;
const html = `<html><body style="margin:0;background:#e9ecf4;padding:28px;font-family:system-ui;width:1400px;box-sizing:border-box">
<h1 style="font:800 28px system-ui;color:#111834;margin:0 0 18px">UniHelper — логотип</h1>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px">
${cell("unihelper-mascot.svg", "Маскот без надписи", "#ffffff", 300)}
${cell("unihelper-mascot-wordmark.svg", "Маскот + надпись", "#ffffff", 300)}
${cell("unihelper-mascot-wordmark-orange.svg", "Маскот + надпись (оранжевый акцент)", "#ffffff", 300)}
${cell("unihelper-mascot-wordmark-dark.svg", "Маскот + надпись, тёмный", "#111834", 300)}
${cell("unihelper-mark.svg", "Знак без надписи", "#ffffff", 200)}
${cell("unihelper-mark-dark.svg", "Знак на тёмном", "#111834", 200)}
</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px">
${cell("unihelper-horizontal.svg", "Горизонтальный (шапка сайта)", "#ffffff", 110)}
${cell("unihelper-horizontal-dark.svg", "Горизонтальный, тёмный", "#111834", 110)}
${cell("unihelper-wordmark.svg", "Только надпись", "#ffffff", 80)}
${cell("unihelper-wordmark-dark.svg", "Только надпись, тёмный", "#111834", 80)}
</div>
<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:18px;margin-top:18px">
${cell("unihelper-icon-gradient.svg", "Иконка, градиент", "#ffffff", 150)}
${cell("unihelper-icon-light.svg", "Иконка, светлая", "#ffffff", 150)}
${cell("unihelper-icon-dark.svg", "Иконка, тёмная", "#ffffff", 150)}
${cell("unihelper-avatar-round.svg", "Аватар (Telegram)", "#ffffff", 150)}
<figure style="margin:0;background:#fff;border-radius:20px;padding:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px">
  <div style="display:flex;gap:14px;align-items:end">${[64, 32, 16].map((s) => f("unihelper-icon-gradient.svg").replace("<svg", `<svg style="width:${s}px;height:${s}px"`)).join("")}</div>
  <figcaption style="font:600 13px system-ui;color:#4a5270">Мелкие размеры: 64 / 32 / 16</figcaption></figure>
</div></body></html>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: +scale });
await p.setContent(html);
await p.screenshot({ path: PNG, fullPage: true });
await b.close();
