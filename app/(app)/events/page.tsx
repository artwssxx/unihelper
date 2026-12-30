"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useState } from "react";
import { update, useStore, type EventRegistration } from "@/lib/clientStore";
import { FORMAT_LABEL, TYPE_LABEL, eventDescription, eventEndMs, eventFormat, eventGroups, hasDate, isForYou, tagName, typeName, whenText, type EventItem } from "@/lib/content/events";
import { eventShareUrl, isEventId } from "@/lib/eventLinks";
import { SITE_URL } from "@/lib/site";
import { useLang } from "@/lib/i18n/lang";
import { useContent } from "@/lib/useContent";
import { apiFetch, useAuth } from "@/lib/auth";
import { track } from "@/lib/analytics";
import { checkinLink } from "@/lib/telegram/checkin";
import OnlineForYou, { type OnlineKind } from "@/components/events/OnlineForYou";
import EventText from "@/components/events/EventText";
import ApplicationForm, { type MyApplication } from "@/components/events/ApplicationForm";
import { applicationsOpen, canEdit, canWithdraw, STATUS_LABEL, STATUS_TONE, type ApplicationCfg } from "@/lib/eventForms";
import { Calendar, Check, Close, Copy, External, UserPlus } from "@/components/icons";
import InviteFriends from "@/components/events/InviteFriends";
import UserAvatar from "@/components/avatar/UserAvatar";
import { namesLine, type EventPerson, type FriendsOnEvents } from "@/lib/friends";
import DateBadge, { TZ } from "@/components/ui/DateBadge";

/** Бейдж даты ивента: начало (или «?»), последний день для многодневных. */
const badgeDates = (e: EventItem) => ({ date: hasDate(e) ? new Date(e.startsAt) : null, end: e.endDate ? new Date(`${e.endDate}T12:00:00+05:00`) : null });
/** Офлайн-ивент — синий бейдж, онлайн и смешанный — оранжевый. */
const badgeTone = (e: EventItem) => (eventFormat(e) === "offline" ? "primary" : "orange");
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { coverSrc, isOurCover } from "@/lib/coverLayout";
import ClampText from "@/components/ui/ClampText";

const FIELDS = [
  { id: "name", label: "Имя" },
  { id: "phone", label: "Телефон" },
  { id: "grade", label: "Класс" },
  { id: "school", label: "Город" },
];

type Scope = "all" | "mine" | "online" | "offline";
const isExample = (e: EventItem) => e.organizer.startsWith("[Пример]");
/** Фильтр по типу: стандартный ключ или свой тип (`own:Конференция`). */
const typeKey = (e: EventItem) => (e.type === "other" && e.typeLabel ? `own:${e.typeLabel}` : e.type);

export default function EventsPage() {
  const store = useStore();
  const lang = useLang();
  const { events: EVENTS } = useContent();
  const [scope, setScope] = useState<Scope>("all");
  const [type, setType] = useState("all");
  const [tag, setTag] = useState("all");
  const [open, setOpen] = useState<EventItem | null>(null);
  const [ticketFor, setTicketFor] = useState<EventItem | null>(null);
  const [zoom, setZoom] = useState<EventItem | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [applyFor, setApplyFor] = useState<(EventItem & { application: ApplicationCfg }) | null>(null);
  const [inviteFor, setInviteFor] = useState<EventItem | null>(null);
  // Друзья на ивентах: кто позвал меня и кто из друзей записан (только друзья, /api/friends/events).
  const [social, setSocial] = useState<FriendsOnEvents>({ invitedBy: {}, going: {} });

  // Ссылка из бота, уведомления или с главной (/events#ev-…): раскрыть описание этого ивента и подсветить карточку.
  // Ссылка на запись (/e/<id> → /events?ev=<id>&join=1): после входа и анкеты сразу открываем запись на этот ивент.
  const [joinId, setJoinId] = useState<string | null>(null);
  // «Позвать друзей» по ссылке (/events?ev=<id>&invite=1 — кнопка на экране ивента в приложении).
  const [inviteId, setInviteId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setFocus(decodeURIComponent(location.hash.slice(1)) || null);
    read();
    const sp = new URLSearchParams(location.search);
    const ev = sp.get("ev");
    if (isEventId(ev)) {
      setFocus(ev);
      if (sp.get("join") === "1") setJoinId(ev);
      if (sp.get("invite") === "1") setInviteId(ev);
      // Параметры убираем: обновление страницы не должно снова открывать запись.
      history.replaceState(null, "", `/events#${ev}`);
    }
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  // Карточка из ссылки может быть скрыта фильтром — сбрасываем фильтры, чтобы она была на экране.
  useEffect(() => {
    if (!focus) return;
    setScope("all");
    setType("all");
    setTag("all");
  }, [focus]);

  // Типы и направления — только те, что есть в ленте: пустых фильтров не показываем.
  const types = useMemo(() => {
    const present = new Set(EVENTS.map(typeKey));
    const own = [...new Set(EVENTS.filter((e) => e.type === "other" && e.typeLabel).map((e) => e.typeLabel!))].sort();
    return [...Object.entries(TYPE_LABEL).filter(([k]) => k !== "other" && present.has(k)), ...own.map((l) => [`own:${l}`, l] as [string, string])];
  }, [EVENTS]);
  const tags = useMemo(() => [...new Set(EVENTS.flatMap((e) => e.tags).filter((t) => t !== "any"))].sort((a, b) => tagName(a).localeCompare(tagName(b))), [EVENTS]);

  const localRegs = useMemo(() => store?.events ?? {}, [store?.events]);
  // Отметки присутствия от организатора (сервер): такие ивенты идут в портфолио с пометкой «подтверждено».
  const { user } = useAuth();
  const [attended, setAttended] = useState<Set<string>>(new Set());
  // Билеты с сервера: после принятия заявки или записи через Telegram-бот билет есть только на сервере.
  const [serverTickets, setServerTickets] = useState<Record<string, string>>({});
  const [serverRegs, setServerRegs] = useState<Record<string, { ticket: string; status: "registered" | "waitlist" | "cancelled" }>>({});
  const [apps, setApps] = useState<Record<string, MyApplication>>({});
  // Заявки и билеты с сервера загружены — только после этого открываем запись по ссылке (иначе можно записаться дважды).
  const [loaded, setLoaded] = useState({ apps: false, tickets: false });
  const loadApps = useCallback(() => {
    apiFetch("/api/events/apply", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { applications?: MyApplication[] } | null) => setApps(Object.fromEntries((d?.applications ?? []).map((a) => [a.event_id, a]))))
      .catch(() => {})
      .finally(() => setLoaded((x) => ({ ...x, apps: true })));
  }, []);
  useEffect(() => {
    if (!user) return;
    apiFetch("/api/events/ticket", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { tickets?: { event_id: string; status: string; ticket: string }[] } | null) => {
        const ts = d?.tickets ?? [];
        setAttended(new Set(ts.filter((t) => t.status === "attended").map((t) => t.event_id)));
        setServerTickets(Object.fromEntries(ts.filter((t) => t.status !== "cancelled").map((t) => [t.event_id, t.ticket])));
        setServerRegs(Object.fromEntries(ts.filter((t) => t.status !== "attended").map((t) => [t.event_id, { ticket: t.ticket, status: t.status as "registered" | "waitlist" | "cancelled" }])));
      })
      .catch(() => {})
      .finally(() => setLoaded((x) => ({ ...x, tickets: true })));
    loadApps();
    apiFetch("/api/friends/events", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: FriendsOnEvents | null) => d && setSocial({ invitedBy: d.invitedBy ?? {}, going: d.going ?? {} }))
      .catch(() => {});
  }, [user, loadApps]);
  useEffect(() => {
    if (!inviteId || !user) return;
    // Пока контент из админки не пришёл, в ленте только ивенты из кода — ждём, пока ивент появится.
    const e = EVENTS.find((x) => x.id === inviteId);
    if (!e) return;
    setInviteId(null);
    if (canInvite(e)) setInviteFor(e);
  }, [inviteId, user, EVENTS]);
  // Записи из бота: сервер знает о них, браузер — нет. Сервер важнее, если билет тот же или в браузере записи нет.
  const regs = useMemo(() => {
    const out: Record<string, EventRegistration> = { ...localRegs };
    for (const [id, r] of Object.entries(serverRegs)) {
      const l = out[id];
      if (!l || l.ticket === r.ticket || l.status === "cancelled") out[id] = { status: r.status, ticket: r.ticket, sharedFields: l?.sharedFields ?? ["name"], at: l?.at ?? new Date().toISOString() };
    }
    return out;
  }, [localRegs, serverRegs]);
  // И сохраняем их в аккаунт, чтобы запись была видна везде (главная, недельная сводка в боте).
  useEffect(() => {
    const diff = Object.entries(regs).filter(([id, r]) => {
      const l = localRegs[id];
      return !l || l.ticket !== r.ticket || l.status !== r.status;
    });
    if (diff.length) update((s) => ({ events: { ...(s.events ?? {}), ...Object.fromEntries(diff) } }));
  }, [regs, localRegs]);
  const isMine = useCallback(
    (e: EventItem) => Boolean((regs[e.id] && regs[e.id].status !== "cancelled") || (apps[e.id] && apps[e.id].status !== "cancelled")),
    [regs, apps],
  );
  // Открыть запись по ссылке: своя запись — форма или билет, если уже записан; по заявке — форма заявки;
  // у организатора — просто карточка с кнопкой. Прошедший ивент — только карточка.
  useEffect(() => {
    if (!joinId || !store || !user || !loaded.apps || !loaded.tickets) return;
    const e = EVENTS.find((x) => x.id === joinId);
    if (!e && !EVENTS.length) return; // контент ещё грузится
    setJoinId(null);
    if (!e) return;
    const ended = (eventEndMs(e) ?? Infinity) < Date.now();
    requestAnimationFrame(() => document.getElementById(e.id)?.scrollIntoView({ block: "start", behavior: "smooth" }));
    if (ended || attended.has(e.id)) return;
    if (e.registrationMode === "unihelper") {
      const r = regs[e.id];
      if (r && r.status !== "cancelled") setTicketFor(e);
      else setOpen(e);
    } else if (e.registrationMode === "application" && e.application) {
      const a = apps[e.id];
      if ((!a || a.status === "cancelled" || canEdit(a.status)) && applicationsOpen(e.application, e.startsAt)) setApplyFor(e as EventItem & { application: ApplicationCfg });
    }
  }, [joinId, store, user, loaded, EVENTS, regs, apps, attended]);
  const list = useMemo(
    () =>
      EVENTS.filter(
        (e) =>
          (type === "all" || typeKey(e) === type) &&
          (tag === "all" || e.tags.includes(tag) || e.tags.includes("any")) &&
          (scope === "all" || (scope === "mine" ? isMine(e) : eventFormat(e) === "hybrid" || eventFormat(e) === scope)),
      ),
    [EVENTS, type, tag, scope, isMine],
  );
  const groups = useMemo(() => eventGroups(list), [list]);

  if (!store) return null;
  const mineCount = EVENTS.filter(isMine).length;
  const major = store.profile?.major;
  const anyFilter = scope !== "all" || type !== "all" || tag !== "all";
  const reset = () => {
    setScope("all");
    setType("all");
    setTag("all");
  };

  const card = (e: EventItem) => {
    const reg = regs[e.id];
    const bd = badgeDates(e);
    const full = e.registrationMode === "unihelper" && e.registered >= e.capacity;
    const shownTags = e.tags.filter((t) => t !== "any");
    return (
      <article key={e.id} id={e.id} className={`card-flush flex scroll-mt-24 flex-col ${focus === e.id ? "ring-2 ring-primary" : ""}`}>
        {e.cover && <EventCover e={e} onZoom={() => setZoom(e)} />}
        <div className="flex gap-4 p-5 sm:p-6">
          {!e.cover && <DateBadge date={bd.date} end={bd.end} tone={badgeTone(e)} />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="pill bg-line-3 text-muted">{typeName(e)}</span>
              <span className="pill bg-line-3 text-muted">{FORMAT_LABEL[eventFormat(e)]}</span>
              {isForYou(e, major) && <span className="pill bg-primary-soft text-primary-ink">по твоему направлению</span>}
              {e.isPromoted && <span className="pill bg-orange-soft text-orange-ink-2">реклама</span>}
              {e.registrationMode === "application" && e.application?.payment.enabled && (
                <span className="pill bg-line-3 text-body">{e.application.payment.amount != null ? `участие: ${Math.round(e.application.payment.amount).toLocaleString("ru-RU")} ${e.application.payment.currency}` : "платное участие"}</span>
              )}
            </div>
            <h3 className="mt-2 text-lg font-extrabold leading-snug" translate="no">{e.title}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
              <Calendar size={14} className="flex-none text-muted" />
              <span translate="no">{whenText(e, lang)}</span>
            </p>
            <p className="mt-0.5 text-[13px] text-muted">
              <span translate="no">{e.organizer}</span>
              {eventFormat(e) !== "online" && <> · <span translate="no">{e.location}</span></>}
              {attended.has(e.id) ? (
                <> · <span className="inline-flex items-center gap-1 font-bold text-green"><Check size={14} />участие подтверждено</span></>
              ) : reg && reg.status !== "cancelled" ? (
                <> · <span className="font-bold text-green">{reg.status === "waitlist" ? "в листе ожидания" : "ты записан(а)"}</span></>
              ) : null}
            </p>
            {shownTags.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Направления">
                {shownTags.map((t) => <li key={t} className="rounded-full bg-line-3 px-2.5 py-1 text-[12px] font-semibold text-body">{tagName(t)}</li>)}
              </ul>
            )}
            <FriendsLine invitedBy={social.invitedBy[e.id]} going={social.going[e.id]} />
            <EventText text={eventDescription(e, lang)} defaultOpen={focus === e.id} />
            {e.registrationMode === "application" && e.application ? (
              <ApplicationBlock
                e={e as EventItem & { application: ApplicationCfg }}
                app={apps[e.id] ?? null}
                attended={attended.has(e.id)}
                ticket={serverTickets[e.id] ?? null}
                onApply={() => setApplyFor(e as EventItem & { application: ApplicationCfg })}
                onTicket={() => setTicketFor(e)}
                onChanged={loadApps}
              />
            ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {e.registrationMode === "external" ? (
                <a href={e.externalUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary py-2.5 text-sm">
                  Регистрация у организатора <External size={15} />
                </a>
              ) : attended.has(e.id) ? null : reg && reg.status !== "cancelled" ? (
                <>
                  <button className="btn-primary py-2.5 text-sm" onClick={() => setTicketFor(e)}>Мой билет</button>
                  <button
                    className="btn-secondary py-2.5 text-sm"
                    onClick={() => {
                      update((s) => ({ events: { ...(s.events ?? {}), [e.id]: { ...reg, status: "cancelled" } } }));
                      syncTicket(e.id, reg.ticket, "cancelled");
                    }}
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
            )}
            {user && canInvite(e) ? (
              <div className="mt-3 flex flex-wrap items-center gap-x-4">
                <button type="button" onClick={() => setInviteFor(e)} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-primary">
                  <UserPlus size={15} /> Позвать друзей
                </button>
                <ShareLink id={e.id} compact />
              </div>
            ) : (
              <ShareLink id={e.id} />
            )}
          </div>
        </div>
      </article>
    );
  };
  const group = (title: string, items: EventItem[]) =>
    items.length > 0 && (
      <section className="space-y-3" aria-label={title}>
        <h2 className="text-xl font-extrabold">{title}</h2>
        <div className="grid items-start gap-4 md:grid-cols-2">{items.map(card)}</div>
      </section>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Олимпиады, волонтёрство, летние школы"
        lead={<ClampText>Ивенты по датам: запись в один клик, если организатор подключён к UniHelper. Участие, подтверждённое организатором, само попадает в портфолио.</ClampText>}
      />

      {/* Один ряд фильтров: формат и «Мои записи», тип ивента, направление. */}
      <div className="tabs-row items-center" role="toolbar" aria-label="Фильтры ивентов">
        {(
          [
            ["all", "Все"],
            ...(mineCount > 0 || scope === "mine" ? [["mine", `Мои записи · ${mineCount}`] as const] : []),
            ["online", "Онлайн"],
            ["offline", "Офлайн"],
          ] as [Scope, string][]
        ).map(([k, l]) => (
          <button key={k} type="button" className="chip whitespace-nowrap px-3.5 py-2 text-sm" data-on={scope === k} aria-pressed={scope === k} onClick={() => setScope(k)}>{l}</button>
        ))}
        {types.length > 1 && <span className="mx-1 h-6 w-px bg-line-2" aria-hidden />}
        {types.length > 1 &&
          types.map(([k, v]) => (
            <button key={k} type="button" className="chip whitespace-nowrap px-3.5 py-2 text-sm" data-on={type === k} aria-pressed={type === k} onClick={() => setType(type === k ? "all" : k)}>{v}</button>
          ))}
        {tags.length > 0 && (
          <select className="input w-auto py-2 text-sm" aria-label="Направление" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="all">Все направления</option>
            {tags.map((t) => <option key={t} value={t}>{tagName(t)}</option>)}
          </select>
        )}
      </div>

      {EVENTS.some(isExample) && (
        <p className="text-sm text-muted">
          Ивенты с пометкой «[Пример]» — <b>демонстрационные</b>. Остальные добавляют организаторы и команда UniHelper.
        </p>
      )}

      {!list.length &&
        (scope === "mine" && !anyFilterBesidesMine(type, tag) ? (
          <EmptyState
            icon={<Calendar size={20} />}
            title="Ты пока никуда не записан(а)"
            text="Выбери ивент в ленте и нажми «Записаться» — билет появится здесь."
            action={<button className="btn-primary py-2.5 text-sm" onClick={reset}>Смотреть все ивенты</button>}
          />
        ) : (
          <EmptyState
            icon={<Calendar size={20} />}
            title="Под эти фильтры ивентов нет"
            text="Попробуй другой тип или направление."
            action={anyFilter ? <button className="btn-secondary py-2.5 text-sm" onClick={reset}>Сбросить фильтры</button> : undefined}
          />
        ))}

      {group("Скоро — в ближайшие 2 недели", groups.soon)}
      {group("Позже", groups.later)}
      {group("Дата уточняется", groups.tba)}
      {group("Уже прошли", groups.past)}

      {scope !== "mine" && scope !== "offline" && <OnlineForYou kind={onlineKind(type)} />}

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
      {ticketFor && (regs[ticketFor.id] || serverTickets[ticketFor.id]) && (
        <Ticket
          e={ticketFor}
          reg={regs[ticketFor.id] && regs[ticketFor.id].status !== "cancelled" ? regs[ticketFor.id] : { status: "registered", ticket: serverTickets[ticketFor.id], sharedFields: [], at: new Date().toISOString() }}
          onClose={() => setTicketFor(null)}
        />
      )}
      {applyFor && (
        <ApplicationForm
          e={applyFor}
          store={store}
          prev={apps[applyFor.id] ?? null}
          onClose={() => setApplyFor(null)}
          onDone={() => { setApplyFor(null); loadApps(); }}
        />
      )}
      {zoom?.cover && <CoverZoom e={zoom} onClose={() => setZoom(null)} />}
      {inviteFor && <InviteFriends e={inviteFor} onClose={() => setInviteFor(null)} />}
    </div>
  );
}

const anyFilterBesidesMine = (type: string, tag: string) => type !== "all" || tag !== "all";
/** Позвать друзей можно на настоящий ивент, который ещё не закончился. */
const canInvite = (e: EventItem) => !isExample(e) && (eventEndMs(e) ?? Infinity) >= Date.now();

/** Друзья на ивенте: кто позвал и кто из друзей записан — аватарами и именами. */
function FriendsLine({ invitedBy, going }: { invitedBy?: EventPerson[]; going?: EventPerson[] }) {
  const rows = [
    invitedBy?.length ? { label: "Зовёт тебя", people: invitedBy } : null,
    going?.length ? { label: "Из друзей идут", people: going } : null,
  ].filter(Boolean) as { label: string; people: EventPerson[] }[];
  if (!rows.length) return null;
  return (
    <div className="mt-3 space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-[13px]">
          <span className="flex flex-none -space-x-2">
            {r.people.slice(0, 3).map((p) => (
              <UserAvatar key={p.userId} avatar={p.avatar} name={p.name} size={24} className="ring-2 ring-[var(--surface)]" />
            ))}
          </span>
          <span className="min-w-0 text-body">
            <span className="font-semibold">{r.label}:</span> <span translate="no">{namesLine(r.people.map((p) => p.name))}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Тип ленты → вид онлайн-ивента, чтобы один фильтр работал для обоих блоков. */
function onlineKind(type: string): OnlineKind {
  if (type === "all") return "all";
  if (type === "hackathon") return "hackathon";
  if (type === "olympiad") return "contest";
  if (type === "webinar") return "webinar";
  return "other";
}

/**
 * Обложка 16:9 из сервиса обложек (lib/coverLayout.ts): афиша целиком на спокойном фоне её цветов, 16:9 — во весь кадр.
 * Нажатие открывает оригинал крупно.
 */
function EventCover({ e, onZoom }: { e: EventItem; onZoom: () => void }) {
  const bd = badgeDates(e);
  const [broken, setBroken] = useState(false);
  // Наша обложка приходит уже собранной 16:9 (app/api/cover); не получилось — старый способ: оригинал на размытой копии.
  const [raw, setRaw] = useState(false);
  const sb = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const ready = !raw && isOurCover(e.cover, sb);
  if (broken) return null;
  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-line bg-line-3">
      {ready ? (
        <button type="button" onClick={onZoom} className="relative block h-full w-full cursor-zoom-in" aria-label="Открыть обложку крупно">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverSrc(e.cover, sb, 1280)!}
            srcSet={`${coverSrc(e.cover, sb, 640)} 640w, ${coverSrc(e.cover, sb, 1280)} 1280w`}
            sizes="(max-width: 860px) 100vw, 640px"
            alt=""
            loading="lazy"
            onError={() => setRaw(true)}
            className="h-full w-full object-cover"
          />
        </button>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={e.cover} alt="" aria-hidden loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl" />
          <button type="button" onClick={onZoom} className="relative block h-full w-full cursor-zoom-in" aria-label="Открыть обложку крупно">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={e.cover} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-contain" />
          </button>
        </>
      )}
      <div className="pointer-events-none absolute left-3 top-3">
        <DateBadge date={bd.date} end={bd.end} tone="plain" />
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

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;

/** Билет — на сервер: по нему организатор отметит присутствие (в демо и без входа просто не уйдёт). */
function syncTicket(eventId: string, ticket: string, status: "registered" | "waitlist" | "cancelled") {
  if (status !== "cancelled") track("event_join", { kind: status });
  void apiFetch("/api/events/ticket", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ eventId, ticket, status }) }).catch(() => {});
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
    syncTicket(e.id, reg.ticket, reg.status as "registered" | "waitlist");
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(10,14,28,.5)] p-4 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal aria-labelledby="regT" className="card w-full max-w-md space-y-4" onClick={(ev) => ev.stopPropagation()}>
        <h2 id="regT" className="text-xl font-extrabold">{full ? "Лист ожидания" : "Запись"}: <span translate="no">{e.title}</span></h2>
        {full && <p className="text-sm text-body">Мест нет. Если кто-то отменит запись, ты автоматически перейдёшь в список участников.</p>}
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
          {!store.contact && <p className="mt-2 text-xs text-muted">Контактов в профиле нет — передастся только то, что ты выберешь и укажешь позже.</p>}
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
  const lang = useLang();
  const [svg, setSvg] = useState("");
  useEffect(() => {
    // QR открывает бота: организатор из команды бота сканирует камерой и отмечает присутствие.
    const value = BOT ? checkinLink(BOT, reg.ticket) : `unihelper:ticket:${e.id}:${reg.ticket}`;
    QRCode.toString(value, { type: "svg", margin: 1, color: { dark: "#0E1A3A", light: "#FFFFFF" } }).then(setSvg);
    // Записи, сделанные до серверных билетов, тоже должны находиться по QR.
    if (reg.status !== "cancelled") syncTicket(e.id, reg.ticket, reg.status);
  }, [e.id, reg.ticket, reg.status]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,14,28,.5)] p-4" onClick={onClose}>
      <div role="dialog" aria-modal aria-labelledby="tT" className="card w-full max-w-sm space-y-4 text-center" onClick={(ev) => ev.stopPropagation()}>
        <h2 id="tT" className="text-xl font-extrabold">{reg.status === "waitlist" ? "Ты в листе ожидания" : "Твой билет"}</h2>
        <p className="text-sm text-body"><span translate="no">{e.title}</span> · <span translate="no">{whenText(e, lang)}</span></p>
        {reg.status === "registered" && (
          <div className="mx-auto w-48" role="img" aria-label="QR-код билета для отметки присутствия" dangerouslySetInnerHTML={{ __html: svg }} />
        )}
        <p className="text-xs text-muted">Покажи QR организатору на входе: он отсканирует его камерой телефона и отметит присутствие — участие появится в портфолио с пометкой «подтверждено». Telegram-бот из профиля напомнит об ивенте в недельной сводке.</p>
        <button className="btn-primary w-full" onClick={onClose}>Готово</button>
      </div>
    </div>
  );
}

/** Заявка на ивент UniHelper в карточке: подать, статус и ответ организатора, изменить, отозвать, билет после принятия. */
function ApplicationBlock({ e, app, attended, ticket, onApply, onTicket, onChanged }: {
  e: EventItem & { application: ApplicationCfg }; app: MyApplication | null; attended: boolean; ticket: string | null;
  onApply: () => void; onTicket: () => void; onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const open = applicationsOpen(e.application, e.startsAt);
  const live = app && app.status !== "cancelled" ? app : null;
  const until = e.application.deadline ? new Date(e.application.deadline) : null;
  async function withdraw() {
    if (!live || !confirm("Отозвать заявку? Организатор увидит, что ты её отозвал(а).")) return;
    setBusy(true);
    await apiFetch(`/api/events/apply?id=${live.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    onChanged();
  }
  return (
    <div className="mt-4 space-y-2">
      {live && (
        <div className="rounded-xl border border-line p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">Твоя заявка:</span>
            <span className={`pill ${STATUS_TONE[live.status]}`}>{STATUS_LABEL[live.status]}</span>
            <span className="text-xs text-muted">{`обновлена ${new Date(live.updated_at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ })}`}</span>
          </div>
          {live.reply && <p className="mt-2 rounded-lg bg-line-3 px-3 py-2"><b>Ответ организатора:</b> <span translate="no">{live.reply}</span></p>}
          {live.status === "accepted" && !attended && <p className="mt-2 text-xs text-muted">Покажи билет с QR на входе — организатор отметит присутствие, и участие появится в портфолио.</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {attended ? null : live?.status === "accepted" && ticket ? (
          <button className="btn-primary py-2.5 text-sm" onClick={onTicket}>Мой билет</button>
        ) : live && canEdit(live.status) ? (
          open && <button className={live.status === "needs_info" ? "btn-primary py-2.5 text-sm" : "btn-secondary py-2.5 text-sm"} onClick={onApply}>{live.status === "needs_info" ? "Уточнить заявку" : "Изменить заявку"}</button>
        ) : !live ? (
          open ? <button className="btn-primary py-2.5 text-sm" onClick={onApply}>{app?.status === "cancelled" ? "Подать заявку снова" : "Подать заявку"}</button> : <span className="self-center text-sm text-muted">Приём заявок закрыт</span>
        ) : null}
        {live && canWithdraw(live.status) && live.status !== "accepted" && (
          <button className="btn-secondary py-2.5 text-sm" disabled={busy} onClick={withdraw}>Отозвать заявку</button>
        )}
        {!live && open && until && !Number.isNaN(until.getTime()) && (
          <span className="self-center text-xs text-muted">{`заявки до ${until.toLocaleString("ru-RU", { day: "numeric", month: "long", timeZone: TZ })}`}</span>
        )}
      </div>
    </div>
  );
}

/** Ссылка на ивент для друзей и чатов: без входа откроется регистрация, после неё — запись на этот ивент. */
function ShareLink({ id, compact }: { id: string; compact?: boolean }) {
  const [done, setDone] = useState(false);
  async function copy() {
    const url = eventShareUrl(SITE_URL, id);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ url });
      else await navigator.clipboard.writeText(url);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {}
  }
  return (
    <button type="button" onClick={copy} className={`${compact ? "" : "mt-3 "}inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-primary`}>
      {done ? <Check size={15} /> : <Copy size={15} />}
      {done ? "Ссылка скопирована" : compact ? "Ссылка на ивент" : "Поделиться ссылкой на ивент"}
    </button>
  );
}
