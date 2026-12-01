"use client";

import { useMemo, useState } from "react";
import ItemForm from "@/components/activities/ItemForm";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { apiFetch } from "@/lib/auth";
import { track } from "@/lib/analytics";
import { update, useStore } from "@/lib/clientStore";
import {
  ACTIVITY_CATEGORIES, commonAppText, emptyItem, GRADE_RU, HONOR_CATEGORIES, itemHash, LEVELS, MAX_ITEMS, profilePatch,
  type ActivityItem, type ItemGrade, type ItemKind, type Letter,
} from "@/lib/activities";

const TONE: Record<Letter, string> = { A: "bg-green-soft text-green", B: "bg-green-soft text-green", C: "bg-primary-soft text-primary-ink", D: "bg-orange-soft text-orange-ink", E: "bg-red-soft text-red" };
// Примеры для пустого списка: нажатие открывает форму с уже выбранной категорией.
const EXAMPLES: Record<ItemKind, [string, string][]> = {
  activity: [["Клуб или кружок", "academic"], ["Волонтёрство", "leadership_service"], ["Спорт", "athletics"], ["IT-проект", "stem_research"], ["Помощь семье", "family"]],
  honor: [["Олимпиада", "olympiad"], ["Сертификат", "academic"], ["Стипендия", "scholarship"], ["Конкурс по искусству", "arts"]],
};

/** Активности и награды как в Common App: список, порядок, оценка A–E и экспорт. */
export default function ActivitiesPage() {
  const store = useStore();
  const [tab, setTab] = useState<ItemKind>("activity");
  const [editing, setEditing] = useState<ActivityItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const items = useMemo(() => store?.activities ?? [], [store?.activities]);
  const list = items.filter((i) => i.kind === tab);
  const count = (k: ItemKind) => items.filter((i) => i.kind === k).length;

  /** Сохранить список и поднять анкету (число активностей, уровень наград, лидерство), если список говорит больше. */
  function save(next: ActivityItem[]) {
    update((s) => {
      const patch = s.profile ? profilePatch(next, s.profile) : {};
      return { activities: next, ...(s.profile && Object.keys(patch).length ? { profile: { ...s.profile, ...patch } } : {}) };
    });
  }
  function upsert(it: ActivityItem) {
    const exists = items.some((i) => i.id === it.id);
    save(exists ? items.map((i) => (i.id === it.id ? { ...it, grade: i.grade } : i)) : [...items, it]);
    setEditing(null);
    if (!exists) track("activity_add", { kind: it.kind });
  }
  function remove(id: string) {
    if (!confirm("Удалить?")) return;
    save(items.filter((i) => i.id !== id));
    update((s) => ({ removed: [...(s.removed ?? []), id].slice(-300) }));
  }
  function move(id: string, dir: -1 | 1) {
    const same = items.filter((i) => i.kind === tab);
    const idx = same.findIndex((i) => i.id === id);
    const j = idx + dir;
    if (j < 0 || j >= same.length) return;
    [same[idx], same[j]] = [same[j], same[idx]];
    save([...items.filter((i) => i.kind !== tab), ...same]);
  }
  async function grade(it: ActivityItem) {
    setBusy(it.id);
    setNote(null);
    try {
      const r = await apiFetch("/api/ai/activity", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ item: it }) });
      const j = (await r.json().catch(() => ({}))) as { grade?: ItemGrade; limited?: boolean };
      if (!r.ok || !j.grade) throw new Error();
      update((s) => ({ activities: (s.activities ?? []).map((i) => (i.id === it.id ? { ...i, grade: j.grade } : i)) }));
      if (j.limited) setNote("Лимит ИИ-оценок на сегодня исчерпан — показана оценка по правилам.");
      track("activity_grade", { source: j.grade.source });
    } catch {
      setNote("Не получилось оценить. Попробуй ещё раз.");
    } finally {
      setBusy(null);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(commonAppText(items));
      setNote("Скопировано в формате Common App.");
    } catch {
      setNote("Не получилось скопировать — разреши доступ к буферу обмена.");
    }
  }
  const cat = (i: ActivityItem) => (i.kind === "activity" ? ACTIVITY_CATEGORIES : HONOR_CATEGORIES).find(([k]) => k === i.category)?.[1] ?? "";
  const full = count(tab) >= MAX_ITEMS[tab];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Активности и награды"
        lead="Как в Common App: до 10 активностей и 5 наград, самое важное — сверху. ИИ оценивает название и описание от A до E и подсказывает одно конкретное улучшение, но не переписывает текст за тебя. Список обновляет анкету: число активностей, уровень наград и лидерство."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="tabs-row" role="tablist">
          {(["activity", "honor"] as ItemKind[]).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className="chip px-4 py-2.5 text-sm" data-on={tab === k} onClick={() => { setTab(k); setEditing(null); }}>
              {k === "activity" ? `Активности: ${count(k)} из ${MAX_ITEMS[k]}` : `Награды: ${count(k)} из ${MAX_ITEMS[k]}`}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {items.length > 0 && <button className="btn-secondary py-2.5 text-sm" onClick={copy}>Скопировать для Common App</button>}
          {(list.length > 0 || editing) && <button className="btn-primary py-2.5 text-sm" disabled={full || Boolean(editing)} onClick={() => setEditing(emptyItem(tab))}><I.Plus size={18} /> {tab === "activity" ? "Активность" : "Награда"}</button>}
        </div>
      </div>
      {note && <p className="text-sm font-semibold" role="status">{note}</p>}
      {full && <p className="text-sm text-muted">В Common App помещается {MAX_ITEMS[tab]} — оставь самые сильные.</p>}

      {editing && !items.some((i) => i.id === editing.id) && (
        <section className="card"><h2 className="m-0 mb-3 text-lg font-extrabold">{tab === "activity" ? "Новая активность" : "Новая награда"}</h2><ItemForm item={editing} onSave={upsert} onCancel={() => setEditing(null)} /></section>
      )}

      {!list.length && !editing ? (
        <EmptyState
          icon={tab === "activity" ? <I.Target size={20} /> : <I.Award size={20} />}
          title={tab === "activity" ? "Активностей пока нет" : "Наград пока нет"}
          text={
            <>
              {tab === "activity"
                ? "Добавь всё, чем занимаешься вне уроков: клубы, проекты, волонтёрство, спорт, работу, помощь семье. Даже «помогаю младшим братьям с уроками» — это активность."
                : "Добавь олимпиады, конкурсы, сертификаты и стипендии — с уровнем: школа, город, область, страна, международный."}
              <span className="mt-3 flex flex-wrap gap-2">
                {EXAMPLES[tab].map(([label, category]) => (
                  <button key={label} type="button" className="chip px-3 py-2 text-sm" onClick={() => setEditing({ ...emptyItem(tab), category })}>
                    {label}
                  </button>
                ))}
              </span>
            </>
          }
          action={<button className="btn-primary py-2.5 text-sm" onClick={() => setEditing(emptyItem(tab))}><I.Plus size={18} /> {tab === "activity" ? "Добавить активность" : "Добавить награду"}</button>}
        />
      ) : (
        <ol className="space-y-3">
          {list.map((i, n) => {
            const stale = i.grade && i.grade.hash !== itemHash(i);
            if (editing?.id === i.id) return <li key={i.id} className="card"><ItemForm item={editing} onSave={upsert} onCancel={() => setEditing(null)} /></li>;
            return (
              <li key={i.id} className="card space-y-3 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-line-3 text-sm font-extrabold">{n + 1}</span>
                  <div className="min-w-0 flex-1">
                    <b className="block text-[16px] leading-snug" translate="no">{i.title}</b>
                    <span className="block text-sm text-muted"><span translate="no">{i.organization}</span>{i.organization ? " · " : ""}{cat(i)}{i.level ? ` · ${LEVELS.find(([k]) => k === i.level)?.[1]}` : ""}</span>
                    <span className="block text-xs text-muted">{i.grades.length ? `${i.grades.join(", ")} класс` : "классы не указаны"}{i.kind === "activity" && i.hoursPerWeek != null ? ` · ${i.hoursPerWeek} ч/нед` : ""}{i.kind === "activity" && i.weeksPerYear != null ? ` · ${i.weeksPerYear} нед/год` : ""}</span>
                  </div>
                  {i.grade && <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-2xl text-xl font-extrabold ${TONE[i.grade.overall]}`} title={GRADE_RU[i.grade.overall]} aria-label={`Итог ${i.grade.overall}`}>{i.grade.overall}</span>}
                </div>
                {i.description && <p className="text-sm text-body" translate="no">{i.description}</p>}
                {i.grade && (
                  <div className="space-y-1.5 rounded-2xl bg-line-3 p-3 text-sm">
                    {stale && <p className="text-xs font-semibold text-orange-ink">Текст изменился после оценки — оцени заново.</p>}
                    {i.grade.source === "rules" && <p className="text-xs text-muted">Оценка по правилам: ИИ сейчас недоступен.</p>}
                    <p><span className={`pill mr-1.5 ${TONE[i.grade.title]}`}>Название {i.grade.title}</span><span translate="no">{i.grade.titleTip}</span></p>
                    <p><span className={`pill mr-1.5 ${TONE[i.grade.description]}`}>Описание {i.grade.description}</span><span translate="no">{i.grade.descriptionTip}</span></p>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button className="btn-primary px-3.5 py-2 text-sm" disabled={busy === i.id} onClick={() => grade(i)}>{busy === i.id ? "Оцениваем…" : i.grade ? "Оценить заново" : "Оценить"}</button>
                  <button className="btn-secondary px-3.5 py-2 text-sm" onClick={() => setEditing(i)}>Изменить</button>
                  <button className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink hover:border-primary-mid disabled:opacity-40" disabled={n === 0} onClick={() => move(i.id, -1)} aria-label="Выше"><I.ChevronUp size={18} /></button>
                  <button className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink hover:border-primary-mid disabled:opacity-40" disabled={n === list.length - 1} onClick={() => move(i.id, 1)} aria-label="Ниже"><I.ChevronDown size={18} /></button>
                  <button className="ml-auto inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-semibold text-muted hover:text-red" onClick={() => remove(i.id)}>Удалить</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {items.some((i) => i.grade) && <p className="text-xs text-muted">Шкала: A — отлично и хорошо написано, B — хорошо, есть небольшие пробелы, C — базово, D — расплывчато или не хватает фактов, E — нужно переписать. Итог считает код: описание весит больше названия.</p>}
    </div>
  );
}
