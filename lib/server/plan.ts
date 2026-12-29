import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { LIMITS, TRIAL_DAYS, trialEligible, type Plan, type PlanLimits } from "@/lib/plans";
import { supabaseAdmin } from "./supabase";

// Тариф хранится в подписанной cookie «uh_plan» (её ставит сервер: тестовая активация Pro
// или вход в аккаунт с Pro в базе). Клиент подделать её не может.

export const PLAN_COOKIE = "uh_plan";
export const PAID_PLAN_COOKIE = "uh_paid_pro";
const secret = () => process.env.PLAN_SECRET || process.env.MOCK_SECRET || "unihelper-dev-plan-secret";

export function signPlan(plan: Plan, expiresAt: number): string {
  const body = `${plan}.${expiresAt}`;
  return `${body}.${createHmac("sha256", secret()).update(body).digest("base64url")}`;
}

export function readPlanCookie(v: string | undefined): { plan: Plan; expiresAt: number } | null {
  if (!v) return null;
  const [plan, exp, mac] = v.split(".");
  if (!plan || !exp || !mac) return null;
  const expected = createHmac("sha256", secret()).update(`${plan}.${exp}`).digest("base64url");
  const a = Buffer.from(mac), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now() || (plan !== "pro" && plan !== "free")) return null;
  return { plan: plan as Plan, expiresAt: Number(exp) };
}

function cookieFrom(req: Request, name: string): string | undefined {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return undefined;
}

export function planFromRequest(req: Request): Plan {
  if (readPlanCookie(cookieFrom(req, PAID_PLAN_COOKIE))?.plan === "pro") return "pro";
  return readPlanCookie(cookieFrom(req, PLAN_COOKIE))?.plan ?? "free";
}

export function limitsFor(req: Request) {
  return LIMITS[planFromRequest(req)];
}

/**
 * Тариф для запросов без cookie (приложение для телефона ходит с токеном в заголовке Authorization):
 * cookie говорит «pro» — верим ей; иначе смотрим аккаунт — Pro в user_state или одобренная оплата (pro_launch_payments).
 */
export async function planForRequest(req: Request, userId?: string | null): Promise<Plan> {
  if (planFromRequest(req) === "pro") return "pro";
  if (!userId || !req.headers.get("authorization")) return "free";
  const db = supabaseAdmin();
  if (!db) return "free";
  const now = new Date().toISOString();
  const [st, paid] = await Promise.all([
    db.from("user_state").select("plan,plan_expires_at").eq("user_id", userId).maybeSingle().then((r) => r.data, () => null),
    db.from("pro_launch_payments").select("access_until").eq("user_id", userId).eq("status", "approved").gt("access_until", now).limit(1).maybeSingle().then((r) => r.data, () => null),
  ]);
  if (paid) return "pro";
  return st?.plan === "pro" && (!st.plan_expires_at || st.plan_expires_at > now) ? "pro" : "free";
}

export async function limitsForRequest(req: Request, userId?: string | null) {
  return LIMITS[await planForRequest(req, userId)];
}

/** Бесплатная «тестовая» активация Pro на 30 дней убрана: Pro платный (30 000 сум/мес), новым — пробный на 3 дня. */
export function testProAllowed(): boolean {
  return false;
}

/**
 * Пробный Pro новому пользователю: один раз, на TRIAL_DAYS дней, только аккаунтам, созданным с TRIAL_SINCE.
 * Возвращает конец пробного (мс), если выдан сейчас; иначе null. Атомарно в базе (grant_pro_trial).
 */
export async function ensureTrial(user: { id: string; createdAt: string | null }): Promise<number | null> {
  if (!trialEligible(user.createdAt)) return null;
  const db = supabaseAdmin();
  if (!db) return null;
  const { data, error } = await db.rpc("grant_pro_trial", { p_user: user.id, p_days: TRIAL_DAYS });
  if (error || !data) return null;
  return Date.parse(data as string);
}

export async function savePlanForUser(userId: string, plan: Plan, expiresAt: number | null, source: "test" | "paid" | "coins" | "admin" | "trial" | null) {
  const db = supabaseAdmin();
  if (!db) return;
  await db.from("user_state").upsert({ user_id: userId, plan, plan_expires_at: expiresAt ? new Date(expiresAt).toISOString() : null, plan_source: source, updated_at: new Date().toISOString() });
}

/**
 * Кто спрашивает и что ему можно: пользователь по токену (сайт и приложение шлют Authorization),
 * тариф — из cookie или аккаунта, ключ лимитов — по пользователю (без входа — по IP).
 * Так ученики в одной школьной Wi-Fi не делят дневные лимиты ИИ, а Pro в приложении работает как на сайте.
 */
export async function requestPlan(req: Request): Promise<{ userId: string | null; limits: PlanLimits; key: string }> {
  const { getUser } = await import("./auth");
  const { clientKey } = await import("./rateLimit");
  const user = req.headers.get("authorization") ? await getUser(req).catch(() => null) : null;
  const limits = await limitsForRequest(req, user?.id ?? null);
  return { userId: user?.id ?? null, limits, key: clientKey(req, user?.id ?? null) };
}
