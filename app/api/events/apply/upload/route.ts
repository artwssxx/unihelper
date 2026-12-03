import { NextResponse } from "next/server";
import { getUser } from "@/lib/server/auth";
import { uploadApplicationFile } from "@/lib/server/eventApplications";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";

// Один файл заявки (поле «Файл» или чек об оплате): JPG, PNG, WEBP или PDF до 4 МБ. Хранится в закрытом хранилище.
export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":apply-file", 40).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const eventId = String(form?.get("eventId") ?? "");
  const field = String(form?.get("field") ?? "");
  if (!(file instanceof File) || !eventId || !/^[a-z0-9_-]{1,40}$/.test(field)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await uploadApplicationFile(user.id, eventId, field, file.name, new Uint8Array(await file.arrayBuffer()));
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "db" ? 500 : 400 });
  return NextResponse.json({ file: { field: r.file.field, path: r.file.path, name: r.file.name, size: r.file.size } });
}
