"use client";

import { useEffect, useMemo, useState } from "react";
import { Calendar, Check } from "@/components/icons";
import DateBadge from "@/components/ui/DateBadge";
import { track } from "@/lib/analytics";
import { update, useStore } from "@/lib/clientStore";
import { rankOnlineEvents, SOURCE_LABEL, type OnlineEvent } from "@/lib/onlineEvents";

/** Вид ивента — задаёт общий фильтр страницы «Ивенты» (свои чипы у блока не нужны). */
export type OnlineKind = "all" | "hackathon" | "contest" | "webinar" | "other";
let cache: { at: number; items: OnlineEvent[] } | null = null;

const KIND_NAME: Partial<Record<OnlineEvent["kind"], string>> = { hackathon: "Хакатон", contest: "Соревнование", webinar: "Вебинар" };

/**
 * Онлайн-ивенты со всего мира (Devpost, Codeforces, CodeChef), подобранные под направления, класс и портфолио ученика.
 * Ивенты ленты UniHelper здесь не повторяются — они уже есть на странице выше.
 */
export default function OnlineForYou({ kind = "all" }: { kind?: OnlineKind }) {
  const store = useStore();
  const profile = store?.profile;
  const [items, setItems] = useState<OnlineEvent[] | null>(cache && Date.now() - cache.at < 15 * 60_000 ? cache.items : null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (items || failed) return;
    fetch("/api/events/online")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => {
        cache = { at: Date.now(), items: j.items ?? [] };
        setItems(cache.items);
      })
      .catch(() => setFailed(true));
  }, [items, failed]);

  const ranked = useMemo(() => (profile && items ? rankOnlineEvents(items.filter((e) => e.source !== "unihelper"), profile) : []), [profile, items]);
  if (!profile) return null;
  const list = ranked.filter((e) => kind === "all" || (kind === "other" ? !["hackathon", "contest", "webinar"].includes(e.kind) : e.kind === kind));
  // Загрузилось, но подходящих нет — блок не показываем: лента UniHelper на странице и так есть.
  if (items && !list.length) return null;
  const shown = list.slice(0, more ? 18 : 6);
  const planned = new Set((store?.customSteps ?? []).map((s) => s.id));

  const addToPlan = (e: OnlineEvent) => {
    const id = `ev-${e.id}`;
    if (planned.has(id)) return;
    update((s) => ({ customSteps: [...(s.customSteps ?? []), { id, title: `Участвовать: ${e.title}`, month: e.startsAt.slice(0, 7), track: "activities" }] }));
    track("online_event_plan", { source: e.source });
  };

  return (
    <section className="space-y-3" aria-labelledby="onlineT">
      <div>
        <h2 id="onlineT" className="text-xl font-extrabold">Онлайн по твоим направлениям</h2>
        <p className="mt-1 max-w-[680px] text-sm text-body">Хакатоны, соревнования и вебинары, в которых можно участвовать из Узбекистана. Подбор обновляется сам, когда меняются направления, класс или активности в профиле.</p>
      </div>

      {!items && !failed && (
        <div className="grid gap-3 md:grid-cols-2" aria-busy>
          {[0, 1].map((i) => <div key={i} className="card h-36 animate-pulse bg-line-3" />)}
        </div>
      )}
      {failed && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
          <span>Не удалось загрузить онлайн-ивенты.</span>
          <button className="btn-secondary py-2 text-sm" onClick={() => setFailed(false)}>Повторить</button>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {shown.map((e) => {
          const d = new Date(e.startsAt);
          const started = d.getTime() < Date.now();
          const inPlan = planned.has(`ev-${e.id}`);
          const external = !e.url.startsWith("/");
          return (
            <article key={e.id} className="card flex gap-4">
              <DateBadge date={d} tone="orange" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="pill bg-line-3 text-muted">{KIND_NAME[e.kind] ?? "Онлайн"}</span>
                  <span className="pill bg-line-3 text-muted">{SOURCE_LABEL[e.source]}</span>
                  {started && <span className="pill bg-green-soft text-green">идёт сейчас</span>}
                </div>
                <h3 className="mt-2 text-[17px] font-extrabold leading-snug" translate="no">{e.title}</h3>
                <p className="text-[13px] text-muted"><span translate="no">{e.organizer}</span>{e.note && <> · <span>{e.note}</span></>}</p>
                {e.reasons.length > 0 && <p className="mt-1.5 text-[13px] font-semibold text-primary-ink">{e.reasons.slice(0, 3).join(" · ")}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <a className="btn-primary py-2 text-sm" href={e.url} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} onClick={() => track("online_event_open", { source: e.source })}>
                    {external ? "Открыть сайт" : "Подробнее"}
                  </a>
                  <button className="btn-secondary py-2 text-sm" disabled={inPlan} onClick={() => addToPlan(e)}>
                    {inPlan ? <><Check size={16} /> В плане</> : <><Calendar size={16} /> В мой план</>}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {list.length > shown.length && <button className="btn-secondary" onClick={() => setMore(true)}>{`Показать ещё: ${list.length - shown.length}`}</button>}
      {items && <p className="text-xs text-muted">Источники: Devpost, Codeforces и CodeChef. Даты и условия — от организаторов; возраст и правила участия проверь на сайте ивента.</p>}
    </section>
  );
}
