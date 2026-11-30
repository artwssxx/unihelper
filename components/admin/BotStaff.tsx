"use client";

import { useEffect, useState } from "react";

type Staff = { id: string; telegram_id: number | null; username: string | null; role: "admin" | "moderator"; label: string; added_by: string; created_at: string };
type Action = { telegram_id: number; role: string; action: string; ref: string | null; at: string };
const ACTION: Record<string, string> = { event_create: "добавил ивент", event_hide: "скрыл ивент", pay_approve: "подтвердил оплату", pay_reject: "отклонил оплату", report_hide: "скрыл по жалобе", report_dismiss: "отклонил жалобу", mod_add: "добавил модератора", mod_remove: "убрал модератора" };

/** Команда бота: кто может добавлять ивенты (модераторы) и управлять ботом (админы). */
export default function BotStaff() {
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [actions, setActions] = useState<Action[]>([]);
  const [who, setWho] = useState("");
  const [role, setRole] = useState<"moderator" | "admin">("moderator");
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => fetch("/api/admin/telegram/staff", { cache: "no-store" }).then((r) => r.json()).then((j) => { setStaff(j.staff ?? []); setActions(j.actions ?? []); }).catch(() => setStaff([]));
  useEffect(() => { load(); }, []);

  async function addStaff() {
    setMsg(null);
    const r = await fetch("/api/admin/telegram/staff", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who, role, label }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(j.message ?? "Не получилось добавить.");
    setWho("");
    setLabel("");
    setMsg(`Готово. Пусть человек напишет боту /staff.`);
    load();
  }
  async function remove(id: string) {
    if (!confirm("Снять роль?")) return;
    await fetch(`/api/admin/telegram/staff?id=${id}`, { method: "DELETE" });
    load();
  }
  const name = (tgId: number) => {
    const s = staff?.find((x) => x.telegram_id === tgId);
    return s?.username ? `@${s.username}` : s?.label || String(tgId);
  };

  return (
    <div className="card space-y-4">
      <div>
        <h2 className="m-0 text-xl font-extrabold">Команда бота</h2>
        <p className="mt-1 text-sm text-body">
          <b>Модератор</b> добавляет ивенты прямо в боте: присылает обложку, описание, дату и ссылку на регистрацию (или запись через UniHelper), видит предпросмотр и публикует. <b>Админ</b> — то же, плюс статистика, подтверждение оплат Pro, жалобы комьюнити и добавление модераторов командой <code>/mod @username</code>. В боте всё открывается командой <code>/staff</code>.
        </p>
        <p className="mt-1 text-xs text-muted">Надёжнее выдавать роль по числовому ID: человек пишет боту /id и присылает номер. По @username роль привяжется, когда он впервые напишет боту.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm font-semibold">Telegram ID или @username<input className="input mt-1 w-56" value={who} onChange={(e) => setWho(e.target.value)} placeholder="123456789 или @name" /></label>
        <label className="text-sm font-semibold">Роль
          <select className="input mt-1 w-40" value={role} onChange={(e) => setRole(e.target.value as "moderator" | "admin")}><option value="moderator">Модератор</option><option value="admin">Админ</option></select>
        </label>
        <label className="text-sm font-semibold">Заметка<input className="input mt-1 w-48" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Имя, организация" /></label>
        <button className="btn-primary" disabled={who.trim().length < 3} onClick={addStaff}>Выдать роль</button>
      </div>
      {msg && <p className="text-sm font-semibold">{msg}</p>}
      {staff === null ? <div className="h-16 animate-pulse rounded-xl bg-line-3" /> : !staff.length ? <p className="text-sm text-muted">Пока никого.</p> : (
        <ul className="divide-y divide-line-3 rounded-2xl border border-line">
          {staff.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
              <span>
                <span className={`pill mr-2 ${s.role === "admin" ? "bg-primary-soft text-primary-ink" : "bg-line-3 text-ink-2"}`}>{s.role === "admin" ? "админ" : "модератор"}</span>
                {s.username && <b>@{s.username} </b>}{s.telegram_id ? <code className="text-muted">{s.telegram_id}</code> : <span className="text-orange-ink">ещё не писал боту</span>}
                {s.label && <span className="text-muted"> — {s.label}</span>}
              </span>
              <button className="text-xs font-bold text-muted hover:text-red" onClick={() => remove(s.id)}>Снять роль</button>
            </li>
          ))}
        </ul>
      )}
      {actions.length > 0 && (
        <div>
          <b className="text-sm">Последние действия в боте</b>
          <ul className="mt-1.5 space-y-1 text-xs text-body">
            {actions.map((a, i) => <li key={i}>{new Date(a.at).toLocaleString("ru-RU")} · {name(a.telegram_id)} ({a.role === "admin" ? "админ" : "модератор"}) {ACTION[a.action] ?? a.action}{a.ref ? ` · ${a.ref.slice(0, 24)}` : ""}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
