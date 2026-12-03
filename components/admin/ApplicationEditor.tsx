"use client";

import { emptyApplication, FIELD_TYPE_LABEL, FIELD_TYPES, PREFILL, type ApplicationCfg, type Consent, type FieldType, type FormField, type Prefill } from "@/lib/eventForms";
import { useEffect } from "react";
import * as I from "@/components/icons";

// Конструктор заявки на ивент UniHelper (админка): владелец в боте, срок, пояснение, поля любых типов, согласия, оплата.

const slug = (s: string, taken: string[]) => {
  const base = s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "field";
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}_${i}`;
  return id;
};
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => (v ? new Date(`${v}:00+05:00`).toISOString() : null);

export default function ApplicationEditor({ value, onChange }: { value: ApplicationCfg | null | undefined; onChange: (v: ApplicationCfg) => void }) {
  const cfg = value ?? emptyApplication();
  // Новый ивент «по заявке»: сразу кладём заготовку (имя, телефон, согласие), чтобы она сохранилась даже без правок.
  useEffect(() => {
    if (!value) onChange(cfg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const set = (p: Partial<ApplicationCfg>) => onChange({ ...cfg, ...p });
  const setField = (i: number, p: Partial<FormField>) => set({ fields: cfg.fields.map((f, j) => (j === i ? { ...f, ...p } : f)) });
  const move = <T,>(arr: T[], i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const a = [...arr];
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  };
  const addField = (type: FieldType) =>
    set({ fields: [...cfg.fields, { id: slug(type, cfg.fields.map((f) => f.id)), type, label: "", required: type !== "info", ...(type === "select" || type === "multiselect" ? { options: ["Вариант 1", "Вариант 2"] } : {}) }] });
  const setConsent = (i: number, p: Partial<Consent>) => set({ consents: cfg.consents.map((c, j) => (j === i ? { ...c, ...p } : c)) });

  return (
    <div className="space-y-5 rounded-2xl border border-line p-4 sm:col-span-2">
      <h3 className="text-base font-extrabold">Заявка на ивент</h3>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Владелец ивента в Telegram (@username или ID)
          <input className="input mt-1.5 font-normal" value={cfg.owner ?? ""} placeholder="@username" onChange={(e) => set({ owner: e.target.value.trim() })} />
          <span className="mt-1 block text-xs font-normal text-muted">Ему в бот приходят заявки с кнопками решения. Пусть напишет боту /start — тогда заявки дойдут; ждавшие пришлём сразу.</span>
        </label>
        <label className="block text-sm font-semibold">
          Приём заявок до (по Ташкенту)
          <input className="input mt-1.5 font-normal" type="datetime-local" value={toLocal(cfg.deadline)} onChange={(e) => set({ deadline: fromLocal(e.target.value) })} />
          <span className="mt-1 block text-xs font-normal text-muted">Пусто — до начала ивента.</span>
        </label>
        <label className="block text-sm font-semibold sm:col-span-2">
          Пояснение над формой
          <textarea className="input mt-1.5 min-h-20 font-normal" value={cfg.intro} onChange={(e) => set({ intro: e.target.value })} placeholder="Кого ждём, как проходит отбор, когда ответим" />
        </label>
      </div>

      <section className="space-y-3">
        <h4 className="text-sm font-extrabold">{`Поля формы · ${cfg.fields.length}`}</h4>
        {cfg.fields.map((f, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select className="input w-auto py-2 text-sm" value={f.type} onChange={(e) => setField(i, { type: e.target.value as FieldType, ...(["select", "multiselect"].includes(e.target.value) && !f.options?.length ? { options: ["Вариант 1", "Вариант 2"] } : {}) })} aria-label="Тип поля">
                {FIELD_TYPES.map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
              </select>
              {f.type !== "info" && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="h-4 w-4" checked={Boolean(f.required)} onChange={(e) => setField(i, { required: e.target.checked })} /> обязательное
                </label>
              )}
              <div className="ml-auto flex gap-1">
                <button type="button" className="btn-secondary min-h-9 px-2 py-1" aria-label="Выше" disabled={i === 0} onClick={() => set({ fields: move(cfg.fields, i, -1) })}><I.ChevronUp size={16} /></button>
                <button type="button" className="btn-secondary min-h-9 px-2 py-1" aria-label="Ниже" disabled={i === cfg.fields.length - 1} onClick={() => set({ fields: move(cfg.fields, i, 1) })}><I.ChevronDown size={16} /></button>
                <button type="button" className="btn-secondary min-h-9 px-2 py-1 text-red" aria-label="Удалить поле" onClick={() => set({ fields: cfg.fields.filter((_, j) => j !== i) })}><I.Trash size={16} /></button>
              </div>
            </div>
            <input className="input font-normal" value={f.label} placeholder={f.type === "info" ? "Заголовок пояснения" : f.type === "checkbox" ? "Текст галочки, например «Есть ноутбук»" : "Вопрос, например «Почему хочешь участвовать?»"} onChange={(e) => setField(i, { label: e.target.value })} />
            {(f.type === "select" || f.type === "multiselect") && (
              <label className="block text-xs font-semibold text-muted">
                Варианты — по строке
                <textarea className="input mt-1 min-h-20 text-sm font-normal text-ink" value={(f.options ?? []).join("\n")} onChange={(e) => setField(i, { options: e.target.value.split("\n").map((x) => x.trimStart()).filter((x, k, a) => x || k < a.length - 1) })} />
              </label>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="input text-sm font-normal" value={f.help ?? ""} placeholder={f.type === "info" ? "Текст пояснения" : "Подсказка под полем (необязательно)"} onChange={(e) => setField(i, { help: e.target.value || undefined })} />
              {["text", "phone", "email"].includes(f.type) ? (
                <select className="input text-sm" value={f.prefill ?? ""} onChange={(e) => setField(i, { prefill: (e.target.value || null) as Prefill | null })} aria-label="Подставлять из профиля">
                  <option value="">Не подставлять из профиля</option>
                  {Object.entries(PREFILL).map(([k, l]) => <option key={k} value={k}>{`Из профиля: ${l}`}</option>)}
                </select>
              ) : <span />}
            </div>
            <p className="text-[11px] text-muted">{`id: ${f.id}`}</p>
          </div>
        ))}
        <div className="flex flex-wrap gap-1.5">
          {FIELD_TYPES.map((t) => (
            <button key={t} type="button" className="chip min-h-9 px-3 py-1.5 text-sm" onClick={() => addField(t)}><I.Plus size={14} /> {FIELD_TYPE_LABEL[t]}</button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-extrabold">{`Согласия · ${cfg.consents.length}`}</h4>
        {cfg.consents.map((c, i) => (
          <div key={i} className="flex flex-wrap items-start gap-2 rounded-xl border border-line p-3">
            <textarea className="input min-h-16 flex-[1_1_260px] text-sm font-normal" value={c.text} placeholder="Например: «Согласен(на) на фото- и видеосъёмку на ивенте»" onChange={(e) => setConsent(i, { text: e.target.value })} />
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4" checked={c.required} onChange={(e) => setConsent(i, { required: e.target.checked })} /> обязательное</label>
            <button type="button" className="btn-secondary min-h-9 px-2 py-1 text-red" aria-label="Удалить согласие" onClick={() => set({ consents: cfg.consents.filter((_, j) => j !== i) })}><I.Trash size={16} /></button>
          </div>
        ))}
        <button type="button" className="chip min-h-9 px-3 py-1.5 text-sm" onClick={() => set({ consents: [...cfg.consents, { id: slug("consent", cfg.consents.map((x) => x.id)), text: "", required: true }] })}><I.Plus size={14} /> Согласие</button>
      </section>

      <section className="space-y-3">
        <label className="flex items-center gap-3 text-sm font-extrabold">
          <input type="checkbox" className="h-5 w-5" checked={cfg.payment.enabled} onChange={(e) => set({ payment: { ...cfg.payment, enabled: e.target.checked } })} />
          Платное участие (оплата переводом на карту, чек — вместе с заявкой)
        </label>
        {cfg.payment.enabled && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Сумма
              <input className="input mt-1.5 font-normal" type="number" min={0} value={cfg.payment.amount ?? ""} onChange={(e) => set({ payment: { ...cfg.payment, amount: e.target.value === "" ? null : Number(e.target.value) } })} />
            </label>
            <label className="block text-sm font-semibold">Валюта
              <input className="input mt-1.5 font-normal" value={cfg.payment.currency} maxLength={8} onChange={(e) => set({ payment: { ...cfg.payment, currency: e.target.value.toUpperCase() } })} />
            </label>
            <label className="block text-sm font-semibold">Номер карты
              <input className="input mt-1.5 font-normal" value={cfg.payment.card} inputMode="numeric" placeholder="8600 0000 0000 0000" onChange={(e) => set({ payment: { ...cfg.payment, card: e.target.value } })} />
            </label>
            <label className="block text-sm font-semibold">Получатель (имя на карте)
              <input className="input mt-1.5 font-normal" value={cfg.payment.holder} onChange={(e) => set({ payment: { ...cfg.payment, holder: e.target.value } })} />
            </label>
            <label className="block text-sm font-semibold sm:col-span-2">Пояснение к оплате
              <input className="input mt-1.5 font-normal" value={cfg.payment.note} placeholder="Например: в комментарии к переводу укажи имя участника" onChange={(e) => set({ payment: { ...cfg.payment, note: e.target.value } })} />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="h-4 w-4" checked={cfg.payment.receiptRequired} onChange={(e) => set({ payment: { ...cfg.payment, receiptRequired: e.target.checked } })} /> чек обязателен
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
