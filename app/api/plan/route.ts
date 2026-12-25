import { NextResponse } from "next/server";
import { z } from "zod";
import { launchAccessUntil } from "@/lib/server/proLaunch";
import { getUser } from "@/lib/server/auth";
import { PAID_PLAN_COOKIE, PLAN_COOKIE, readPlanCookie, savePlanForUser, signPlan, testProAllowed } from "@/lib/server/plan";
import { supabaseAdmin } from "@/lib/server/supabase";

export async function GET(req: Request) {
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)uh_plan=([^;]+)/)?.[1];
  const p = readPlanCookie(cookie ? decodeURIComponent(cookie) : undefined);
  const user = await getUser(req);
  const [accessUntil, st] = user
    ? await Promise.all([
      launchAccessUntil(user.id).catch(() => null),
      supabaseAdmin()?.from("user_state").select("plan,plan_expires_at,plan_source").eq("user_id", user.id).maybeSingle().then((r) => r.data, () => null) ?? null,
    ])
    : [null, null];
  const expiresAt = accessUntil ? Math.max(accessUntil, p?.plan === "pro" ? p.expiresAt : 0) : p?.expiresAt ?? null;
  // Откуда Pro: оплата (paid), пробный (trial), монеты, команда — для подписи на странице тарифов.
  const accountPro = st?.plan === "pro" && (!st.plan_expires_at || Date.parse(st.plan_expires_at) > Date.now());
  const source = accessUntil ? "paid" : accountPro ? (st?.plan_source ?? null) : p?.plan === "pro" ? "test" : null;
  const res = NextResponse.json({
    plan: accessUntil ? "pro" : p?.plan ?? "free",
    expiresAt,
    earlyAccessUntil: accessUntil,
    source,
    testAllowed: testProAllowed(),
  });
  if (accessUntil) {
    res.cookies.set(PAID_PLAN_COOKIE, signPlan("pro", accessUntil), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: new Date(accessUntil) });
  } else if (req.headers.get("cookie")?.includes(PAID_PLAN_COOKIE + "=")) {
    res.cookies.set(PAID_PLAN_COOKIE, "", { path: "/", maxAge: 0 });
  }
  return res;
}

const body = z.object({ action: z.enum(["activate-test", "cancel"]) });

// Бесплатная тестовая активация Pro убрана (testProAllowed() = false): Pro платный, новым — пробный на 3 дня.
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const user = await getUser(req);
  const res = NextResponse.json({ ok: true });
  if (parsed.data.action === "activate-test") {
    if (!testProAllowed()) return NextResponse.json({ error: "test_disabled" }, { status: 403 });
    if (!user) return NextResponse.json({ error: "login_required" }, { status: 401 });
    const exp = Date.now() + 30 * 86400_000;
    res.cookies.set(PLAN_COOKIE, signPlan("pro", exp), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: new Date(exp) });
    if (user) await savePlanForUser(user.id, "pro", exp, "test");
  } else {
    res.cookies.set(PLAN_COOKIE, "", { path: "/", maxAge: 0 });
    if (user) await savePlanForUser(user.id, "free", null, null);
  }
  return res;
}
