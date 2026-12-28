import { NextResponse } from "next/server";
import { getUser } from "@/lib/server/auth";
import { takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";

// Мост входа в приложение (mobile/): вошедший на сайте получает одноразовый ключ входа (token_hash).
// Приложение подтверждает его само и получает СВОЮ сессию — токены браузера в приложение не передаются,
// иначе обновление токена в одном месте выкидывало бы из другого. Письмо не отправляется.
export async function POST(req: Request) {
  const db = supabaseAdmin();
  const user = db ? await getUser(req) : null;
  if (!db || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!takeQuota(`app-session:${user.id}`, 200).ok) return NextResponse.json({ error: "limit" }, { status: 429 });
  const { data } = await db.auth.admin.getUserById(user.id);
  const email = data?.user?.email;
  if (!email) return NextResponse.json({ error: "no_email" }, { status: 400 });
  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error || !link.data.properties?.hashed_token) {
    console.error("[app-session]", link.error?.message);
    return NextResponse.json({ error: "auth_failed" }, { status: 500 });
  }
  return NextResponse.json({ tokenHash: link.data.properties.hashed_token }, { headers: { "cache-control": "no-store" } });
}
