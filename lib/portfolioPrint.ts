import type { PortfolioSnapshot } from "./portfolio";

// Портфолио в PDF: одна HTML-страница для печати (приложение — expo-print, A4).
// Всегда светлая бумага: цвет шаблона — только акцент заголовков и полосы, чтобы PDF хорошо печатался.
// Только содержимое публичного снимка — то, что ученик сам решил показать. Весь текст экранируется.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
/** Ссылка печатается только http(s) с доменом — javascript: и прочее не попадёт в PDF. */
const safeUrl = (u: string) => (/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u.trim()) ? u.trim() : null);
const paras = (t: string) => t.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");

export type PrintOptions = {
  /** Адрес опубликованной страницы — внизу, чтобы читатель открыл живую версию. */
  url?: string | null;
  /** Подпись «Сделано в UniHelper» (если ученик её не скрыл). */
  badge?: string;
};

export function portfolioHtml(s: PortfolioSnapshot, opts: PrintOptions = {}): string {
  const accent = isHex(s.accent) ? s.accent : "#2F62E8";
  const serif = s.font === "serif";
  const body = s.sections
    .map((sec) => {
      let inner = "";
      if (sec.kind === "text" || sec.kind === "contact") inner = sec.text ? paras(sec.text) : "";
      else if (sec.kind === "list") inner = sec.items?.length ? `<ul>${sec.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
      else if (sec.kind === "skills") inner = sec.items?.length ? `<div class="tags">${sec.items.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : "";
      else if (sec.kind === "projects")
        inner = (sec.projects ?? []).map((p) => `<div class="proj"><h3>${esc(p.title)}</h3>${p.text ? paras(p.text) : ""}</div>`).join("");
      else if (sec.kind === "links")
        inner = (sec.links ?? [])
          .map((l) => ({ label: l.label, url: safeUrl(l.url) }))
          .filter((l): l is { label: string; url: string } => Boolean(l.url))
          .map((l) => `<li><b>${esc(l.label || l.url)}</b> — <a href="${esc(l.url)}">${esc(l.url)}</a></li>`)
          .join("");
      if (sec.kind === "links" && inner) inner = `<ul class="links">${inner}</ul>`;
      if (!inner) return "";
      return `<section><h2>${esc(sec.title)}</h2>${inner}</section>`;
    })
    .filter(Boolean)
    .join("");
  const url = opts.url && safeUrl(opts.url);
  const foot = [url ? `<a href="${esc(url)}">${esc(url.replace(/^https?:\/\//, ""))}</a>` : "", !s.hideBadge && opts.badge ? esc(opts.badge) : ""].filter(Boolean).join(" · ");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(s.name)}</title>
<style>
@page { size: A4; margin: 18mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #111834; font: 11pt/1.55 ${serif ? "Georgia, 'Times New Roman', serif" : "-apple-system, 'Segoe UI', Roboto, Arial, sans-serif"}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
header { border-left: 5px solid ${accent}; padding: 2mm 0 2mm 6mm; margin-bottom: 8mm; }
h1 { margin: 0; font-size: 24pt; line-height: 1.15; letter-spacing: -0.01em; }
.head { margin: 2mm 0 0; color: #566079; font-size: 12pt; }
section { margin: 0 0 6mm; break-inside: avoid; }
h2 { margin: 0 0 2mm; font-size: 10pt; letter-spacing: 0.08em; text-transform: uppercase; color: ${accent}; }
h3 { margin: 0 0 1mm; font-size: 11.5pt; }
p { margin: 0 0 2mm; }
ul { margin: 0; padding-left: 5mm; }
li { margin: 0 0 1mm; }
.links { list-style: none; padding: 0; }
.proj { margin: 0 0 3mm; padding: 3mm 4mm; border: 1px solid rgba(17,24,52,0.12); border-radius: 3mm; break-inside: avoid; }
.tags span { display: inline-block; margin: 0 1.5mm 1.5mm 0; padding: 0.8mm 2.6mm; border-radius: 10mm; border: 1px solid rgba(17,24,52,0.18); font-size: 10pt; }
a { color: ${accent}; text-decoration: none; word-break: break-all; }
footer { margin-top: 8mm; padding-top: 3mm; border-top: 1px solid rgba(17,24,52,0.12); color: #566079; font-size: 9pt; }
</style></head><body>
<header><h1>${esc(s.name)}</h1>${s.headline ? `<p class="head">${esc(s.headline)}</p>` : ""}</header>
${body}
${foot ? `<footer>${foot}</footer>` : ""}
</body></html>`;
}
