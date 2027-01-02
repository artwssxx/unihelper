import { revalidatePath } from "next/cache";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { CONTENT_KINDS, type ContentKind } from "@/lib/content/schemas";
import { isAdmin } from "@/lib/server/adminAuth";
import { deleteItem, listForAdmin, resetItem, saveItem, storageMode } from "@/lib/server/contentStore";
import { announceEvent } from "@/lib/server/tgEvents";
import type { EventItem } from "@/lib/content/events";

const kindSchema = z.enum(Object.keys(CONTENT_KINDS) as [ContentKind, ...ContentKind[]]);
const deny = () => NextResponse.json({ error: "unauthorized" }, { status: 401 });
const readonly = () => NextResponse.json({ error: "readonly", message: "Сохранение недоступно: подключите Supabase (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) и выполните миграцию 0003." }, { status: 503 });

export async function GET(req: Request) {
  if (!(await isAdmin())) return deny();
  const kind = kindSchema.safeParse(new URL(req.url).searchParams.get("kind"));
  if (!kind.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  return NextResponse.json({ items: await listForAdmin(kind.data), storage: storageMode() });
}

/** Публичные страницы с кешем (ISR, 5 минут) — обновляем сразу после правки в админке, чтобы изменения были видны. */
function refreshPages(kind: ContentKind) {
  try {
    if (kind === "team") revalidatePath("/team");
    if (kind === "muns" || kind === "munPeople") {
      revalidatePath("/muns");
      revalidatePath("/muns/[id]", "page");
    }
    if (kind === "posts") {
      revalidatePath("/blog");
      revalidatePath("/blog/[slug]", "page");
    }
    if (kind === "lessons") {
      revalidatePath("/courses");
      revalidatePath("/courses/[id]", "page");
    }
  } catch (e) {
    console.error("[admin content] revalidate", (e as Error).message);
  }
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return deny();
  if (storageMode() === "readonly") return readonly();
  const body = await req.json().catch(() => null);
  const kind = kindSchema.safeParse(body?.kind);
  if (!kind.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const r = await saveItem(kind.data, body.data);
    if (r.ok) refreshPages(kind.data);
    // Новый ивент — подписчикам бота (один раз на ивент; старые уже отмечены как разосланные).
    if (r.ok && kind.data === "events") after(() => announceEvent(body.data as EventItem).then(() => undefined).catch(() => undefined));
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "validation", message: r.error }, { status: 422 });
  } catch (e) {
    console.error("[admin content] save", (e as Error).message);
    return NextResponse.json({ error: "storage", message: `Не получилось сохранить в базе: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return deny();
  if (storageMode() === "readonly") return readonly();
  const body = await req.json().catch(() => null);
  const kind = kindSchema.safeParse(body?.kind);
  if (!kind.success || typeof body?.id !== "string") return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    await deleteItem(kind.data, body.id);
    refreshPages(kind.data);
  } catch (e) {
    return NextResponse.json({ error: "storage", message: `Не получилось удалить в базе: ${(e as Error).message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

// Сбросить правку: вернуть значение из кода.
export async function POST(req: Request) {
  if (!(await isAdmin())) return deny();
  if (storageMode() === "readonly") return readonly();
  const body = await req.json().catch(() => null);
  const kind = kindSchema.safeParse(body?.kind);
  if (!kind.success || body?.action !== "reset" || typeof body?.id !== "string") return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    await resetItem(kind.data, body.id);
    refreshPages(kind.data);
  } catch (e) {
    return NextResponse.json({ error: "storage", message: `Не получилось сбросить в базе: ${(e as Error).message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
