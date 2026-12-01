"use client";

import { useState } from "react";
import * as I from "@/components/icons";

const KINDS = [["school", "Школа или лицей"], ["university", "Вуз"], ["organizer", "Организатор ивентов"], ["other", "Другое"]] as const;

/** «Написать нам» для школ, вузов и организаторов: заявка уходит команде (база + Telegram). */
export default function PartnerForm() {
  const [f, setF] = useState({ kind: "school", org: "", name: "", contact: "", message: "" });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const ok = f.org.trim().length >= 2 && f.name.trim().length >= 2 && f.contact.trim().length >= 5 && consent;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!ok) return;
    setState("busy");
    const r = await fetch("/api/partners", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, consent: true }) }).catch(() => null);
    setState(r?.ok ? "ok" : "err");
  }

  if (state === "ok")
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-green-soft p-5 text-green">
        <I.Check size={22} className="mt-0.5 flex-none" />
        <p className="font-semibold">Спасибо! Заявка у команды — ответим в течение двух рабочих дней по указанному контакту.</p>
      </div>
    );

  return (
    <form onSubmit={send} className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-semibold sm:col-span-2">
        Кто вы
        <select className="input mt-1.5" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
          {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Организация
        <input className="input mt-1.5" maxLength={120} value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })} placeholder="Например: лицей № 1" />
      </label>
      <label className="block text-sm font-semibold">
        Ваше имя
        <input className="input mt-1.5" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </label>
      <label className="block text-sm font-semibold sm:col-span-2">
        Телефон, Telegram или почта
        <input className="input mt-1.5" maxLength={120} value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} placeholder="+998 … или @username" />
      </label>
      <label className="block text-sm font-semibold sm:col-span-2">
        Что хотите обсудить <span className="font-normal text-muted">(необязательно)</span>
        <textarea className="input mt-1.5 min-h-[96px]" maxLength={1000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
      </label>
      <label className="flex items-start gap-2.5 text-sm text-body sm:col-span-2">
        <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-[var(--pri)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        Согласен(на), чтобы UniHelper использовал эти контакты только для ответа на заявку.
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={!ok || state === "busy"}>{state === "busy" ? "Отправляем…" : "Отправить заявку"}</button>
        {/* Почему кнопка серая — подсказка рядом (обращение на «вы»: форма для школ, вузов и организаторов). */}
        {!ok && state !== "err" && <span className="text-sm text-muted">Заполните организацию, имя и контакт и отметьте согласие.</span>}
        {state === "err" && <span className="text-sm font-semibold text-red">Не получилось отправить. Попробуйте ещё раз через минуту.</span>}
      </div>
    </form>
  );
}
