import "server-only";
import { supabaseAdmin } from "./supabase";

// Уведомления на сайте (колокольчик в шапке, страница /notifications): ответы по заявкам на ивенты и т. п.
// Пишет только сервер; ученик читает и отмечает прочитанным свои.

export type NotificationRow = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export async function addNotification(userId: string, n: { kind: string; title: string; body?: string | null; link?: string | null }): Promise<void> {
  const db = supabaseAdmin();
  if (!db) return;
  const { error } = await db.from("notifications").insert({ user_id: userId, kind: n.kind, title: n.title.slice(0, 200), body: n.body?.slice(0, 2000) ?? null, link: n.link ?? null });
  if (error) console.error("[notifications] add", error.message);
}

export async function listNotifications(userId: string, limit = 50): Promise<{ items: NotificationRow[]; unread: number }> {
  const db = supabaseAdmin();
  if (!db) return { items: [], unread: 0 };
  const [list, unread] = await Promise.all([
    db.from("notifications").select("id,kind,title,body,link,read_at,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit),
    db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
  ]);
  return { items: (list.data ?? []) as NotificationRow[], unread: unread.count ?? 0 };
}

export async function markRead(userId: string, ids: string[] | "all"): Promise<void> {
  const db = supabaseAdmin();
  if (!db) return;
  let q = db.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
  if (ids !== "all") q = q.in("id", ids.slice(0, 100));
  await q;
}
