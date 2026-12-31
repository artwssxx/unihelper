"use client";

import { useEffect, useState } from "react";

// Заявки «Добавить свой MUN» с сайта: новые сверху, «Добавлен» / «Отклонить».
type Sub = { id: string; created_at: string; who: string; name: string; dates: string; city: string; venue: string; price: string; deadline: string; link: string; committees: string; contact_name: string; contact: string; message: string; status: string };

export default function MunSubmissions() {
  const [items, setItems] = useState<Sub[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    fetch("/api/admin/muns").then((r) => (r.ok ? r.json() : { items: [] })).then((j: { items: Sub[] }) => setItems(j.items)).catch(() => setItems([]));
  }, []);
  async function mark(id: string, status: string) {
    setItems((xs) => xs?.map((x) => (x.id === id ? { ...x, status } : x)) ?? null);
    await fetch("/api/admin/muns", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, status }) }).catch(() => null);
  }
  if (!items) return null;
  const shown = all ? items : items.filter((x) => x.status === "new");
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">Заявки «Добавить свой MUN» {items.filter((x) => x.status === "new").length ? `· новых ${items.filter((x) => x.status === "new").length}` : ""}</h2>
        <button type="button" className="btn btn-ghost min-h-9 px-3 text-sm" onClick={() => setAll((x) => !x)}>{all ? "Только новые" : "Показать все"}</button>
      </div>
      {!shown.length ? (
        <p className="mt-2 text-sm text-muted">{all ? "Заявок пока нет." : "Новых заявок нет."}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {shown.map((x) => (
            <li key={x.id} className="rounded-xl border border-line p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <b translate="no">{x.name}</b>
                <span className="text-xs text-muted">{new Date(x.created_at).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" })} · {x.who === "organizer" ? "организатор" : "участник"} · {x.status === "new" ? "новая" : x.status === "added" ? "добавлен" : "отклонена"}</span>
              </div>
              <dl className="mt-1.5 grid gap-x-4 gap-y-0.5 sm:grid-cols-2" translate="no">
                {[["Даты", x.dates], ["Место", [x.city, x.venue].filter(Boolean).join(", ")], ["Цена", x.price], ["Дедлайн", x.deadline], ["Ссылка", x.link], ["Контакт", `${x.contact_name} — ${x.contact}`]].filter(([, v]) => v).map(([k, v]) => (
                  <div key={k}><dt className="inline text-muted">{k}: </dt><dd className="inline break-words">{v}</dd></div>
                ))}
              </dl>
              {x.committees && <p className="mt-1.5 whitespace-pre-wrap text-muted" translate="no">{x.committees}</p>}
              {x.message && <p className="mt-1.5 whitespace-pre-wrap" translate="no">{x.message}</p>}
              {x.status === "new" && (
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn btn-primary min-h-9 px-3 text-sm" onClick={() => mark(x.id, "added")}>Добавлен на сайт</button>
                  <button type="button" className="btn btn-ghost min-h-9 px-3 text-sm" onClick={() => mark(x.id, "rejected")}>Отклонить</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
