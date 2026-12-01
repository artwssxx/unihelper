"use client";

import { useState } from "react";
import { apiFetch, useAuth } from "@/lib/auth";
import { reset } from "@/lib/clientStore";

/** Удаление аккаунта: подтверждение словом «удалить», затем выход и очистка данных на устройстве. */
export default function DeleteAccount() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "err">("idle");
  if (!user) return null;

  async function remove() {
    setState("busy");
    const r = await apiFetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "удалить" }) }).catch(() => null);
    if (!r?.ok) {
      setState("err");
      return;
    }
    await signOut().catch(() => {});
    reset();
    location.href = "/";
  }

  return (
    <section className="card space-y-3">
      <h2 className="m-0 text-lg font-extrabold">Удалить аккаунт</h2>
      <p className="text-sm text-body">Удалятся профиль, прогресс, моки, эссе, портфолио, монеты, связь с родителями и сообщения в комьюнити. Это нельзя отменить.</p>
      {!open ? (
        <button type="button" className="btn-secondary text-red" onClick={() => setOpen(true)}>Удалить аккаунт</button>
      ) : (
        <div className="space-y-2">
          <label className="block text-sm font-semibold">
            Чтобы подтвердить, напиши «удалить»
            <input className="input mt-1.5 max-w-xs" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary text-red" disabled={word.trim().toLowerCase() !== "удалить" || state === "busy"} onClick={remove}>
              {state === "busy" ? "Удаляем…" : "Удалить навсегда"}
            </button>
            <button type="button" className="btn-secondary" onClick={() => { setOpen(false); setWord(""); }}>Отмена</button>
          </div>
          {state === "err" && <p className="text-sm font-semibold text-red">Не получилось удалить. Попробуй ещё раз или напиши нам.</p>}
        </div>
      )}
    </section>
  );
}
