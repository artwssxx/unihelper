"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabaseClient";

// Раздел сайта внутри приложения для телефона (mobile/, экран web): приложение передаёт одноразовый ключ
// (POST /api/auth/app-session) — здесь из него создаётся СВОЯ сессия встроенного браузера, и открывается нужный раздел.
// Шапку, меню и подвал сайта в этом режиме прячет флаг data-app (?uh_app=1).
export default function AppEmbed() {
  const [error, setError] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const hash = q.get("token_hash");
    const raw = q.get("next") || "/dashboard";
    const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/dashboard";
    const go = () => location.replace(next + (next.includes("?") ? "&" : "?") + "uh_app=1");
    (async () => {
      const sb = await supabaseBrowser();
      if (!sb) return setError(true);
      if (hash) {
        const { error } = await sb.auth.verifyOtp({ token_hash: hash, type: "magiclink" });
        if (error && !(await sb.auth.getSession()).data.session) return setError(true);
      }
      go();
    })().catch(() => setError(true));
  }, []);
  return (
    <main className="flex min-h-[100svh] items-center justify-center px-6 text-center">
      <p className="text-muted">{error ? "Не получилось открыть раздел. Вернись назад и попробуй ещё раз." : "Открываем…"}</p>
    </main>
  );
}
