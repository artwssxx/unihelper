"use client";

import { useState } from "react";
import { ACTIVITY_CATEGORIES, DESC_MAX, DESC_WARN, HONOR_CATEGORIES, LEVELS, TITLE_MAX, TITLE_WARN, type ActivityItem, type Level } from "@/lib/activities";

/** Форма активности или награды: поля как в Common App, со счётчиками лимитов. */
export default function ItemForm({ item, onSave, onCancel }: { item: ActivityItem; onSave: (i: ActivityItem) => void; onCancel: () => void }) {
  const [x, setX] = useState(item);
  const set = (p: Partial<ActivityItem>) => setX((cur) => ({ ...cur, ...p }));
  const cats = x.kind === "activity" ? ACTIVITY_CATEGORIES : HONOR_CATEGORIES;
  const num = (v: string, max: number) => (v.trim() === "" ? null : Math.min(max, Math.max(0, Math.round(Number(v.replace(/\D/g, "")) || 0))));
  const counter = (n: number, warn: number, max: number) => <span className={`text-xs ${n > warn ? (n > max ? "text-red" : "text-orange-ink") : "text-muted"}`}>{n}/{warn}{n > warn ? ` (максимум ${max})` : ""}</span>;
  const ok = x.title.trim().length >= 2 && x.title.length <= TITLE_MAX && x.description.length <= DESC_MAX;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Категория
          <select className="input mt-1" value={x.category} onChange={(e) => set({ category: e.target.value })}>
            {cats.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Уровень
          <select className="input mt-1" value={x.level ?? ""} onChange={(e) => set({ level: (e.target.value || null) as Level | null })}>
            <option value="">{x.kind === "honor" ? "Выбери уровень" : "Не указан"}</option>
            {LEVELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold">
        <span className="flex items-center justify-between">{x.kind === "activity" ? "Роль и название" : "Название награды"} {counter(x.title.length, TITLE_WARN, TITLE_MAX)}</span>
        <input className="input mt-1" value={x.title} maxLength={TITLE_MAX} onChange={(e) => set({ title: e.target.value })} placeholder={x.kind === "activity" ? "Например: Основатель школьного клуба робототехники" : "Например: Призёр республиканской олимпиады по физике"} translate="no" />
      </label>
      <label className="block text-sm font-semibold">
        Организация
        <input className="input mt-1" value={x.organization} maxLength={120} onChange={(e) => set({ organization: e.target.value })} placeholder="Школа, клуб, НКО, компания" translate="no" />
      </label>
      <label className="block text-sm font-semibold">
        <span className="flex items-center justify-between">Описание {counter(x.description.length, DESC_WARN, DESC_MAX)}</span>
        <textarea className="input mt-1 min-h-[90px]" value={x.description} maxLength={DESC_MAX} onChange={(e) => set({ description: e.target.value })} placeholder="Что ты сделал и каков результат: глаголы действия и цифры. В Common App — до 150 символов." translate="no" />
      </label>
      <div>
        <span className="text-sm font-semibold">Классы</span>
        <div className="mt-1 flex flex-wrap gap-2">
          {[9, 10, 11, 12].map((g) => {
            const on = x.grades.includes(g);
            return <button key={g} type="button" className="chip px-3.5 py-2 text-sm" data-on={on} aria-pressed={on} onClick={() => set({ grades: on ? x.grades.filter((v) => v !== g) : [...x.grades, g].sort() })}>{g}</button>;
          })}
        </div>
      </div>
      {x.kind === "activity" && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Часов в неделю<input className="input mt-1" inputMode="numeric" value={x.hoursPerWeek ?? ""} onChange={(e) => set({ hoursPerWeek: num(e.target.value, 80) })} /></label>
          <label className="block text-sm font-semibold">Недель в году<input className="input mt-1" inputMode="numeric" value={x.weeksPerYear ?? ""} onChange={(e) => set({ weeksPerYear: num(e.target.value, 52) })} /></label>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={!ok} onClick={() => onSave({ ...x, title: x.title.trim(), organization: x.organization.trim(), description: x.description.trim(), updatedAt: new Date().toISOString() })}>Сохранить</button>
        <button className="btn-secondary" onClick={onCancel}>Отмена</button>
      </div>
    </div>
  );
}
