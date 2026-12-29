"use client";

import { useEffect } from "react";

// Кнопка «Вернуться в приложение» из бота (вход в приложение через Telegram): Telegram разрешает в кнопках только https,
// поэтому ведём сюда, а отсюда — в приложение по его схеме. Приложение само ждёт подтверждения и завершит вход.
const APP_URL = "unihelper://login";

export default function AppReturn() {
  useEffect(() => { location.href = APP_URL; }, []);
  return (
    <main className="flex min-h-[100svh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-muted">Возвращаемся в приложение UniHelper…</p>
      <a href={APP_URL} className="btn-primary rounded-2xl px-5 py-3 font-bold">Открыть приложение</a>
    </main>
  );
}
