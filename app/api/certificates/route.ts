import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { findCertificate, issueCertificate, myCertificates } from "@/lib/server/certificates";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";

// GET ?code=UH-… — публичная проверка; GET без кода — мои сертификаты; POST — получить сертификат курса.
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code");
  if (code) {
    if (!takeQuota(clientKey(req) + ":certcheck", 60).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    const cert = await findCertificate(code.toUpperCase());
    return cert ? NextResponse.json({ cert }) : NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  return NextResponse.json({ certs: await myCertificates(user.id) });
}

const body = z.object({ courseId: z.string().max(40), name: z.string().max(120) });
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await issueCertificate(user.id, parsed.data.courseId, parsed.data.name);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "db" || r.error === "no_db" ? 500 : 400 });
  return NextResponse.json({ cert: r.cert });
}
