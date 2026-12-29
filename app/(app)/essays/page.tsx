"use client";

import { useEffect, useMemo, useState } from "react";
import { Pen, Plus, Trash } from "@/components/icons";
import PageHeader from "@/components/ui/PageHeader";
import EssayEditor from "@/components/essays/EssayEditor";
import PracticePanel from "@/components/essays/PracticePanel";
import type { ProgramLite } from "@/components/essays/UniPanel";
import { fmtDate } from "@/components/essays/parts";
import { track } from "@/lib/analytics";
import { update, useStore } from "@/lib/clientStore";
import { TONE_CLASS, toneFor } from "@/lib/format";
import { BAND_RU, ESSAY_TEMPLATES, MAX_ESSAYS, migrateEssays, wordCount, type EssayDoc } from "@/lib/essayKit";
import { useContent } from "@/lib/useContent";

type Tab = "essays" | "practice";

/** Эссе: несколько черновиков с версиями и разборами + практика письма на каждый день. */
export default function EssaysPage() {
  const store = useStore();
  const { programs: PROGRAMS } = useContent();
  const [tab, setTab] = useState<Tab>("essays");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Адрес: ?id=<эссе> или ?tab=practice — можно вернуться на тот же экран.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("tab") === "practice") setTab("practice");
    if (q.get("id")) setOpenId(q.get("id"));
  }, []);
  const go = (next: { tab?: Tab; id?: string | null }) => {
    const t = next.tab ?? tab;
    const id = next.id === undefined ? openId : next.id;
    setTab(t);
    setOpenId(id);
    const q = new URLSearchParams();
    if (t === "practice") q.set("tab", "practice");
    if (id && t === "essays") q.set("id", id);
    history.replaceState(null, "", `/essays${q.toString() ? `?${q}` : ""}`);
  };

  // Старый формат (список версий без названий) → эссе с историей, один раз.
  useEffect(() => {
    if (store && !store.essayDocs && store.essays?.length) update((s) => ({ essayDocs: migrateEssays(s.essays ?? []) }));
  }, [store]);

  const docs = useMemo(() => [...(store?.essayDocs ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [store?.essayDocs]);
  const programs: ProgramLite[] = useMemo(() => {
    const all = [...PROGRAMS, ...(store?.customUnis ?? [])];
    return (store?.myPrograms ?? []).map((id) => all.find((p) => p.id === id)).filter(Boolean).map((p) => ({ id: p!.id, name: p!.name, university: p!.university, country: String(p!.country) }));
  }, [PROGRAMS, store?.customUnis, store?.myPrograms]);
  const open = docs.find((d) => d.id === openId);

  function create(tplId: string) {
    const t = ESSAY_TEMPLATES.find((x) => x.id === tplId) ?? ESSAY_TEMPLATES[ESSAY_TEMPLATES.length - 1];
    const doc: EssayDoc = { id: `e-${Date.now().toString(36)}`, title: t.title, prompt: t.prompt, wordLimit: t.wordLimit, text: "", updatedAt: new Date().toISOString(), versions: [] };
    update((s) => ({ essayDocs: [...(s.essayDocs ?? []), doc].slice(-MAX_ESSAYS) }));
    setCreating(false);
    track("essay_create", { template: t.id });
    go({ tab: "essays", id: doc.id });
  }
  function remove(id: string) {
    if (!confirm("Удалить эссе вместе с версиями и разборами?")) return;
    update((s) => ({ essayDocs: (s.essayDocs ?? []).filter((d) => d.id !== id), removed: [...(s.removed ?? []), id].slice(-300) }));
  }

  if (open && tab === "essays") return <EssayEditor key={open.id} doc={open} programs={programs} onBack={() => go({ id: null })} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Эссе, которые звучат как ты"
        lead="Проверка по 6 критериям с цитатами из текста, чтение по абзацам глазами приёмной комиссии, сверка с тем, что ждёт программа, история версий и ежедневная практика. ИИ не пишет текст за тебя."
      />

      <div className="tabs-row" role="tablist">
        <button role="tab" aria-selected={tab === "essays"} className="chip px-4 py-2.5 text-sm" data-on={tab === "essays"} onClick={() => go({ tab: "essays", id: null })}>{`Мои эссе: ${docs.length}`}</button>
        <button role="tab" aria-selected={tab === "practice"} className="chip px-4 py-2.5 text-sm" data-on={tab === "practice"} onClick={() => go({ tab: "practice", id: null })}>Практика дня</button>
      </div>

      {tab === "practice" ? <PracticePanel /> : (
        <>
          {(creating || !docs.length) && (
            <section className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="m-0 text-xl font-extrabold">Новое эссе</h2>
                {creating && docs.length > 0 && <button type="button" className="inline-flex min-h-9 items-center px-1 text-sm font-bold text-muted hover:text-ink" onClick={() => setCreating(false)}>Отмена</button>}
              </div>
              <p className="text-sm text-body">Выбери тему — темы Common App и вопросы UCAS взяты дословно с официальных сайтов, лимиты слов и символов подставятся сами. Тему можно поменять в редакторе.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {ESSAY_TEMPLATES.map((t) => (
                  <button key={t.id} type="button" className="chip text-left" onClick={() => create(t.id)}>
                    <b className="block text-[15px]">{t.title}</b>
                    <span className="block text-xs font-normal text-muted">{t.prompt ? (t.prompt.length > 110 ? `${t.prompt.slice(0, 110).replace(/\s+\S*$/, "")}…` : t.prompt) : "Вставишь свою тему"}{t.wordLimit ? ` · до ${t.wordLimit} слов` : t.charLimit ? ` · до ${t.charLimit} символов` : ""}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {docs.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="m-0 text-xl font-extrabold">Мои эссе</h2>
                {!creating && docs.length < MAX_ESSAYS && <button className="btn-primary py-2.5 text-sm" onClick={() => setCreating(true)}><Plus size={18} /> Новое эссе</button>}
              </div>
              <ul className="grid gap-3 md:grid-cols-2">
                {docs.map((d) => (
                  <li key={d.id} className="card flex flex-col gap-2 p-4">
                    <button type="button" className="text-left" onClick={() => go({ id: d.id })}>
                      <div className="flex items-start justify-between gap-2">
                        <b className="flex items-center gap-2 text-[16px]"><Pen size={16} /> <span translate="no">{d.title}</span></b>
                        {d.check ? <span className={`pill flex-none ${TONE_CLASS[toneFor(d.check.score / 100)].soft}`}>{`${d.check.score} из 100 · ${BAND_RU[d.check.band]}`}</span> : <span className="pill flex-none bg-line-3 text-muted">не проверено</span>}
                      </div>
                      {d.prompt && <p className="mt-1 line-clamp-2 text-sm text-body" translate="no">{d.prompt}</p>}
                      <p className="mt-1.5 text-xs text-muted">{`${d.wordLimit ? `${wordCount(d.text)} из ${d.wordLimit} слов` : `${wordCount(d.text)} слов`} · версий: ${d.versions.length} · ${fmtDate(d.updatedAt)}`}</p>
                    </button>
                    <div className="mt-auto flex items-center gap-2 pt-1">
                      <button className="btn-secondary px-4 py-2 text-sm" onClick={() => go({ id: d.id })}>Открыть</button>
                      <button className="ml-auto inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-semibold text-muted hover:text-red" onClick={() => remove(d.id)} aria-label={`Удалить эссе «${d.title}»`}><Trash size={16} /><span className="ml-1">Удалить</span></button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
