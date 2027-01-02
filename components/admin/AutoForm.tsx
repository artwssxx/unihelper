"use client";

import { useState, type ReactNode } from "react";
import { COUNTRIES, MAJORS } from "@/lib/profileSchema";
import * as I from "@/components/icons";
import ApplicationEditor from "./ApplicationEditor";
import LinesInput from "./LinesInput";
import type { ApplicationCfg } from "@/lib/eventForms";
import { eventFormat, eventWhen, FORMAT_LABEL, type EventFormat } from "@/lib/content/events";
import { startsAtOf } from "@/lib/eventWhen";

// Универсальная форма для объектов контента: строит поля по значению и подсказкам ниже.

type V = unknown;
type Obj = Record<string, V>;

const LABELS: Record<string, string> = {
  id: "ID (латиница, цифры, дефис)", name: "Программа / грант", university: "Вуз", country: "Страна", city: "Город",
  isLocal: "Узбекский вуз", isPartner: "Партнёр (платный)", majors: "Специальности", url: "Официальный сайт", qsRank: "Место в QS",
  acceptanceRate: "Acceptance rate (0–1)", typical: "Типичный профиль поступивших", gpa100: "GPA (из 100)", ielts: "IELTS", sat: "SAT",
  requirements: "Формальные требования", minIelts: "Мин. IELTS", minGpa100: "Мин. GPA (из 100)", satRequired: "SAT обязателен",
  tuitionUsd: "Обучение, $ в год", livingUsd: "Проживание, $ в год", funding: "Финансирование", type: "Тип", basis: "Основа",
  needBlindIntl: "Need-blind для иностранцев", availableToUz: "Доступно гражданам Узбекистана", note: "Примечание",
  weights: "Вес качественных компонентов (0–1)", essay: "Эссе", recommendations: "Рекомендации", interview: "Интервью",
  isFullGrant: "Полный грант", deadlineNote: "Сроки (текст)", verifiedAt: "Проверено экспертом (дата ISO или пусто)",
  title: "Название", organizer: "Организатор", location: "Место", online: "Онлайн", startsAt: "Начало (ISO-дата)", tags: "Направления (по строке): any, cs, engineering, business, economics, medicine, natural_sciences, ir, design или своё название",
  typeLabel: "Свой тип (при типе «Свой тип»), например «Конференция»", cover: "Обложка ивента (16:9 — показывается целиком, без обрезки)",
  registrationMode: "Регистрация", externalUrl: "Ссылка на регистрацию", capacity: "Мест", registered: "Записалось", questions: "Вопросы анкеты (по строке)",
  isPromoted: "Реклама (продвижение)", description: "Описание (русский — основное)",
  descriptionUz: "Описание на узбекском (по желанию — иначе на узбекском сайте будет русское)", descriptionEn: "Описание на английском (по желанию)", courseId: "Курс", minutes: "Минут", domains: "Темы мока (по строке)",
  summary: "Конспект (пункт на строку)", quiz: "ID вопросов мини-теста (по строке)", isPro: "Только Pro", videoId: "ID видео YouTube (из ссылки после v=)",
  excerpt: "Анонс (1–2 предложения)", category: "Тема", body: "Текст: абзацы через пустую строку, «## » — подзаголовок, «- » — пункт списка, «> » — цитата",
  readMinutes: "Минут чтения", publishedAt: "Дата публикации (ГГГГ-ММ-ДД)", author: "Автор", published: "Опубликовано",
};

const ENUMS: Record<string, { v: string; l: string }[]> = {
  country: COUNTRIES.map((c) => ({ v: c, l: c })),
  "funding.type": [{ v: "none", l: "нет" }, { v: "partial", l: "частичное" }, { v: "full", l: "полное" }],
  "funding.basis": [{ v: "need", l: "need-based" }, { v: "merit", l: "merit" }, { v: "government", l: "государственный" }, { v: "none", l: "—" }],
  type: [
    { v: "olympiad", l: "Олимпиада" }, { v: "volunteering", l: "Волонтёрство" }, { v: "summer_school", l: "Летняя школа" },
    { v: "hackathon", l: "Хакатон" }, { v: "webinar", l: "Вебинар" }, { v: "club", l: "Клуб / кейс" }, { v: "other", l: "Свой тип (поле ниже)" },
  ],
  registrationMode: [{ v: "unihelper", l: "через Unihelper (запись в один клик)" }, { v: "application", l: "по заявке с формой (решает владелец в боте)" }, { v: "external", l: "на сайте организатора" }],
  category: ["Гранты", "Тесты", "Эссе", "Стратегия", "Новости UniHelper"].map((x) => ({ v: x, l: x })),
  courseId: [{ v: "sat-math", l: "SAT Math" }, { v: "sat-rw", l: "SAT Reading & Writing" }, { v: "ielts-reading", l: "IELTS Reading" }, { v: "essays", l: "Эссе и гранты" }],
};

/** Поля, которые могут быть null: число или строка. */
const NULLABLE_NUM = new Set(["qsRank", "acceptanceRate", "gpa100", "ielts", "sat", "minIelts", "minGpa100", "seats"]);
const NULLABLE_STR = new Set(["url", "verifiedAt", "videoId", "photo", "telegram", "linkedin", "instagram", "email"]);
const NULLABLE_BOOL = new Set(["needBlindIntl"]);
const LONG = new Set(["description", "descriptionUz", "descriptionEn", "note", "deadlineNote", "excerpt", "body", "bio"]);
/** Поля ивента, которые рисует общий блок «Когда» или выбор формата. */
const EVENT_INNER = new Set(["noTime", "endDate", "endTime", "format"]);

type Lists = Record<string, () => Obj>;
type Enums = Record<string, { v: string; l: string }[]>;
/** Свой выбор пунктов для списка (например, чеиры из базы): add — дописать пункт, items — что уже в списке. */
export type Pickers = Record<string, (add: (item: Obj) => void, items: Obj[]) => ReactNode>;

/** labels — подписи полей для этого типа контента поверх общих (одно имя поля в разных типах значит разное).
 *  lists — списки объектов с редактором по пунктам (путь без номеров → заготовка пункта); enums — свои выпадающие списки. */
export default function AutoForm({ value, onChange, lockId, labels, lists, enums, pickers }: { value: Obj; onChange: (v: Obj) => void; lockId?: boolean; labels?: Record<string, string>; lists?: Lists; enums?: Enums; pickers?: Pickers }) {
  return <Fields obj={value} path="" onChange={onChange} lockId={lockId} labels={labels} lists={lists} enums={enums} pickers={pickers} />;
}

/** Путь поля без номеров пунктов: committees.0.chairs.1.name → committees.chairs.name. */
const bare = (p: string) => p.replace(/\.\d+(?=\.|$)/g, "");

function Fields({ obj, path, onChange, lockId, labels, lists, enums, pickers }: { obj: Obj; path: string; onChange: (v: Obj) => void; lockId?: boolean; labels?: Record<string, string>; lists?: Lists; enums?: Enums; pickers?: Pickers }) {
  const set = (k: string, v: V) => onChange({ ...obj, [k]: v });
  // Ивент «по заявке» без настроек заявки (старый ивент) — показываем конструктор с заготовкой.
  const entries = Object.entries(obj);
  if (!path && obj.registrationMode === "application" && !("application" in obj)) entries.push(["application", null]);
  // У ивента без обложки поля «cover» нет — показываем загрузку всё равно.
  const isEvent = !path && "registrationMode" in obj;
  if (isEvent && !("cover" in obj)) entries.push(["cover", undefined]);
  // Переводы описания — сразу после основного описания, даже если их ещё нет.
  if (isEvent) {
    const at = entries.findIndex(([k]) => k === "description") + 1 || entries.length;
    const add = (["descriptionUz", "descriptionEn"] as const).filter((k) => !(k in obj)).map((k) => [k, ""] as [string, V]);
    entries.splice(at, 0, ...add);
  }
  const without = (o: Obj, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([key]) => !keys.includes(key)));
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {entries.map(([k, v]) => {
        const full = path ? `${path}.${k}` : k;
        const label = labels?.[bare(full)] ?? labels?.[full] ?? labels?.[k] ?? LABELS[k] ?? k;
        const listTpl = lists?.[bare(full)];
        if (listTpl && (Array.isArray(v) || v == null)) {
          return <ObjectList key={k} label={label} items={(v as Obj[] | null) ?? []} path={full} template={listTpl} set={(x) => set(k, x)} labels={labels} lists={lists} enums={enums} pickers={pickers} />;
        }
        if (k === "photo") return <PhotoField key={k} label={label} v={v as string | null} set={(x) => set(k, x)} />;
        if (isEvent && EVENT_INNER.has(k)) return null;
        if (isEvent && k === "startsAt") return <EventWhenField key={k} obj={obj} onChange={onChange} />;
        if (isEvent && k === "online") {
          return (
            <label key={k} className="block text-sm font-semibold">
              Формат
              <select
                className="input mt-1.5"
                value={eventFormat(obj as { format?: EventFormat; online: boolean })}
                onChange={(e) => {
                  const f = e.target.value as EventFormat;
                  onChange({ ...obj, format: f, online: f !== "offline", ...(f === "online" ? { location: "Онлайн" } : obj.location === "Онлайн" ? { location: "" } : {}) });
                }}
              >
                {(Object.entries(FORMAT_LABEL) as [EventFormat, string][]).map(([fv, fl]) => <option key={fv} value={fv}>{fv === "hybrid" ? `${fl} (смешанный)` : fl}</option>)}
              </select>
            </label>
          );
        }
        // Пустой перевод описания — поле убираем, чтобы на сайте показалось основное.
        if (isEvent && (k === "descriptionUz" || k === "descriptionEn")) {
          return (
            <label key={k} className="block text-sm font-semibold sm:col-span-2">
              {label}
              <textarea className="input mt-1.5 min-h-20 font-normal" value={(v as string) ?? ""} onChange={(e) => (e.target.value.trim() ? set(k, e.target.value) : onChange(without(obj, [k])))} />
            </label>
          );
        }
        // Обложка ивента: загрузка в хранилище сайта или ссылка; пусто — поле убираем (в схеме оно необязательное).
        // Логотип MUN (квадрат) — загрузка в папку muns/; цвет бренда — выбор цвета.
        if (k === "logo" && !path) return <PhotoField key={k} label={label} v={(v as string | null) || null} folder="muns" set={(x) => set(k, x)} />;
        if (k === "brandColor" && !path) {
          return (
            <label key={k} className="block text-sm font-semibold">
              {label}
              <span className="mt-1.5 flex items-center gap-2">
                <input type="color" className="h-10 w-14 cursor-pointer rounded-lg border border-line bg-transparent" value={typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : "#1f6fff"} onChange={(e) => set(k, e.target.value)} />
                <input className="input font-normal" value={(v as string | null) ?? ""} placeholder="нет" onChange={(e) => set(k, e.target.value.trim() || null)} />
              </span>
            </label>
          );
        }
        if (k === "cover" && !path) return <PhotoField key={k} label={label} v={(v as string | undefined) || null} wide set={(x) => (x ? set(k, x) : onChange(Object.fromEntries(Object.entries(obj).filter(([key]) => key !== "cover"))))} />;
        if (k === "majors") return <Majors key={k} v={v} set={(x) => set(k, x)} />;
        // Заявка на ивент: конструктор формы — только в режиме «по заявке».
        if (k === "application" && !path) return obj.registrationMode === "application" ? <ApplicationEditor key={k} value={v as ApplicationCfg | null} onChange={(x) => set(k, x)} /> : null;
        if (v !== null && typeof v === "object" && !Array.isArray(v)) {
          return (
            <fieldset key={k} className="rounded-2xl border border-line p-4 sm:col-span-2">
              <legend className="px-1 text-sm font-extrabold">{label}</legend>
              <Fields obj={v as Obj} path={full} onChange={(x) => set(k, x)} labels={labels} lists={lists} enums={enums} pickers={pickers} />
            </fieldset>
          );
        }
        // Списки объектов (вопросы урока разных типов) — JSON с проверкой при вводе.
        if (Array.isArray(v) && ((k === "questions" && "courseId" in obj) || v.some((x) => x !== null && typeof x === "object"))) {
          const jsonLabel = k === "questions" ? "Вопросы разных типов (JSON): single, multiple, text, number, sorting, matching, table, blanks, random_number, formula — формат в lib/quiz.ts" : label;
          return <JsonField key={k} label={jsonLabel} v={v} set={(x) => set(k, x)} />;
        }
        if (Array.isArray(v)) {
          return (
            <label key={k} className="block text-sm font-semibold sm:col-span-2">
              {label}
              <LinesInput className="input mt-1.5 min-h-20 font-normal" value={v as string[]} onChange={(x) => set(k, x)} />
            </label>
          );
        }
        if (typeof v === "boolean" || NULLABLE_BOOL.has(k)) {
          if (NULLABLE_BOOL.has(k)) {
            return (
              <label key={k} className="block text-sm font-semibold">
                {label}
                <select className="input mt-1.5" value={v == null ? "" : String(v)} onChange={(e) => set(k, e.target.value === "" ? null : e.target.value === "true")}>
                  <option value="">неизвестно</option><option value="true">да</option><option value="false">нет</option>
                </select>
              </label>
            );
          }
          return (
            <label key={k} className="flex items-center gap-3 self-end rounded-xl border border-line px-4 py-3 text-sm font-semibold">
              <input type="checkbox" className="h-5 w-5 accent-[var(--pri)]" checked={Boolean(v)} onChange={(e) => set(k, e.target.checked)} />
              {label}
            </label>
          );
        }
        const en = enums?.[bare(full)] ?? enums?.[k] ?? ENUMS[full] ?? ENUMS[k];
        if (en) {
          return (
            <label key={k} className="block text-sm font-semibold">
              {label}
              <select className="input mt-1.5" value={String(v ?? "")} onChange={(e) => set(k, e.target.value === "" && en.some((o) => o.v === "") ? null : e.target.value)}>
                {en.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
              </select>
            </label>
          );
        }
        if (typeof v === "number" || NULLABLE_NUM.has(k)) {
          return (
            <label key={k} className="block text-sm font-semibold">
              {label}
              <input
                className="input mt-1.5"
                type="number"
                step="any"
                value={v == null ? "" : String(v)}
                placeholder={NULLABLE_NUM.has(k) ? "нет данных" : undefined}
                onChange={(e) => set(k, e.target.value === "" ? (NULLABLE_NUM.has(k) ? null : 0) : Number(e.target.value))}
              />
            </label>
          );
        }
        const str = (v as string | null) ?? "";
        return (
          <label key={k} className={`block text-sm font-semibold ${LONG.has(k) ? "sm:col-span-2" : ""}`}>
            {label}
            {LONG.has(k) ? (
              <textarea className={`input mt-1.5 font-normal ${k === "body" ? "min-h-[420px]" : "min-h-20"}`} value={str} onChange={(e) => set(k, e.target.value)} />
            ) : (
              <input
                className="input mt-1.5 font-normal"
                value={str}
                disabled={k === "id" && lockId}
                placeholder={NULLABLE_STR.has(k) ? "пусто" : undefined}
                onChange={(e) => set(k, NULLABLE_STR.has(k) && e.target.value === "" ? null : e.target.value)}
              />
            )}
          </label>
        );
      })}
    </div>
  );
}

/** Список объектов (комитеты, чеиры, программа дня): пункты свёрнуты, внутри — те же поля формы; добавить, переставить, удалить. */
function ObjectList({ label, items, path, template, set, labels, lists, enums, pickers }: { label: string; items: Obj[]; path: string; template: () => Obj; set: (x: Obj[]) => void; labels?: Record<string, string>; lists?: Lists; enums?: Enums; pickers?: Pickers }) {
  const [open, setOpen] = useState<number | null>(null);
  const picker = pickers?.[bare(path)];
  const title = (o: Obj, i: number) => String(o.name || o.title || o.id || "").trim() || `Пункт ${i + 1}`;
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
    setOpen(open === i ? j : open);
  };
  return (
    <div className="space-y-2 rounded-2xl border border-line p-4 sm:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-extrabold">{label}{items.length ? ` · ${items.length}` : ""}</span>
        <span className="flex items-center gap-1">
          {picker?.((item) => set([...items, item]), items)}
          <button type="button" className="btn btn-ghost inline-flex min-h-9 flex-row items-center gap-1.5 whitespace-nowrap px-3 text-sm" onClick={() => { set([...items, template()]); setOpen(items.length); }}>
            <I.Plus size={16} /> Добавить
          </button>
        </span>
      </div>
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-line">
          <div className="flex items-center gap-1 px-2 py-1.5">
            <button type="button" className="min-h-9 flex-1 truncate px-2 text-left text-sm font-bold" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              {title(it, i)}
            </button>
            <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Выше"><I.ChevronUp size={16} /></button>
            <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted disabled:opacity-30" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Ниже"><I.ChevronDown size={16} /></button>
            <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted" onClick={() => { if (confirm(`Удалить «${title(it, i)}»?`)) { set(items.filter((_, j) => j !== i)); setOpen(null); } }} aria-label="Удалить"><I.Trash size={16} /></button>
          </div>
          {open === i && (
            <div className="border-t border-line p-3">
              <Fields obj={it} path={`${path}.${i}`} onChange={(x) => set(items.map((y, j) => (j === i ? x : y)))} labels={labels} lists={lists} enums={enums} pickers={pickers} />
            </div>
          )}
        </div>
      ))}
      {!items.length && <p className="text-sm text-muted">Пока пусто — можно не заполнять.</p>}
    </div>
  );
}

/** Фото: ссылка или загрузка файла в хранилище сайта (JPG, PNG, WebP до 5 МБ). */
function PhotoField({ label, v, set, wide = false, folder }: { label: string; v: string | null; set: (x: string | null) => void; wide?: boolean; folder?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function upload(f: File) {
    setBusy(true);
    setErr("");
    const fd = new FormData();
    fd.append("file", f);
    if (folder || wide) fd.append("folder", folder ?? "covers");
    const r = await fetch("/api/admin/upload", { method: "POST", body: fd }).catch(() => null);
    const j = r?.ok ? ((await r.json()) as { url?: string }) : null;
    if (j?.url) set(j.url);
    else setErr("Не получилось загрузить: нужен JPG, PNG или WebP до 4 МБ.");
    setBusy(false);
  }
  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="text-sm font-semibold">{label}</div>
      <div className="flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- превью в админке */}
        {v ? <img src={v} alt="" className={wide ? "aspect-video w-48 rounded-xl bg-line-3 object-contain" : "h-20 w-16 rounded-xl object-cover"} /> : <div className={`flex items-center justify-center rounded-xl bg-line-3 text-xs text-muted ${wide ? "aspect-video w-48" : "h-20 w-16"}`}>нет</div>}
        <label className="btn-secondary cursor-pointer py-2.5 text-sm">
          {busy ? "Загружаем…" : wide ? (v ? "Заменить обложку" : "Загрузить обложку") : "Загрузить фото"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
        {v && <button type="button" className="text-sm font-bold text-red" onClick={() => set(null)}>Убрать</button>}
      </div>
      <input className="input font-normal" value={v ?? ""} placeholder="или ссылка на картинку" onChange={(e) => set(e.target.value || null)} />
      {err && <p className="text-xs font-semibold text-red">{err}</p>}
    </div>
  );
}

function Majors({ v, set }: { v: V; set: (x: V) => void }) {
  const any = v === "any";
  const list = Array.isArray(v) ? (v as string[]) : [];
  return (
    <fieldset className="rounded-2xl border border-line p-4 sm:col-span-2">
      <legend className="px-1 text-sm font-extrabold">{LABELS.majors}</legend>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="h-4 w-4" checked={any} onChange={(e) => set(e.target.checked ? "any" : [])} /> любые
      </label>
      {!any && (
        <div className="mt-3 flex flex-wrap gap-2">
          {MAJORS.map((m) => (
            <button
              type="button"
              key={m}
              className="chip px-3 py-1.5 text-sm"
              data-on={list.includes(m)}
              aria-pressed={list.includes(m)}
              onClick={() => set(list.includes(m) ? list.filter((x) => x !== m) : [...list, m])}
            >
              {m}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function JsonField({ label, v, set }: { label: string; v: unknown[]; set: (x: unknown[]) => void }) {
  const [raw, setRaw] = useState(() => JSON.stringify(v, null, 2));
  const [err, setErr] = useState<string | null>(null);
  return (
    <label className="block text-sm font-semibold sm:col-span-2">
      {label}
      <textarea
        className="input mt-1.5 min-h-56 font-mono text-[13px] font-normal"
        spellCheck={false}
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          try {
            const x = JSON.parse(e.target.value || "[]");
            if (!Array.isArray(x)) throw new Error("нужен список [ … ]");
            setErr(null);
            set(x);
          } catch (ex) {
            setErr((ex as Error).message);
          }
        }}
      />
      {err && <span className="mt-1 block text-xs text-red">Ошибка JSON: {err}. Сохранится последняя верная версия.</span>}
    </label>
  );
}

/**
 * Когда проходит ивент (по Ташкенту): дата и время — по отдельности, оба можно не указывать;
 * для нескольких дней — последний день, по желанию — время окончания.
 */
function EventWhenField({ obj, onChange }: { obj: Obj; onChange: (v: Obj) => void }) {
  const w = eventWhen(obj as { startsAt: string; noTime?: boolean; endDate?: string; endTime?: string });
  const tba = !w.date;
  function put(next: { date: string; endDate?: string; time?: string; endTime?: string }) {
    const rest = Object.fromEntries(Object.entries(obj).filter(([key]) => !["noTime", "endDate", "endTime"].includes(key)));
    const date = next.date;
    const time = date && next.time ? next.time : undefined;
    onChange({
      ...rest,
      startsAt: startsAtOf({ date, time }),
      ...(date && !time ? { noTime: true } : {}),
      ...(date && next.endDate && next.endDate > date ? { endDate: next.endDate } : {}),
      ...(time && next.endTime && next.endTime > time ? { endTime: next.endTime } : {}),
    });
  }
  const today = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
  return (
    <fieldset className="rounded-2xl border border-line p-4 sm:col-span-2">
      <legend className="px-1 text-sm font-extrabold">Когда (по Ташкенту)</legend>
      <label className="flex items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-[var(--pri)]" checked={tba} onChange={(e) => put(e.target.checked ? { date: "" } : { date: today, time: undefined })} />
        Дата уточняется
      </label>
      {!tba && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Первый день
            <input type="date" className="input mt-1.5 font-normal" value={w.date} onChange={(e) => e.target.value && put({ ...w, date: e.target.value })} />
          </label>
          <label className="block text-sm font-semibold">
            Последний день — если несколько дней
            <input type="date" className="input mt-1.5 font-normal" min={w.date} value={w.endDate ?? ""} onChange={(e) => put({ ...w, endDate: e.target.value || undefined })} />
          </label>
          <label className="block text-sm font-semibold">
            Время начала — пусто, если без времени
            <input type="time" className="input mt-1.5 font-normal" value={w.time ?? ""} onChange={(e) => put({ ...w, time: e.target.value || undefined })} />
          </label>
          <label className="block text-sm font-semibold">
            Время окончания (по желанию)
            <input type="time" className="input mt-1.5 font-normal" disabled={!w.time} value={w.endTime ?? ""} onChange={(e) => put({ ...w, endTime: e.target.value || undefined })} />
          </label>
        </div>
      )}
    </fieldset>
  );
}
