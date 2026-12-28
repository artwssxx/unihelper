"use client";

import { CONTROL_TYPES, controlValues, emptyApplication, FIELD_TYPE_LABEL, FIELD_TYPES, PREFILL, type ApplicationCfg, type Attachment, type Consent, type FieldType, type FormField, type Prefill } from "@/lib/eventForms";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";

// Конструктор заявки на ивент UniHelper (админка): владелец в боте, срок, пояснение, поля любых типов, согласия, оплата.
// Ветвления: поле можно показывать только при нужном ответе на вопрос выше (выбор или галочка). К вопросу, пояснению
// или согласию можно прикрепить документ (оферта, регламент) — у ученика это кнопка «Открыть».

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
    set({ fields: [...cfg.fields, { id: slug(type, cfg.fields.map((f) => f.id)), type, label: "", required: type !== "info", ...(type === "select" || type === "multiselect" || type === "grid" || type === "rank" ? { options: ["Вариант 1", "Вариант 2"] } : {}), ...(type === "grid" ? { rows: ["1", "2", "3"] } : {}) }] });
  const setConsent = (i: number, p: Partial<Consent>) => set({ consents: cfg.consents.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  // Копия поля (с тем же условием) — например, 4 поля «@username участника» для команды.
  const duplicate = (i: number) => {
    const f = cfg.fields[i];
    const copy: FormField = { ...f, id: slug(f.id.replace(/_\d+$/, ""), cfg.fields.map((x) => x.id)), label: f.label };
    set({ fields: [...cfg.fields.slice(0, i + 1), copy, ...cfg.fields.slice(i + 1)] });
  };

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
              <select className="input w-auto py-2 text-sm" value={f.type} onChange={(e) => setField(i, { type: e.target.value as FieldType, ...(["select", "multiselect", "grid", "rank"].includes(e.target.value) && !f.options?.length ? { options: ["Вариант 1", "Вариант 2"] } : {}), ...(e.target.value === "grid" && !f.rows?.length ? { rows: ["1", "2", "3"] } : {}) })} aria-label="Тип поля">
                {FIELD_TYPES.map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
              </select>
              {f.type !== "info" && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="h-4 w-4" checked={Boolean(f.required)} onChange={(e) => setField(i, { required: e.target.checked })} /> обязательное
                </label>
              )}
              <div className="ml-auto flex gap-1">
                <button type="button" className="btn-secondary min-h-9 px-2 py-1" aria-label="Копировать поле" title="Копировать поле" onClick={() => duplicate(i)}><I.Copy size={16} /></button>
                <button type="button" className="btn-secondary min-h-9 px-2 py-1" aria-label="Выше" disabled={i === 0} onClick={() => set({ fields: move(cfg.fields, i, -1) })}><I.ChevronUp size={16} /></button>
                <button type="button" className="btn-secondary min-h-9 px-2 py-1" aria-label="Ниже" disabled={i === cfg.fields.length - 1} onClick={() => set({ fields: move(cfg.fields, i, 1) })}><I.ChevronDown size={16} /></button>
                <button type="button" className="btn-secondary min-h-9 px-2 py-1 text-red" aria-label="Удалить поле" onClick={() => set({ fields: cfg.fields.filter((_, j) => j !== i) })}><I.Trash size={16} /></button>
              </div>
            </div>
            <input className="input font-normal" value={f.label} placeholder={f.type === "info" ? "Заголовок пояснения" : f.type === "checkbox" ? "Текст галочки, например «Есть ноутбук»" : "Вопрос, например «Почему хочешь участвовать?»"} onChange={(e) => setField(i, { label: e.target.value })} />
            {f.type === "grid" && (
              <>
                <label className="block text-xs font-semibold text-muted">
                  Строки сетки — по строке (например приоритеты 1, 2, 3 или вопросы)
                  <textarea className="input mt-1 min-h-20 text-sm font-normal text-ink" value={(f.rows ?? []).join("\n")} onChange={(e) => setField(i, { rows: e.target.value.split("\n").map((x) => x.trimStart()).filter((x, k, a) => x || k < a.length - 1) })} />
                </label>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="h-4 w-4" checked={Boolean(f.oneColumn)} onChange={(e) => setField(i, { oneColumn: e.target.checked || undefined })} />
                  Каждый вариант — только в одной строке (не больше одного ответа в столбце)
                </label>
              </>
            )}
            {(f.type === "select" || f.type === "multiselect" || f.type === "grid" || f.type === "rank") && (
              <label className="block text-xs font-semibold text-muted">
                {f.type === "grid" ? "Варианты (столбцы) — по строке" : f.type === "rank" ? "Что расставить по приоритету — по строке (темы, комитеты)" : "Варианты — по строке"}
                <textarea className="input mt-1 min-h-20 text-sm font-normal text-ink" value={(f.options ?? []).join("\n")} onChange={(e) => setField(i, { options: e.target.value.split("\n").map((x) => x.trimStart()).filter((x, k, a) => x || k < a.length - 1) })} />
              </label>
            )}
            {f.type === "rank" && (
              <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                Сколько мест расставить
                <input
                  type="number"
                  min={1}
                  max={(f.options ?? []).length || 40}
                  className="input w-24 py-2 text-sm"
                  placeholder="все"
                  value={f.rankTop ?? ""}
                  onChange={(e) => setField(i, { rankTop: e.target.value ? Math.max(1, Math.floor(Number(e.target.value))) : undefined })}
                />
                <span className="text-xs font-normal text-muted">пусто — все варианты по порядку; например 3 — выбрать 3 из 6</span>
              </label>
            )}
            {f.type === "select" && (
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" className="h-4 w-4" checked={f.display === "buttons"} onChange={(e) => setField(i, { display: e.target.checked ? "buttons" : undefined })} />
                Показывать большими кнопками (например «Есть команда» / «Участвую один»)
              </label>
            )}
            <ShowIfEditor f={f} before={cfg.fields.slice(0, i)} onChange={(showIf) => setField(i, { showIf })} />
            <AttachmentEditor value={f.attachment ?? null} onChange={(attachment) => setField(i, { attachment })} />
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
            <div className="w-full"><AttachmentEditor value={c.attachment ?? null} onChange={(attachment) => setConsent(i, { attachment })} hint="например оферта или регламент — ученик откроет его перед галочкой" /></div>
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

/** «Показывать, только если…»: вопрос выше (выбор или галочка) и нужные ответы. */
function ShowIfEditor({ f, before, onChange }: { f: FormField; before: FormField[]; onChange: (v: FormField["showIf"]) => void }) {
  const controls = before.filter((x) => CONTROL_TYPES.includes(x.type));
  if (!controls.length && !f.showIf) return null;
  const ctl = controls.find((x) => x.id === f.showIf?.field) ?? null;
  const values = f.showIf?.values ?? [];
  return (
    <div className="rounded-lg bg-line-3 p-2.5 text-sm">
      <label className="flex flex-wrap items-center gap-2 font-semibold">
        Показывать
        <select className="input w-auto py-1.5 text-sm" value={ctl?.id ?? ""} onChange={(e) => {
          const c = controls.find((x) => x.id === e.target.value);
          onChange(c ? { field: c.id, values: controlValues(c).slice(0, 1) } : null);
        }}>
          <option value="">всегда</option>
          {controls.map((c) => <option key={c.id} value={c.id}>{`если «${(c.label || c.id).slice(0, 40)}» —`}</option>)}
        </select>
      </label>
      {ctl && (
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="При каких ответах показывать">
          {controlValues(ctl).map((v) => (
            <button key={v} type="button" className="chip min-h-9 px-3 py-1 text-sm" data-on={values.includes(v)} aria-pressed={values.includes(v)}
              onClick={() => {
                const next = values.includes(v) ? values.filter((x) => x !== v) : [...values, v];
                onChange(next.length ? { field: ctl.id, values: next } : null);
              }}>
              {v}
            </button>
          ))}
        </div>
      )}
      {f.showIf && !ctl && <p className="mt-1 text-xs text-red">Вопрос для условия удалён или стоит ниже — выбери другой.</p>}
    </div>
  );
}

/** Документ организатора: загрузка (PDF или картинка до 4 МБ) или ссылка, и подпись кнопки. */
function AttachmentEditor({ value, onChange, hint = "оферта, регламент, положение — ученик откроет его кнопкой" }: { value: Attachment | null; onChange: (v: Attachment | null) => void; hint?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function upload(file: File) {
    setBusy(true);
    setErr("");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "docs");
    const r = await fetch("/api/admin/upload", { method: "POST", body: fd }).catch(() => null);
    const j = r?.ok ? ((await r.json()) as { url?: string }) : null;
    setBusy(false);
    if (j?.url) onChange({ url: j.url, name: value?.name || file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) || "Документ" });
    else setErr("Не получилось загрузить: нужен PDF, JPG, PNG или WEBP до 4 МБ.");
  }
  if (!value) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <label className="chip min-h-9 cursor-pointer px-3 py-1.5 text-sm">
          <I.FileDoc size={14} /> {busy ? "Загружаем…" : "Прикрепить документ"}
          <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
        <span>{hint}</span>
        {err && <span className="font-semibold text-red">{err}</span>}
      </div>
    );
  }
  return (
    <div className="grid gap-2 rounded-lg border border-line p-2.5 sm:grid-cols-[1fr_auto]">
      <label className="block text-xs font-semibold text-muted">
        Подпись кнопки
        <input className="input mt-1 text-sm font-normal text-ink" value={value.name} maxLength={120} placeholder="PDF-оферта и регламент" onChange={(e) => onChange({ ...value, name: e.target.value })} />
      </label>
      <div className="flex items-end gap-2">
        <a href={value.url} target="_blank" rel="noopener noreferrer" className="btn-secondary min-h-9 px-3 py-1.5 text-sm"><I.FileDoc size={14} /> Открыть</a>
        <button type="button" className="btn-secondary min-h-9 px-2 py-1 text-red" aria-label="Убрать документ" onClick={() => onChange(null)}><I.Trash size={16} /></button>
      </div>
    </div>
  );
}
