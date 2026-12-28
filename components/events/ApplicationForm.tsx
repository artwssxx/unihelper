"use client";

import { useMemo, useState } from "react";
import { apiFetch } from "@/lib/auth";
import type { EventItem } from "@/lib/content/events";
import type { useStore } from "@/lib/clientStore";
import { MAX_FILE, rankNeed, validateApplication, visibleFieldIds, type Answers, type ApplicationCfg, type Attachment, type FormField, type Prefill } from "@/lib/eventForms";
import { Check, Close, Copy, FileDoc } from "@/components/icons";
import EventText from "@/components/events/EventText";
import { TZ } from "@/components/ui/DateBadge";

// Заявка на ивент UniHelper: поля, которые задал организатор, согласия, оплата с чеком.
// Файлы загружаются сразу при выборе (каждый отдельно, до 4 МБ), заявка уходит владельцу ивента в Telegram.

export type MyApplication = {
  id: string; event_id: string; status: import("@/lib/eventForms").AppStatus; answers: Answers; reply: string | null;
  files: { field: string; name: string; size: number }[]; history: import("@/lib/eventForms").HistoryItem[]; created_at: string; updated_at: string;
};
type Store = NonNullable<ReturnType<typeof useStore>>;
type Uploaded = { field: string; path: string; name: string; size: number };

function prefillValue(p: Prefill | null | undefined, store: Store): string {
  if (!p) return "";
  const c = store.contact;
  const prof = store.profile;
  if (p === "name") return c?.fullName ?? "";
  if (p === "phone") return c?.phone ?? "";
  if (p === "email") return c?.email ?? "";
  if (p === "city") return prof?.city ?? "";
  if (p === "grade") return prof?.grade ? (prof.grade <= 11 ? `${prof.grade} класс` : `${prof.grade - 11} курс`) : "";
  return "";
}

export default function ApplicationForm({ e, store, prev, onClose, onDone }: { e: EventItem & { application: ApplicationCfg }; store: Store; prev: MyApplication | null; onClose: () => void; onDone: () => void }) {
  const cfg = e.application;
  const [answers, setAnswers] = useState<Answers>(() => {
    const init: Answers = {};
    for (const f of cfg.fields) {
      if (f.type === "info" || f.type === "file") continue;
      const was = prev?.answers[f.id];
      init[f.id] = was ?? (f.type === "multiselect" || f.type === "rank" ? [] : f.type === "grid" ? (f.rows ?? []).map(() => "") : f.type === "checkbox" ? false : prefillValue(f.prefill, store));
    }
    return init;
  });
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Файлы прошлой версии заявки остаются, пока их не заменили.
  const keptFromPrev = useMemo(() => (prev?.status === "cancelled" ? [] : prev?.files ?? []).filter((f) => !files.some((x) => x.field === f.field)), [prev, files]);
  // Ветвления: показываем только поля, условия которых выполнены текущими ответами.
  const visible = useMemo(() => visibleFieldIds(cfg, answers), [cfg, answers]);
  const allFiles = [...keptFromPrev.map((f) => ({ field: f.field })), ...files].filter((f) => f.field === "receipt" || visible.has(f.field));
  const set = (id: string, v: Answers[string]) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setErrors((x) => ({ ...x, [id]: "" }));
  };

  async function upload(field: string, file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE) return setErrors((x) => ({ ...x, [field]: "Файл больше 4 МБ — сожми фото или сохрани PDF меньше" }));
    setUploading(field);
    const fd = new FormData();
    fd.append("eventId", e.id);
    fd.append("field", field);
    fd.append("file", file);
    const r = await apiFetch("/api/events/apply/upload", { method: "POST", body: fd }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setUploading(null);
    if (!r?.ok || !j?.file) return setErrors((x) => ({ ...x, [field]: j?.error === "type" ? "Нужен JPG, PNG, WEBP или PDF до 4 МБ" : "Не получилось загрузить, попробуй ещё раз" }));
    setFiles((fs) => [...fs.filter((f) => f.field !== field), j.file as Uploaded]);
    setErrors((x) => ({ ...x, [field]: "" }));
  }

  async function submit() {
    setFail(null);
    const errs = validateApplication(cfg, answers, consents, allFiles);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSending(true);
    const r = await apiFetch("/api/events/apply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        eventId: e.id,
        answers: Object.fromEntries(Object.entries(answers).filter(([id]) => visible.has(id))),
        consents,
        files: [...files.map((f) => ({ field: f.field, path: f.path, name: f.name })), ...keptPaths(prev, keptFromPrev)].filter((f) => f.field === "receipt" || visible.has(f.field)),
      }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setSending(false);
    if (r?.ok) return onDone();
    if (j?.fields) setErrors(j.fields);
    setFail(j?.error === "closed" ? "Приём заявок закрыт." : j?.error === "decided" ? "По заявке уже есть решение — изменить её нельзя." : j?.error === "unauthorized" ? "Войди в аккаунт, чтобы подать заявку." : "Проверь поля, отмеченные красным, и попробуй ещё раз.");
  }

  const err = (id: string) => errors[id] ? <p className="mt-1 text-xs font-semibold text-red">{errors[id]}</p> : null;
  const until = cfg.deadline ? new Date(cfg.deadline) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(10,14,28,.5)] sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal aria-labelledby="apT" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[24px] bg-surface-solid p-5 sm:rounded-[24px] sm:p-6" onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="apT" className="text-xl font-extrabold leading-snug">{prev && prev.status !== "cancelled" ? "Изменить заявку" : "Заявка"}: <span translate="no">{e.title}</span></h2>
          <button className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted hover:bg-line-3" aria-label="Закрыть" onClick={onClose}><Close size={20} /></button>
        </div>
        {until && !Number.isNaN(until.getTime()) && (
          <p className="mt-1 text-sm text-muted">{`Приём заявок до ${until.toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: TZ })}`}</p>
        )}
        {prev?.status === "needs_info" && prev.reply && (
          <p className="mt-3 rounded-xl bg-orange-soft px-3 py-2 text-sm text-orange-ink-2"><b>Организатор просит уточнить:</b> <span translate="no">{prev.reply}</span></p>
        )}
        {cfg.intro && <div className="mt-3"><EventText text={cfg.intro} defaultOpen /></div>}

        <div className="mt-4 space-y-4">
          {cfg.fields.filter((f) => visible.has(f.id)).map((f) => (
            <FieldInput key={f.id} f={f} value={answers[f.id]} set={(v) => set(f.id, v)} err={err(f.id)}
              file={files.find((x) => x.field === f.id) ?? keptFromPrev.find((x) => x.field === f.id) ?? null}
              uploading={uploading === f.id} onFile={(file) => upload(f.id, file)} />
          ))}
        </div>

        {cfg.payment.enabled && (
          <section className="mt-5 rounded-2xl border border-line p-4" aria-label="Оплата">
            <h3 className="font-extrabold">Оплата участия</h3>
            {cfg.payment.amount != null && <p className="mt-1 text-lg font-extrabold">{`${Math.round(cfg.payment.amount).toLocaleString("ru-RU")} ${cfg.payment.currency}`}</p>}
            <p className="mt-2 text-sm text-body">Переведи оплату на карту и прикрепи чек — он уйдёт организатору вместе с заявкой.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="rounded-lg bg-line-3 px-3 py-2 text-base font-bold tracking-wider" translate="no">{cfg.payment.card}</code>
              <button type="button" className="btn-secondary min-h-9 px-3 py-1.5 text-sm" onClick={() => navigator.clipboard?.writeText(cfg.payment.card.replace(/\s/g, "")).then(() => setCopied(true)).catch(() => {})}>
                {copied ? <><Check size={14} /> Скопировано</> : <><Copy size={14} /> Скопировать</>}
              </button>
            </div>
            {cfg.payment.holder && <p className="mt-1 text-sm text-muted">Получатель: <span translate="no">{cfg.payment.holder}</span></p>}
            {cfg.payment.note && <p className="mt-1 text-sm text-body" translate="no">{cfg.payment.note}</p>}
            <FilePick label={cfg.payment.receiptRequired ? "Чек об оплате (обязательно)" : "Чек об оплате"} file={files.find((x) => x.field === "receipt") ?? keptFromPrev.find((x) => x.field === "receipt") ?? null}
              uploading={uploading === "receipt"} onFile={(file) => upload("receipt", file)} />
            {err("receipt")}
          </section>
        )}

        {cfg.consents.length > 0 && (
          <fieldset className="mt-5 space-y-2.5">
            <legend className="mb-1 text-sm font-extrabold">Согласия</legend>
            {cfg.consents.map((c) => (
              <div key={c.id}>
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none" checked={Boolean(consents[c.id])} onChange={(ev) => { setConsents((x) => ({ ...x, [c.id]: ev.target.checked })); setErrors((x) => ({ ...x, [`consent:${c.id}`]: "" })); }} />
                  <span><span translate="no">{c.text}</span>{c.required && <span className="text-red"> *</span>}</span>
                </label>
                {c.attachment && <div className="ml-8 mt-1.5"><DocButton a={c.attachment} /></div>}
                {err(`consent:${c.id}`)}
              </div>
            ))}
          </fieldset>
        )}

        {fail && <p className="mt-4 rounded-xl bg-red-soft px-3 py-2 text-sm font-semibold text-red">{fail}</p>}
        <div className="sticky bottom-0 mt-5 flex gap-2 bg-surface-solid pt-2">
          <button className="btn-secondary flex-1" onClick={onClose}>Отмена</button>
          <button className="btn-primary flex-1" disabled={sending || Boolean(uploading)} onClick={submit}>{sending ? "Отправляем…" : prev && prev.status !== "cancelled" ? "Отправить изменения" : "Отправить заявку"}</button>
        </div>
      </div>
    </div>
  );
}

/** Файлы прошлой версии (ученик их не видит путями — сервер сам знает, что сохранить): отправляем как есть по полю. */
function keptPaths(prev: MyApplication | null, kept: { field: string }[]): { field: string; path: string; name: string }[] {
  // Пути старых файлов клиенту не отдаются: сервер сохранит прежний файл поля, если для него пришла пометка keep.
  return prev ? kept.map((f) => ({ field: f.field, path: `keep:${f.field}`, name: "" })) : [];
}

function FieldInput({ f, value, set, err, file, uploading, onFile }: {
  f: FormField; value: Answers[string] | undefined; set: (v: Answers[string]) => void; err: React.ReactNode;
  file: { name: string } | null; uploading: boolean; onFile: (f: File | undefined) => void;
}) {
  const label = <>{f.label}{f.required && <span className="text-red"> *</span>}</>;
  const doc = f.attachment ? <div className="mt-1.5"><DocButton a={f.attachment} /></div> : null;
  const help = f.help || doc ? <>{f.help && <p className="mt-1 text-xs text-muted" translate="no">{f.help}</p>}{doc}</> : null;
  if (f.type === "info") return <div className="rounded-xl bg-line-3 px-3 py-2 text-sm text-body"><b translate="no">{f.label}</b>{f.help && <p className="mt-1 whitespace-pre-line" translate="no">{f.help}</p>}{doc}</div>;
  if (f.type === "file") return <div><FilePick label={f.label + (f.required ? " *" : "")} file={file} uploading={uploading} onFile={onFile} />{help}{err}</div>;
  // Выбор одного большими кнопками: «Есть команда (5 чел.)» / «Участвую один».
  if (f.type === "select" && f.display === "buttons") {
    const cur = typeof value === "string" ? value : "";
    const opts = f.options ?? [];
    return (
      <fieldset>
        <legend className="text-sm font-semibold" translate="no">{label}</legend>
        <div className={`mt-2 grid gap-2 ${opts.length === 2 || opts.length === 4 ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`} role="radiogroup">
          {opts.map((o) => (
            <button key={o} type="button" role="radio" aria-checked={cur === o} onClick={() => set(o)}
              className={`min-h-14 rounded-2xl border-2 px-3 py-2.5 text-center text-sm font-bold leading-snug transition-colors ${cur === o ? "border-primary bg-primary text-white" : "border-line bg-surface text-ink hover:border-primary"}`}>
              <span translate="no">{o}</span>
            </button>
          ))}
        </div>
        {help}{err}
      </fieldset>
    );
  }
  // Telegram: «@» уже стоит, ученик пишет только имя пользователя.
  if (f.type === "telegram") {
    const v = typeof value === "string" ? value.replace(/^@/, "") : "";
    return (
      <label className="block text-sm font-semibold">
        <span translate="no">{label}</span>
        <span className="mt-1.5 flex items-center gap-1 rounded-xl border border-line bg-surface px-3 focus-within:border-primary">
          <span className="font-bold text-primary" aria-hidden>@</span>
          <input className="min-w-0 flex-1 bg-transparent py-2.5 font-normal outline-none" value={v} placeholder={f.placeholder ?? "username"} maxLength={40}
            autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(ev) => set(ev.target.value.trim().replace(/^@/, "") ? `@${ev.target.value.trim().replace(/^@/, "")}` : "")} />
        </span>
        {help}{err}
      </label>
    );
  }
  if (f.type === "checkbox")
    return (
      <div>
        <label className="flex items-start gap-3 text-sm font-semibold">
          <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none" checked={value === true} onChange={(ev) => set(ev.target.checked)} />
          <span translate="no">{label}</span>
        </label>
        {help}{err}
      </div>
    );
  // Сетка: строки (например приоритеты 1–6), в каждой — один вариант. На телефоне — блоками, не широкой таблицей.
  if (f.type === "grid") {
    const rows = f.rows ?? [];
    const cur = Array.isArray(value) ? value : [];
    const pick = (i: number, o: string) => set(rows.map((_, k) => (k === i ? (cur[k] === o ? "" : o) : cur[k] ?? "")));
    return (
      <fieldset>
        <legend className="text-sm font-semibold" translate="no">{label}</legend>
        {f.oneColumn && <p className="mt-1 text-xs text-muted">Каждый вариант можно выбрать только в одной строке.</p>}
        <div className="mt-2 space-y-2">
          {rows.map((r, i) => (
            <div key={i} role="radiogroup" aria-label={r} className="rounded-xl border border-line p-2.5">
              <div className="text-xs font-bold text-muted" translate="no">{r}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(f.options ?? []).map((o) => {
                  const on = cur[i] === o;
                  const taken = Boolean(f.oneColumn) && !on && cur.some((x, k) => k !== i && x === o);
                  return (
                    <button key={o} type="button" role="radio" aria-checked={on} disabled={taken} className="chip min-h-9 px-3 py-1.5 text-sm disabled:opacity-40" data-on={on} onClick={() => pick(i, o)}>
                      <span translate="no">{o}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {help}{err}
      </fieldset>
    );
  }
  // Приоритет: варианты нажимают по порядку — номер места появляется у варианта; повторное нажатие убирает его.
  if (f.type === "rank") {
    const opts = f.options ?? [];
    const cur = Array.isArray(value) ? value : [];
    const need = rankNeed(f);
    const toggle = (o: string) => set(cur.includes(o) ? cur.filter((x) => x !== o) : cur.length < need ? [...cur, o] : cur);
    return (
      <fieldset>
        <legend className="text-sm font-semibold" translate="no">{label}</legend>
        <p className="mt-1 text-xs text-muted">{need < opts.length ? `Нажимай по порядку, начиная с самого желанного. Выбери ${need}.` : "Нажимай по порядку, начиная с самого желанного. Нажми ещё раз, чтобы убрать."}</p>
        <div className="mt-2 space-y-2">
          {opts.map((o) => {
            const pos = cur.indexOf(o);
            const full = pos < 0 && cur.length >= need;
            return (
              <button
                key={o}
                type="button"
                aria-pressed={pos >= 0}
                disabled={full}
                onClick={() => toggle(o)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold disabled:opacity-40 ${pos >= 0 ? "border-primary bg-primary-soft text-primary-ink" : "border-line bg-surface text-ink hover:border-primary-mid"}`}
              >
                <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-extrabold ${pos >= 0 ? "bg-primary text-white" : "border-2 border-dashed border-line"}`}>{pos >= 0 ? pos + 1 : ""}</span>
                <span className="min-w-0 flex-1" translate="no">{o}</span>
              </button>
            );
          })}
        </div>
        {cur.length > 0 && (
          <button type="button" className="mt-2 min-h-9 text-sm font-semibold text-primary" onClick={() => set([])}>Сбросить порядок</button>
        )}
        {help}{err}
      </fieldset>
    );
  }
  if (f.type === "multiselect") {
    const cur = Array.isArray(value) ? value : [];
    return (
      <fieldset>
        <legend className="text-sm font-semibold" translate="no">{label}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(f.options ?? []).map((o) => (
            <button key={o} type="button" className="chip min-h-9 px-3 py-1.5 text-sm" data-on={cur.includes(o)} aria-pressed={cur.includes(o)} onClick={() => set(cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o])}>
              <span translate="no">{o}</span>
            </button>
          ))}
        </div>
        {help}{err}
      </fieldset>
    );
  }
  const v = typeof value === "string" ? value : "";
  const common = { className: "input mt-1.5", value: v, placeholder: f.placeholder, onChange: (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(ev.target.value) };
  return (
    <label className="block text-sm font-semibold">
      <span translate="no">{label}</span>
      {f.type === "textarea" ? <textarea {...common} className="input mt-1.5 min-h-24 font-normal" maxLength={4000} />
        : f.type === "select" ? (
          <select {...common}>
            <option value="">Выбери…</option>
            {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : (
          <input {...common} maxLength={300}
            type={f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.type === "url" ? "url" : f.type === "date" ? "date" : "text"}
            inputMode={f.type === "number" ? "decimal" : f.type === "phone" ? "tel" : undefined}
            autoComplete={f.prefill === "name" ? "name" : f.prefill === "phone" ? "tel" : f.prefill === "email" ? "email" : undefined} />
        )}
      {help}{err}
    </label>
  );
}

function FilePick({ label, file, uploading, onFile }: { label: string; file: { name: string } | null; uploading: boolean; onFile: (f: File | undefined) => void }) {
  return (
    <div className="mt-2 text-sm">
      <span className="font-semibold" translate="no">{label}</span>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <label className="btn-secondary min-h-9 cursor-pointer px-3 py-1.5 text-sm">
          {uploading ? "Загружаем…" : file ? "Заменить файл" : "Прикрепить файл"}
          <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploading} onChange={(ev) => onFile(ev.target.files?.[0])} />
        </label>
        {file && <span className="inline-flex items-center gap-1 text-xs font-semibold text-green"><Check size={14} /><span translate="no">{file.name}</span></span>}
      </div>
      <p className="mt-1 text-xs text-muted">JPG, PNG, WEBP или PDF, до 4 МБ.</p>
    </div>
  );
}

/** Документ организатора (оферта, регламент): открывается в новой вкладке. */
function DocButton({ a }: { a: Attachment }) {
  return (
    <a href={a.url} target="_blank" rel="noopener noreferrer" className="btn-secondary min-h-9 px-3 py-1.5 text-sm">
      <FileDoc size={15} /> <span translate="no">{a.name}</span>
    </a>
  );
}
