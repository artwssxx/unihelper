import type { Session } from "@supabase/supabase-js";
import * as WebBrowser from "expo-web-browser";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { APP_SCHEME, SITE } from "./config";
import { supabase } from "./supabase";

// Вход — через страницу-мост сайта /app-login в системном браузере: там работают Telegram, Google и почта.
// После входа сайт отдаёт одноразовый ключ (token_hash) по ссылке unihelper://auth — из него приложение создаёт свою сессию.

type Ctx = { session: Session | null; ready: boolean; signIn: () => Promise<"ok" | "cancel" | "error">; signOut: () => Promise<void> };
const AuthCtx = createContext<Ctx>({ session: null, ready: false, signIn: async () => "cancel", signOut: async () => {} });

const done = new Map<string, Promise<boolean>>();
/** Подтверждает одноразовый ключ. Повторный вызов с тем же ключом ждёт первый (ссылку могут поймать и окно входа, и роутер). */
export function completeLogin(tokenHash: string): Promise<boolean> {
  if (!done.has(tokenHash)) {
    done.set(tokenHash, supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" }).then(({ error }) => {
      if (!error) void import("./analytics").then((a) => a.track("login", { method: "app" }));
      return !error;
    }));
  }
  return done.get(tokenHash)!;
}

export function tokenFromUrl(url: string): string | null {
  const m = /[?#&]token_hash=([^&#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const signIn = async () => {
    try {
      const res = await WebBrowser.openAuthSessionAsync(`${SITE}/app-login`, `${APP_SCHEME}://auth`);
      if (res.type !== "success") return "cancel";
      const hash = tokenFromUrl(res.url);
      if (!hash) return "error";
      return (await completeLogin(hash)) ? "ok" : "error";
    } catch {
      return "error";
    }
  };
  const signOut = async () => { await supabase.auth.signOut({ scope: "local" }); };
  return <AuthCtx.Provider value={{ session, ready, signIn, signOut }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
