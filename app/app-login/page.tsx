"use client";

import { useEffect, useState } from "react";
import LoginCard from "@/components/auth/LoginCard";
import * as I from "@/components/icons";
import { apiFetch, useAuth } from "@/lib/auth";

// Страница-мост для приложения на телефоне (mobile/): открывается в защищённом окне браузера.
// Не вошёл — обычный вход (Telegram, Google, почта); вошёл — одноразовый ключ и возврат в приложение по unihelper://auth.
const back = (hash: string) => `unihelper://auth?token_hash=${encodeURIComponent(hash)}`;

export default function AppLogin() {
  const { user, ready } = useAuth();
  const [hash, setHash] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!ready || !user || hash) return;
    apiFetch("/api/auth/app-session", { method: "POST" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { tokenHash: string }) => {
        setHash(d.tokenHash);
        location.href = back(d.tokenHash);
      })
      .catch(() => setError(true));
  }, [ready, user, hash]);

  return (
    <main className="mx-auto flex min-h-[100svh] max-w-[440px] flex-col justify-center px-5 py-10">
      {!ready ? (
        <p className="text-center text-muted">Загрузка…</p>
      ) : !user ? (
        <LoginCard next="/app-login" title="Вход в приложение UniHelper" lead="Войди любым способом — после этого вернёшься в приложение уже вошедшим." signupHint={false} />
      ) : (
        <div className="card space-y-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary-ink"><I.Check size={26} /></div>
          <h1 className="text-[24px] font-extrabold">{error ? "Не получилось" : "Вход выполнен"}</h1>
          <p className="text-body">
            {error ? "Не удалось передать вход в приложение. Обнови страницу и попробуй ещё раз." : "Возвращаемся в приложение. Если оно не открылось само — нажми кнопку."}
          </p>
          {hash && !error && <a href={back(hash)} className="btn-primary w-full">Вернуться в приложение</a>}
        </div>
      )}
    </main>
  );
}
