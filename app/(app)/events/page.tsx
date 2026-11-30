"use client";

import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { update, useStore, type EventRegistration } from "@/lib/clientStore";
import { TYPE_LABEL, rankEvents, tagName, typeName, type EventItem } from "@/lib/content/events";
import { useContent } from "@/lib/useContent";
import OnlineForYou from "@/components/events/OnlineForYou";
import EventText from "@/components/events/EventText";
import { Calendar, Close, External } from "@/components/icons";

const FIELDS = [
  { id: "name", label: "Имя" },
  { id: "phone", label: "Телефон" },
  { id: "grade", label: "Класс" },
  { id: "school", label: "Город" },
];

const TZ = "Asia/Tashkent";
const isExample = (e: EventItem) => e.organizer.startsWith("[Пример]");
/** Фильтр по типу: стандартный ключ или свой тип (`own:Конференция`). */
const typeKey = (e: EventItem) => (e.type === "other" && e.typeLabel ? `own:${e.typeLabel}` : e.type);

export default function EventsPage() {
  const store = useStore();
  const { events: EVENTS } = useContent();
  const [type, setType] = useState("all");
  const [tag, setTag] = useState("all");
  const [place, setPlace] = useState<"all" | "online" | "offline">("all");
  const [open, setOpen] = useState<EventItem | null>(null);
  const [ticketFor, setTicketFor] = useState<EventItem | null>(null);
  const [zoom, setZoom] = useState<EventItem | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  // Ссылка из бота или уведомления (/events#ev-…): раскрыть описание этого ивента и подсветить карточку.
  useEffect(() => {
    const read = () => setFocus(decodeURIComponent(location.hash.slice(1)) || null);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const types = useMemo(() => {
    const own = [...new Set(EVENTS.filter((e) => e.type === "other" && e.typeLabel).map((e) => e.typeLabel!))].sort();
    return [...Object.entries(TYPE_LABEL).filter(([k]) => k !== "other"), ...own.map((l) => [`own:${l}`, l] as [string, string])];
  }, [EVENTS]);
  const tags = useMemo(() => [...new Set(EVENTS.flatMap((e) => e.tags).filter((t) => t !== "any"))].sort((a, b) => tagName(a).localeCompare(tagName(b))), [EVENTS]);

  const list = useMemo(() => {
    if (!store) return [];
    const ranked = rankEvents(EVENTS, store.profile?.major, store.profile?.city);
    return ranked.filter((e) => (type === "all" || typeKey(e) === type) && (tag === "all" || e.tags.includes(tag) || e.tags.includes("any")) && (place === "all" || (place === "online") === e.online));
  }, [store, type, tag, place, EVENTS]);

  if (!store) return null;
  const regs = store.events ?? {};

  return (
    <div className="space-y-6">
      <section>
        <div className="eyebrow">ИВЕНТЫ</div>
        <h1 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[42px]">Олимпиады, волонтёрство, летние школы</h1>
        <p className="mt-2 max-w-[680px] text-body">
          Подобраны под твою специальность и город. Запись в один клик — если организатор подключён к Unihelper. Участие, подтверждённое организатором, само попадает в портфолио.
        </p>
      </section>

      <OnlineForYou />

      <h2 className="pt-2 text-2xl font-extrabold">Лента ивентов UniHelper</h2>
      {EVENTS.some(isExample) && (
        <p className="rounded-2xl border border-dashed border-line-2 bg-surface px-5 py-3 text-sm text-body">
          Ивенты с пометкой «[Пример]» — <b>демонстрационные</b>. Остальные добавляют организаторы и команда UniHelper.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <select className="input w-auto max-w-full" aria-label="Тип ивента" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="all">Все типы</option>
          {types.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input w-auto max-w-full" aria-label="Направление" value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="all">Все направления</option>
          {tags.map((t) => <option key={t} value={t}>{tagName(t)}</option>)}
        </select>
        <select className="input w-auto max-w-full" aria-label="Формат" value={place} onChange={(e) => setPlace(e.target.value as typeof place)}>
          <option value="all">Онлайн и офлайн</option>
          <option value="online">Онлайн</option>
          <option value="offline">Офлайн</option>
        </select>
      </div>

      {!list.length && <p className="card text-sm text-body">Под эти фильтры ивентов нет. Попробуй другой тип или направление.</p>}

      <section className="grid items-start gap-4 md:grid-cols-2">
        {list.map((e) => {
          const reg = regs[e.id];
          const date = new Date(e.startsAt);
          const full = e.registrationMode === "unihelper" && e.registered >= e.capacity;
          const shownTags = e.tags.filter((t) => t !== "any");
          return (
            <article key={e.id} id={e.id} className={`card-flush flex scroll-mt-24 flex-col ${focus === e.id ? "ring-2 ring-primary" : ""}`}>
              {e.cover && <EventCover e={e} date={date} onZoom={() => setZoom(e)} />}
              <div className="flex gap-4 p-5 sm:p-6">
                {!e.cover && <DateBadge date={date} online={e.online} />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="pill bg-bg text-muted">{typeName(e)}</span>
                    <span className="pill bg-bg text-muted">{e.online ? "Онлайн" : "Офлайн"}</span>
                    {e.isPromoted && <span className="pill bg-orange-soft text-orange-ink-2">реклама</span>}
                  </div>
                  <h2 className="mt-2 text-lg font-extrabold leading-snug" translate="no">{e.title}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
                    <Calendar size={14} className="flex-none text-muted" />
                    {date.toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: TZ })}
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted">
                    <span translate="no">{e.organizer}</span> · <span translate="no">{e.location}</span>
                    {reg && reg.status !== "cancelled" && (
                      <> · <span className="font-bold text-green">{reg.status === "waitlist" ? "в листе ожидания" : "вы записаны"}</span></>
                    )}
                  </p>
                  {shownTags.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Направления">
                      {shownTags.map((t) => <li key={t} className="rounded-full bg-line-3 px-2.5 py-1 text-[12px] font-semibold text-body">{tagName(t)}</li>)}
                    </ul>
                  )}
                  <EventText text={e.description} defaultOpen={focus === e.id} />
                  <div className="mt-4 flex flex-wrap gap-2">
                    {e.registrationMode === "external" ? (
                      <a href={e.externalUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary py-2.5 text-sm">
                        Регистрация у организатора <External size={15} />
                      </a>
                    ) : reg && reg.status !== "cancelled" ? (
                      <>
                        <button className="btn-primary py-2.5 text-sm" onClick={() => setTicketFor(e)}>Мой билет</button>
                        <button
                          className="btn-secondary py-2.5 text-sm"
                          onClick={() => update((s) => ({ events: { ...(s.events ?? {}), [e.id]: { ...reg, status: "cancelled" } } }))}
                        >
                          Отменить запись
                        </button>
                      </>
                    ) : (
                      <button className="btn-primary py-2.5 text-sm" onClick={() => setOpen(e)}>
                        {full ? "В лист ожидания" : "Записаться"}
                      </button>
                    )}
                    {e.registrationMode === "unihelper" && (
                      <span className="self-center text-xs text-muted">
                        {full ? "мест нет" : `осталось мест: ${e.capacity - e.registered}`}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-extrabold">Организуете ивент?</h2>
          <p className="mt-1 text-sm text-body">Школы, клубы, вузы и НКО размещают ивенты бесплатно: запись, лист ожидания, отметка присутствия, подтверждение участия в портфолио ученика.</p>
        </div>
        <button className="btn-secondary" disabled title="Форма для организаторов появится вместе с кабинетом организатора">
          Разместить ивент — скоро
        </button>
      </section>

      {open && <RegisterModal e={open} store={store} onClose={() => setOpen(null)} onDone={() => { setTicketFor(open); setOpen(null); }} />}
      {ticketFor && regs[ticketFor.id] && <Ticket e={ticketFor} reg={regs[ticketFor.id]} onClose={() => setTicketFor(null)} />}
      {zoom?.cover && <CoverZoom e={zoom} onClose={() => setZoom(null)} />}
    </div>
  );
}

function DateBadge({ date, online, onCover }: { date: Date; online: boolean; onCover?: boolean }) {
  const tone = onCover ? "bg-surface-solid text-ink shadow-[var(--shadow)] ring-1 ring-line" : online ? "bg-orange-soft text-orange-ink-2" : "bg-primary-soft text-primary-ink";
  return (
    <div className={`flex h-14 w-[52px] flex-none flex-col items-center justify-center rounded-xl ${tone}`}>
      <span className="text-lg font-extrabold leading-none">{date.toLocaleDateString("ru-RU", { day: "numeric", timeZone: TZ }).padStart(2, "0")}</span>
      <span className="mt-1 text-[11px] font-bold uppercase leading-none">{date.toLocaleDateString("ru-RU", { month: "short", timeZone: TZ }).replace(".", "")}</span>
    </div>
  );
}

/**
 * Обложка целиком, без обрезки: сама картинка вписана в рамку 16:9, а пустые поля заполняет её же размытая копия.
 * Афиши бывают вертикальными и с текстом — так ничего не срезается. Нажатие открывает картинку крупно.
 */
function EventCover({ e, date, onZoom }: { e: EventItem; date: Date; onZoom: () => void }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-line bg-line-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={e.cover} alt="" aria-hidden loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl" />
      <button type="button" onClick={onZoom} className="relative block h-full w-full cursor-zoom-in" aria-label="Открыть обложку крупно">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={e.cover} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-contain" />
      </button>
      <div className="pointer-events-none absolute left-3 top-3">
        <DateBadge date={date} online={e.online} onCover />
      </div>
    </div>
  );
}

function CoverZoom({ e, onClose }: { e: EventItem; onClose: () => void }) {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal aria-label="Обложка ивента" className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,14,28,.88)] p-4" onClick={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={e.cover} alt="" className="max-h-full max-w-full rounded-2xl object-contain" />
      <button type="button" onClick={onClose} className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-solid text-ink" aria-label="Закрыть">
        <Close size={20} />
      </button>
    </div>
  );
}

function RegisterModal({ e, store, onClose, onDone }: { e: EventItem; store: NonNullable<ReturnType<typeof useStore>>; onClose: () => void; onDone: () => void }) {
  const [answers, setAnswers] = useState<string[]>(e.questions.map(() => ""));
  const [shared, setShared] = useState<string[]>(["name"]);
  const [consent, setConsent] = useState(false);
  const full = e.registered >= e.capacity;

  function submit() {
    const reg: EventRegistration = {
      status: full ? "waitlist" : "registered",
      ticket: crypto.randomUUID(),
      sharedFields: shared,
      at: new Date().toISOString(),
    };
    update((s) => ({ events: { ...(s.events ?? {}), [e.id]: reg } }));
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(10,14,28,.5)] p-4 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal aria-labelledby="regT" className="card w-full max-w-md space-y-4" onClick={(ev) => ev.stopPropagation()}>
        <h2 id="regT" className="text-xl font-extrabold">{full ? "Лист ожидания" : "Запись"}: {e.title}</h2>
        {full && <p className="text-sm text-body">Мест нет. Если кто-то отменит запись, вы автоматически перейдёте в список участников.</p>}
        {e.questions.map((q, i) => (
          <label key={q} className="block text-sm font-semibold">
            {q}
            <input className="input mt-1.5" value={answers[i]} onChange={(ev) => setAnswers(answers.map((a, j) => (j === i ? ev.target.value : a)))} />
          </label>
        ))}
        <fieldset>
          <legend className="text-sm font-semibold">Что передать организатору</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {FIELDS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="chip px-3 py-2 text-sm"
                data-on={shared.includes(f.id)}
                aria-pressed={shared.includes(f.id)}
                onClick={() => setShared(shared.includes(f.id) ? shared.filter((x) => x !== f.id) : [...shared, f.id])}
              >
                {f.label}
              </button>
            ))}
          </div>
          {!store.contact && <p className="mt-2 text-xs text-muted">Контактов в профиле нет — передастся только то, что вы выберете и укажете позже.</p>}
        </fieldset>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(ev) => setConsent(ev.target.checked)} />
          <span>Согласен(на) передать выбранные данные организатору «{e.organizer}».</span>
        </label>
        <div className="flex gap-2">
          <button className="btn-secondary flex-1" onClick={onClose}>Отмена</button>
          <button className="btn-primary flex-1" disabled={!consent} onClick={submit}>{full ? "Встать в очередь" : "Записаться"}</button>
        </div>
      </div>
    </div>
  );
}

function Ticket({ e, reg, onClose }: { e: EventItem; reg: EventRegistration; onClose: () => void }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(`unihelper:ticket:${e.id}:${reg.ticket}`, { type: "svg", margin: 1, color: { dark: "#0E1A3A", light: "#FFFFFF" } }).then(setSvg);
  }, [e.id, reg.ticket]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,14,28,.5)] p-4" onClick={onClose}>
      <div role="dialog" aria-modal aria-labelledby="tT" className="card w-full max-w-sm space-y-4 text-center" onClick={(ev) => ev.stopPropagation()}>
        <h2 id="tT" className="text-xl font-extrabold">{reg.status === "waitlist" ? "Вы в листе ожидания" : "Ваш билет"}</h2>
        <p className="text-sm text-body">{e.title} · {new Date(e.startsAt).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
        {reg.status === "registered" && (
          <div className="mx-auto w-48" role="img" aria-label="QR-код билета для отметки присутствия" dangerouslySetInnerHTML={{ __html: svg }} />
        )}
        <p className="text-xs text-muted">Покажите QR организатору на входе. Напоминания в Telegram за день и за час — когда подключим бота.</p>
        <button className="btn-primary w-full" onClick={onClose}>Готово</button>
      </div>
    </div>
  );
}
