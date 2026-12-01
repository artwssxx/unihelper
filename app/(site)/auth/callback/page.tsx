"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import LoginCard from "@/components/auth/LoginCard";
import { SiteFooter, SiteHeaderSimple } from "@/components/site/SiteChrome";
import { supabaseBrowser } from "@/lib/supabaseClient";

// Возврат после входа по ссылке из письма или через Google (PKCE).
export default function AuthCallback() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [dest, setDest] = useState("/dashboard");
  useEffect(() => {
    (async () => {
      const sb = await supabaseBrowser();
      const sp = new URLSearchParams(location.search);
      const next = sp.get("next");
      const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
      setDest(dest);
      const code = sp.get("code");
      // Ссылка из письма (неявный поток): токены — в #фрагменте адреса.
      const hash = new URLSearchParams(location.hash.slice(1));
      const errDesc = sp.get("error_description") || hash.get("error_description");
      if (errDesc) return setErr("Ссылка устарела или уже использована. Запроси новое письмо или войди другим способом.");
      const at = hash.get("access_token"), rt = hash.get("refresh_token");
      if (sb && at && rt) {
        history.replaceState(null, "", location.pathname + location.search);
        const { error } = await sb.auth.setSession({ access_token: at, refresh_token: rt });
        if (error) return setErr("Не получилось войти по ссылке. Запроси новое письмо.");
        return router.replace(dest);
      }
      if (!sb || !code) return setErr("Ссылка для входа неполная или устарела.");
      const { error } = await sb.auth.exchangeCodeForSession(code);
      if (error) setErr("Не получилось завершить вход — ссылка открылась в другом браузере или устарела. Войди ещё раз.");
      else router.replace(dest);
    })();
  }, [router]);
  // Ссылка не сработала (частый случай на телефоне: письмо открылось в другом браузере) — вход по коду.
  if (err) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeaderSimple home />
        <main className="flex flex-1 flex-col items-center gap-4 px-4 pb-6 pt-2">
          <p className="w-full max-w-md rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange-ink-2" role="alert">{err}</p>
          <LoginCard next={dest} haveCode={process.env.NEXT_PUBLIC_EMAIL_OTP === "1"} />
        </main>
        <SiteFooter short />
      </div>
    );
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md text-center" role="status">
        <p className="font-semibold">Входим…</p>
      </div>
    </div>
  );
}
