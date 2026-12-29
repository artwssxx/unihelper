"use client";

import { useEffect, useState } from "react";
import { ChevronLeft } from "@/components/icons";
import { CoinUnlockButton } from "@/components/ProLock";
import { apiFetch } from "@/lib/auth";
import { track } from "@/lib/analytics";
import { update } from "@/lib/clientStore";
import { essayAssessment, paragraphs, templateFor, textHash, withVersion, wordCount, type DeepRead, type EssayCheck, type EssayDoc, type UniEssayReview } from "@/lib/essayKit";
import CheckPanel from "./CheckPanel";
import ReadPanel from "./ReadPanel";
import UniPanel, { type ProgramLite } from "./UniPanel";
import VersionsPanel from "./VersionsPanel";
import { fmtDate } from "./parts";

type Panel = "check" | "read" | "uni" | "versions";
const PANELS: [Panel, string][] = [["check", "Проверка"], ["read", "Глубокое чтение"], ["uni", "Под программы"], ["versions", "Версии"]];

/** Сохранить изменения эссе в хранилище (и в аккаунт). */
export function patchDoc(id: string, fn: (d: EssayDoc) => EssayDoc) {
  update((s) => ({ essayDocs: (s.essayDocs ?? []).map((d) => (d.id === id ? { ...fn(d), updatedAt: new Date().toISOString() } : d)) }));
}

export default function EssayEditor({ doc, programs, onBack }: { doc: EssayDoc; programs: ProgramLite[]; onBack: () => void }) {
  const [text, setText] = useState(doc.text);
  const [title, setTitle] = useState(doc.title);
  const [prompt, setPrompt] = useState(doc.prompt);
  const [limit, setLimit] = useState(doc.wordLimit ? String(doc.wordLimit) : "");
  const [panel, setPanel] = useState<Panel>(doc.check ? "check" : "check");
  const [busy, setBusy] = useState<Panel | null>(null);
  const [limited, setLimited] = useState<Partial<Record<Panel, boolean>>>({});
  const [err, setErr] = useState<string | null>(null);

  // Автосохранение: текст, название, тема и лимит.
  useEffect(() => {
    const wl = Number(limit) > 0 ? Math.min(5000, Math.round(Number(limit))) : null;
    if (text === doc.text && title === doc.title && prompt === doc.prompt && wl === doc.wordLimit) return;
    const t = setTimeout(() => patchDoc(doc.id, (d) => ({ ...d, text, title: title.trim() || "Эссе", prompt, wordLimit: wl })), 600);
    return () => clearTimeout(t);
  }, [text, title, prompt, limit, doc]);

  const words = wordCount(text);
  const wordLimit = Number(limit) > 0 ? Math.round(Number(limit)) : null;
  // Требования формы по шаблону темы: лимит в символах (UCAS, GKS) и короткая подсказка.
  const tpl = templateFor(prompt);
  const hash = textHash(text);
  const tooShort = text.trim().length < 50;

  async function call(mode: "check" | "read" | "uni", extra: Record<string, unknown> = {}) {
    const r = await apiFetch("/api/ai/essay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, prompt, text, wordLimit, ...extra }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error === "short" ? "Текст должен быть не короче 50 символов." : "Не получилось разобрать эссе. Попробуй ещё раз.");
    return j as { check?: EssayCheck; read?: DeepRead; reviews?: UniEssayReview[]; limited?: boolean };
  }

  async function run(mode: "check" | "read" | "uni", ids?: string[]) {
    setBusy(mode);
    setErr(null);
    setPanel(mode);
    try {
      if (mode === "uni") {
        const list = programs.filter((p) => ids?.includes(p.id)).map((p) => ({ id: p.id, name: p.name, university: p.university, country: p.country }));
        const j = await call("uni", { programs: list });
        setLimited((x) => ({ ...x, uni: Boolean(j.limited) }));
        patchDoc(doc.id, (d) => ({ ...d, text, uni: { ...(d.uni ?? {}), ...Object.fromEntries((j.reviews ?? []).map((r) => [r.programId, r])) } }));
      } else if (mode === "read") {
        const j = await call("read");
        setLimited((x) => ({ ...x, read: Boolean(j.limited) }));
        if (j.read) patchDoc(doc.id, (d) => ({ ...d, text, read: j.read }));
      } else {
        const j = await call("check");
        setLimited((x) => ({ ...x, check: Boolean(j.limited) }));
        const c = j.check;
        if (c) {
          patchDoc(doc.id, (d) => withVersion({ ...d, text, check: c }, c.score));
          // Ось «Эссе» в силе профиля: по ИИ-проверке (по правилам оценка слишком грубая).
          if (c.source === "ai") update((s) => (s.profile ? { profile: { ...s.profile, essays: essayAssessment(c.score) } } : {}));
        }
      }
      track("essay_review", { mode });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="-ml-1 inline-flex min-h-9 items-center gap-1 rounded-lg pr-2 text-sm font-bold text-primary hover:text-primary-ink" onClick={onBack}>
          <ChevronLeft size={18} /> Все эссе
        </button>
        <span className="text-xs text-muted">Сохраняется автоматически · {fmtDate(doc.updatedAt)}</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <section className="card space-y-3 self-start">
          <input className="w-full bg-transparent text-xl font-extrabold outline-none" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Название эссе" maxLength={80} translate="no" />
          <label className="block text-sm font-semibold">
            Тема эссе
            <textarea className="input mt-1.5 min-h-[64px] text-sm" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Вставь тему (prompt) из требований программы" translate="no" />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            Лимит слов
            <input className="input w-28 py-2" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="нет" />
          </label>
          <textarea className="input min-h-[380px] leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} placeholder="Вставь или пиши черновик. Абзацы разделяй пустой строкой." aria-label="Текст эссе" translate="no" />
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className={wordLimit && words > wordLimit ? "font-bold text-red" : "text-muted"}>{`${wordLimit ? `${words} из ${wordLimit} слов` : `${words} слов`} · абзацев: ${paragraphs(text).length}`}</span>
            {tpl?.charLimit != null && (
              <span className={text.length > tpl.charLimit || (tpl.charMin != null && text.trim().length > 0 && text.length < tpl.charMin) ? "font-bold text-red" : "text-muted"}>
                {`${text.length} из ${tpl.charLimit} символов с пробелами${tpl.charMin ? ` · минимум ${tpl.charMin}` : ""}`}
              </span>
            )}
          </div>
          {tpl?.note && <p className="text-[13px] text-muted">{tpl.note}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!!busy || tooShort} onClick={() => run("check")}>{busy === "check" ? "Проверяем… до 30 с" : "Проверить"}</button>
            <button className="btn-secondary" disabled={!!busy || tooShort} onClick={() => run("read")}>{busy === "read" ? "Читаем по абзацам…" : "Глубокое чтение"}</button>
          </div>
          {err && <p className="text-sm font-semibold text-red">{err}</p>}
          {Object.values(limited).some(Boolean) && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-orange-ink">
              Лимит ИИ-разборов на сегодня исчерпан.
              <CoinUnlockButton item="essay_check" onUnlocked={() => run(panel === "read" ? "read" : "check")} className="px-3 py-1.5 text-xs" />
            </div>
          )}
          <p className="text-xs text-muted">ИИ не пишет эссе за тебя: показывает, что работает и что усилить, с цитатами из твоего текста. Free — 3 разбора в день, Pro — 30.</p>
        </section>

        <section className="card space-y-4 self-start">
          <div className="tabs-row" role="tablist">
            {PANELS.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={panel === k} className="chip px-3.5 py-2 text-sm" data-on={panel === k} onClick={() => setPanel(k)}>{l}</button>
            ))}
          </div>
          {panel === "check" && (doc.check ? <CheckPanel check={doc.check} stale={doc.check.textHash !== hash} limited={limited.check} /> : <Empty busy={busy === "check"} text="Нажми «Проверить»: 6 критериев от 0 до 5 с цитатами из текста, ответ на тему, абзац, который стоит переработать, и одно главное исправление." />)}
          {panel === "read" && (doc.read ? <ReadPanel read={doc.read} text={text} stale={doc.read.textHash !== hash} limited={limited.read} /> : <Empty busy={busy === "read"} text="Глубокое чтение — как читает приёмная комиссия: роль и сила каждого абзаца, что он раскрывает о тебе, уникальность от 0 до 100, заезженные сюжеты и сильные строки." />)}
          {panel === "uni" && <UniPanel programs={programs} reviews={doc.uni ?? {}} hash={hash} busy={busy === "uni"} limited={limited.uni} onRun={(ids) => !tooShort && run("uni", ids)} />}
          {panel === "versions" && <VersionsPanel doc={{ ...doc, text }} onSave={() => patchDoc(doc.id, (d) => withVersion({ ...d, text }))} onRestore={(t) => { setText(t); patchDoc(doc.id, (d) => withVersion({ ...d, text: t })); }} />}
        </section>
      </div>
    </div>
  );
}

function Empty({ busy, text }: { busy: boolean; text: string }) {
  return busy ? <div className="h-40 animate-pulse rounded-2xl bg-line-3" aria-busy /> : <p className="text-sm text-muted">{text}</p>;
}
