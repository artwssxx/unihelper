import { AppState, Linking, Platform, type NativeEventSubscription } from "react-native";
import { useSyncExternalStore } from "react";
import { completeLogin } from "~/lib/auth";
import { GOOGLE_WEB_CLIENT_ID, SITE } from "~/lib/config";
import { supabase } from "~/lib/supabase";

// Вход прямо из приложения, без окна браузера:
// Telegram — через бота (/api/auth/app-tg): приложение создаёт запрос, ученик подтверждает его кнопкой в боте;
// почта — ссылка из письма ведёт на сайт, сайт возвращает в приложение одноразовый ключ (/app-login);
// Google — системное окно выбора аккаунта, токен Google → Supabase (signInWithIdToken).

// ── Telegram ──
export type TgPhase = "idle" | "starting" | "waiting" | "finishing" | "denied" | "expired" | "error";
type TgState = { phase: TgPhase; link: string | null };
let tgState: TgState = { phase: "idle", link: null };
let pending: { id: string; secret: string } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let appSub: NativeEventSubscription | null = null;
const subs = new Set<() => void>();
const setTg = (p: Partial<TgState>) => { tgState = { ...tgState, ...p }; subs.forEach((f) => f()); };

export const useTelegramLogin = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => tgState, () => tgState);

const post = (body: object) => fetch(`${SITE}/api/auth/app-tg`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function stop() {
  if (timer) clearTimeout(timer);
  timer = null;
  appSub?.remove();
  appSub = null;
}

async function poll() {
  if (!pending) return;
  if (timer) { clearTimeout(timer); timer = null; }
  const req = pending;
  try {
    const r = await post({ action: "poll", id: req.id, secret: req.secret });
    const j = (await r.json().catch(() => ({}))) as { status?: string; tokenHash?: string };
    if (pending !== req) return;
    if (j.status === "approved" && j.tokenHash) {
      pending = null; stop(); setTg({ phase: "finishing" });
      const ok = await completeLogin(j.tokenHash);
      setTg({ phase: ok ? "idle" : "error", link: null });
      return;
    }
    if (j.status === "denied" || j.status === "expired" || j.status === "used") {
      pending = null; stop(); setTg({ phase: j.status === "denied" ? "denied" : "expired" });
      return;
    }
    if (j.status === "error") { pending = null; stop(); setTg({ phase: "error" }); return; }
  } catch {}
  timer = setTimeout(poll, 2000);
}

export async function startTelegramLogin() {
  cancelTelegramLogin();
  setTg({ phase: "starting", link: null });
  try {
    const r = await post({ action: "create" });
    if (!r.ok) throw new Error(String(r.status));
    const j = (await r.json()) as { id: string; secret: string; link: string };
    pending = { id: j.id, secret: j.secret };
    setTg({ phase: "waiting", link: j.link });
    appSub = AppState.addEventListener("change", (s) => { if (s === "active") poll(); });
    timer = setTimeout(poll, 2500);
    await Linking.openURL(j.link).catch(() => {});
  } catch {
    setTg({ phase: "error" });
  }
}

export const reopenTelegram = () => { if (tgState.link) Linking.openURL(tgState.link).catch(() => {}); };

export function cancelTelegramLogin() {
  pending = null;
  stop();
  setTg({ phase: "idle", link: null });
}

// ── Почта ──
export async function sendEmailLink(email: string): Promise<"ok" | "invalid" | "limit" | "error"> {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return "invalid";
  const { error } = await supabase.auth.signInWithOtp({ email: e, options: { emailRedirectTo: `${SITE}/auth/callback?next=${encodeURIComponent("/app-login")}`, shouldCreateUser: true } });
  if (!error) return "ok";
  return error.status === 429 || /rate|too many|seconds/i.test(error.message) ? "limit" : "error";
}

// ── Google ──
let configured = false;
export const googleAvailable = Platform.OS === "android";

export async function googleLogin(): Promise<"ok" | "cancel" | "not_configured" | "no_play" | "error"> {
  if (!googleAvailable) return "error";
  const g = await import("@react-native-google-signin/google-signin");
  if (!configured) { g.GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID }); configured = true; }
  try {
    await g.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await g.GoogleSignin.signIn();
    if (res.type !== "success") return "cancel";
    const token = res.data.idToken;
    if (!token) return "error";
    const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token });
    return error ? "error" : "ok";
  } catch (e) {
    const code = String((e as { code?: unknown })?.code ?? "");
    if (code === g.statusCodes.SIGN_IN_CANCELLED || code === g.statusCodes.IN_PROGRESS) return "cancel";
    if (code === g.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return "no_play";
    // DEVELOPER_ERROR (код 10): в Google Cloud ещё нет Android-клиента с этим пакетом и отпечатком подписи.
    if (code === "10" || /DEVELOPER_ERROR/i.test(String((e as Error)?.message))) return "not_configured";
    return "error";
  }
}

// ── Apple (только iPhone) ──
// App Store требует вход через Apple, если в приложении есть вход через Google или другой сервис (правило 4.8).
// Apple отдаёт identityToken с хешем nonce — Supabase проверяет его и создаёт/открывает аккаунт (провайдер apple,
// в «Client IDs» провайдера — bundle id приложения net.unihelper.app).
export const appleAvailable = Platform.OS === "ios";

export async function appleLogin(): Promise<"ok" | "cancel" | "unavailable" | "error"> {
  if (!appleAvailable) return "unavailable";
  const Apple = await import("expo-apple-authentication");
  const Crypto = await import("expo-crypto");
  if (!(await Apple.isAvailableAsync().catch(() => false))) return "unavailable";
  const raw = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  try {
    const cred = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
    if (!cred.identityToken) return "error";
    const { error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: cred.identityToken, nonce: raw });
    if (error) return "error";
    // Имя Apple отдаёт только при первом входе — сохраняем в метаданные аккаунта, чтобы сайт и бот знали, как обращаться.
    const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(" ").trim();
    if (name) await supabase.auth.updateUser({ data: { full_name: name } }).catch(() => {});
    return "ok";
  } catch (e) {
    return String((e as { code?: unknown })?.code ?? "") === "ERR_REQUEST_CANCELED" ? "cancel" : "error";
  }
}
