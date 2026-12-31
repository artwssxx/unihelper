"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import { useAuth } from "@/lib/auth";

// Форма «Добавить свой MUN»: название и контакт обязательны, остальное — по желанию.

type F = { who: "organizer" | "participant"; name: string; dates: string; city: string; venue: string; price: string; deadline: string; link: string; committees: string; contactName: string; contact: string; message: string; consent: boolean };

export default function AddMunForm() {
  const { user } = useAuth();
  const [f, setF] = useState<F>({ who: "organizer", name: "", dates: "", city: "", venue: "", price: "", deadline: "", link: "", committees: "", contactName: user?.name ?? "", contact: "", message: "", consent: false });
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [err, setErr] = useState("");
  const set = <K extends keyof F>(k: K, v: F[K]) => setF((x) => ({ ...x, [k]: v }));
  const field = "mt-1 block w-full rounded-[4px] border px-3 py-2.5 text-[15px]";
  const fs = { borderColor: "var(--mun-line-2)", background: "var(--mun-bg-2)", color: "var(--mun-ink)" };
  const label = "block text-sm font-semibold";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (f.name.trim().length < 2) return setErr("Напиши название MUN.");
    if (f.contactName.trim().length < 2 || f.contact.trim().length < 4) return setErr("Оставь имя и контакт (Telegram или телефон) — чтобы мы могли уточнить детали.");
    if (!f.consent) return setErr("Подтверди согласие на обработку контакта.");
    setState("sending");
    const r = await fetch("/api/muns/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) }).catch(() => null);
    if (r?.ok) return setState("done");
    setState("error");
    setErr(r?.status === 429 ? "Слишком много заявок за сегодня — попробуй завтра или напиши в Telegram." : "Не получилось отправить. Попробуй ещё раз или напиши в Telegram.");
  }

  if (state === "done") {
    return (
      <div className="mt-6 p-5" style={{ background: "color-mix(in srgb, var(--mun-green) 14%, transparent)" }}>
        <p className="flex items-center gap-2 font-semibold" style={{ color: "var(--mun-green)" }}><I.Check size={18} /> Заявка отправлена</p>
        <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>Команда проверит данные и опубликует MUN. Если что-то нужно уточнить — напишем по контакту из заявки.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
      <fieldset>
        <legend className={label}>Кто ты</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {([["organizer", "Организатор MUN"], ["participant", "Участник — знаю о MUN"]] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => set("who", v)} className="min-h-10 rounded-[4px] border px-4 text-sm font-semibold" style={f.who === v ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" } : { borderColor: "var(--mun-line-2)" }} aria-pressed={f.who === v}>
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <label className={label}>Название MUN *<input value={f.name} onChange={(e) => set("name", e.target.value)} className={field} style={fs} placeholder="Например, Tashkent Model UN 2027" maxLength={120} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Даты<input value={f.dates} onChange={(e) => set("dates", e.target.value)} className={field} style={fs} placeholder="12–13 февраля 2027" maxLength={80} /></label>
        <label className={label}>Дедлайн регистрации<input value={f.deadline} onChange={(e) => set("deadline", e.target.value)} className={field} style={fs} placeholder="1 февраля" maxLength={60} /></label>
        <label className={label}>Город<input value={f.city} onChange={(e) => set("city", e.target.value)} className={field} style={fs} placeholder="Ташкент" maxLength={60} /></label>
        <label className={label}>Цена участия<input value={f.price} onChange={(e) => set("price", e.target.value)} className={field} style={fs} placeholder="150 000 сум или бесплатно" maxLength={80} /></label>
      </div>
      <label className={label}>Место проведения<input value={f.venue} onChange={(e) => set("venue", e.target.value)} className={field} style={fs} placeholder="Площадка, адрес" maxLength={200} /></label>
      <label className={label}>Ссылка (сайт, пост, форма регистрации)<input value={f.link} onChange={(e) => set("link", e.target.value)} className={field} style={fs} placeholder="https://…" maxLength={300} inputMode="url" /></label>
      <label className={label}>Комитеты и повестки<textarea value={f.committees} onChange={(e) => set("committees", e.target.value)} className={`${field} min-h-28`} style={fs} placeholder={"UNSC — The question of …\nUNHRC — …\nЧеиры, если уже известны"} maxLength={2000} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Твоё имя *<input value={f.contactName} onChange={(e) => set("contactName", e.target.value)} className={field} style={fs} maxLength={80} autoComplete="name" /></label>
        <label className={label}>Telegram или телефон *<input value={f.contact} onChange={(e) => set("contact", e.target.value)} className={field} style={fs} placeholder="@username" maxLength={120} /></label>
      </div>
      <label className={label}>Комментарий<textarea value={f.message} onChange={(e) => set("message", e.target.value)} className={`${field} min-h-20`} style={fs} placeholder="Хотите принимать заявки через UniHelper? Нужны поля формы — напишите здесь." maxLength={1500} /></label>
      <label className="flex items-start gap-3 text-sm" style={{ color: "var(--mun-muted)" }}>
        <input type="checkbox" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--mun-gold)]" />
        Согласен(на), чтобы команда UniHelper использовала контакт только для связи по этому MUN.
      </label>
      {err && <p className="rounded-[4px] px-3 py-2 text-sm font-semibold" style={{ background: "color-mix(in srgb, var(--mun-red) 15%, transparent)", color: "var(--mun-red)" }}>{err}</p>}
      <button type="submit" disabled={state === "sending"} className="mun-btn mun-btn-pri disabled:opacity-60">
        {state === "sending" ? "Отправляем…" : "Отправить заявку"}
      </button>
    </form>
  );
}
