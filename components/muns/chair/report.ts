"use client";

import {
  AMEND_STAGE_LABEL, ATTENDANCE_LABEL, AWARD_LABEL, LOG_LABEL, RES_STAGE_LABEL, delName, delegationStats, fmtClock, motionText, quorumInfo, resLabel,
  type ChairSession,
} from "@/lib/munChair";
import { hasFlag } from "@/lib/munNations";

// Отчёт о заседании для печати (или «Сохранить как PDF» в окне печати браузера): состав и явка, статистика
// делегаций, награды, документы и поправки, моушены, голосования, заметки чеира и журнал. Открывается в новом
// окне со своими стилями — не зависит от вида сайта и печатается на A4.

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const time = (ms: number) => new Date(ms).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
const date = (ms: number) => new Date(ms).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });

export function reportHtml(s: ChairSession, origin: string): string {
  const q = quorumInfo(s);
  const stats = delegationStats(s);
  const att = new Map(s.delegations.map((d) => [d.id, d.attendance]));
  const flag = (iso: string | null, name: string) =>
    iso && hasFlag(iso)
      ? `<img class="flag" src="${esc(origin)}/flags/${esc(iso.toLowerCase())}.svg" alt="">`
      : `<span class="flag ini">${esc((name.match(/\p{L}/gu) ?? ["?"]).slice(0, 2).join("").toUpperCase())}</span>`;
  const awards = stats.filter((r) => r.award);
  const decided = s.motions.filter((m) => m.status === "passed" || m.status === "failed");
  const votes = s.votes.filter((v) => v.status === "closed" && v.result);
  const notes = stats.filter((r) => s.notes[r.id]);

  const rows = stats
    .map(
      (r, i) => `<tr>
  <td class="n">${i + 1}</td>
  <td class="del">${flag(r.iso, r.name)}<span>${esc(r.name)}${r.observer ? ' <small>obs</small>' : ""}</span></td>
  <td>${esc(ATTENDANCE_LABEL[att.get(r.id) ?? "absent"])}</td>
  <td class="n">${r.speeches}</td><td class="n">${fmtClock(r.ms)}</td><td class="n">${r.pois}</td><td class="n">${r.points + r.replies}</td>
  <td class="n">${r.motions ? `${r.motionsPassed}/${r.motions}` : "0"}</td><td class="n">${r.amendments}</td><td class="n">${r.sponsored}/${r.signed}</td>
  <td class="n">${r.avg ?? "—"}</td><td>${r.award ? esc(AWARD_LABEL[r.award]) : ""}</td>
</tr>`,
    )
    .join("");

  const docs = s.resolutions
    .map((r) => {
      const v = r.voteId ? s.votes.find((x) => x.id === r.voteId) : null;
      const res = v?.result ? ` — за ${v.result.yes}, против ${v.result.no}, возд. ${v.result.abstain}${v.result.veto ? ", вето" : ""}` : "";
      const am = s.amendments
        .filter((a) => a.resId === r.id)
        .map((a) => {
          const av = a.voteId ? s.votes.find((x) => x.id === a.voteId) : null;
          return `<li><b>${esc(a.code)}</b> (${a.friendly ? "дружественная" : "недружественная"}${a.proposer ? `, ${esc(delName(s, a.proposer))}` : ""}) — ${esc(AMEND_STAGE_LABEL[a.stage])}${av?.result ? `: за ${av.result.yes}, против ${av.result.no}` : ""}<div class="q">${esc(a.text)}</div></li>`;
        })
        .join("");
      return `<li><b>${esc(resLabel(r))}</b> — ${esc(RES_STAGE_LABEL[r.stage])}${res}
  ${r.sponsors.length ? `<div class="muted">Авторы: ${esc(r.sponsors.map((id) => delName(s, id)).join(", "))}</div>` : ""}
  ${r.signatories.length ? `<div class="muted">Подписали: ${esc(r.signatories.map((id) => delName(s, id)).join(", "))}</div>` : ""}
  ${am ? `<ul class="sub">${am}</ul>` : ""}</li>`;
    })
    .join("");

  const section = (title: string, body: string) => (body ? `<h2>${esc(title)}</h2>${body}` : "");
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(s.committee)} — отчёт</title>
<style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; }
body { font: 12px/1.45 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #0b0e16; margin: 0; padding: 24px; }
h1 { font-size: 24px; margin: 0; letter-spacing: -0.02em; }
h2 { font-size: 15px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 1.5px solid #0b0e16; text-transform: uppercase; letter-spacing: 0.06em; }
.meta { color: #4b5262; margin-top: 4px; }
.kpis { display: flex; gap: 10px; margin-top: 14px; flex-wrap: wrap; }
.kpis div { border: 1px solid #d6d9e0; border-radius: 6px; padding: 6px 10px; }
.kpis b { display: block; font-size: 16px; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 4px 5px; border-bottom: 1px solid #e4e6eb; text-align: left; vertical-align: middle; }
th { font-size: 10px; text-transform: uppercase; color: #4b5262; letter-spacing: 0.04em; }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
.del { display: flex; align-items: center; gap: 6px; }
.flag { width: 21px; height: 14px; object-fit: cover; border-radius: 2px; box-shadow: 0 0 0 1px #d6d9e0; flex-shrink: 0; }
.ini { display: inline-flex; align-items: center; justify-content: center; font: 700 8px ui-monospace, monospace; background: #eef3ff; }
ul { margin: 0; padding-left: 18px; } li { margin: 3px 0; }
.sub { margin-top: 4px; } .q { white-space: pre-line; color: #4b5262; }
.muted { color: #4b5262; } small { color: #6b7283; }
tr { break-inside: avoid; } h2 { break-after: avoid; }
.bar { position: sticky; top: 0; background: #fff; padding: 8px 0 14px; display: flex; gap: 8px; }
.bar button { font: inherit; font-weight: 700; padding: 8px 14px; border-radius: 6px; border: 1px solid #1f6fff; background: #1f6fff; color: #fff; cursor: pointer; }
@media print { .bar { display: none; } body { padding: 0; } }
</style></head><body>
<div class="bar"><button onclick="window.print()">Печать или PDF</button></div>
<h1>${esc(s.committee)}</h1>
<div class="meta">${[s.conference, s.agenda, date(s.createdAt)].filter(Boolean).map(esc).join(" · ")}</div>
<div class="kpis">
  <div>Делегаций<b>${q.members}${s.delegations.some((d) => d.observer) ? ` + ${s.delegations.filter((d) => d.observer).length} obs` : ""}</b></div>
  <div>Присутствуют<b>${q.present}</b></div>
  <div>Выступлений<b>${s.speeches.length}</b></div>
  <div>Моушенов<b>${decided.length}</b></div>
  <div>Голосований<b>${votes.length}</b></div>
  <div>Документов<b>${s.resolutions.length}</b></div>
</div>
${awards.length ? section("Награды (кандидаты)", `<ul>${awards.map((r) => `<li><b>${esc(AWARD_LABEL[r.award!])}</b> — ${esc(r.name)}</li>`).join("")}</ul>`) : ""}
${section("Делегации", `<table><thead><tr><th class="n">#</th><th>Делегация</th><th>Явка</th><th class="n">Выст.</th><th class="n">Время</th><th class="n">POI</th><th class="n">Points</th><th class="n">Моушены</th><th class="n">Попр.</th><th class="n">Авт./подп.</th><th class="n">Оценка</th><th>Награда</th></tr></thead><tbody>${rows}</tbody></table>`)}
${section("Документы", docs ? `<ul>${docs}</ul>` : "")}
${section("Моушены", decided.length ? `<ul>${decided.map((m) => `<li>${time(m.decidedAt ?? m.at)} — ${esc(motionText(s, m))}: <b>${m.status === "passed" ? "принят" : "отклонён"}</b> (за ${m.yes}, против ${m.no})</li>`).join("")}</ul>` : "")}
${section("Голосования", votes.length ? `<ul>${votes.map((v) => `<li>${time(v.decidedAt ?? v.at)} — ${esc(v.title)}: <b>${v.result!.passed ? "принят" : "не принят"}</b> (за ${v.result!.yes}, против ${v.result!.no}${v.type === "substantive" ? `, возд. ${v.result!.abstain}` : ""}; нужно ${v.result!.needed}${v.result!.veto ? "; вето" : ""})</li>`).join("")}</ul>` : "")}
${section("Заметки чеира", notes.length ? `<ul>${notes.map((r) => `<li><b>${esc(r.name)}</b><div class="q">${esc(s.notes[r.id])}</div></li>`).join("")}</ul>` : "")}
${section("Журнал", s.log.length ? `<ul>${s.log.slice(-120).map((l) => `<li>${time(l.at)} · ${esc(LOG_LABEL[l.kind])}${l.delegationId ? ` — ${esc(delName(s, l.delegationId))}` : ""}${l.text ? `: ${esc(l.text)}` : ""}</li>`).join("")}</ul>` : "")}
<p class="muted" style="margin-top:24px">Пульт чеира uniMUNs · ${esc(new Date().toLocaleString("ru-RU"))}</p>
</body></html>`;
}

/** Открыть отчёт в новом окне; заблокировано — скачать файлом. */
export function openReport(s: ChairSession) {
  const html = reportHtml(s, window.location.origin);
  const w = window.open("", "_blank");
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    return;
  }
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${s.committee}-report.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
