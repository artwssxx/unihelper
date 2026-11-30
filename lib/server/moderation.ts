import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Общая модерация для админки и Telegram-бота: жалобы комьюнити и оплаты Pro.

export type ReportTarget = { type: "post" | "message" | "profile" | "org"; id: string };
export type ReportAction = "hide" | "restore" | "dismiss";

export async function reportPreview(db: SupabaseClient, t: ReportTarget): Promise<{ text: string; hidden: boolean } | null> {
  if (t.type === "post") {
    const { data } = await db.from("community_posts").select("title,body,hidden").eq("id", t.id).maybeSingle();
    return data ? { text: `${data.title}\n${data.body}`, hidden: data.hidden } : null;
  }
  if (t.type === "message") {
    const { data } = await db.from("community_messages").select("body,hidden").eq("id", Number(t.id)).maybeSingle();
    return data ? { text: data.body, hidden: data.hidden } : null;
  }
  if (t.type === "profile") {
    const { data } = await db.from("community_profiles").select("display_name,bio,looking_for,hidden_by_admin").eq("user_id", t.id).maybeSingle();
    return data ? { text: `${data.display_name}\n${data.bio}\n${data.looking_for}`, hidden: data.hidden_by_admin } : null;
  }
  const { data } = await db.from("community_orgs").select("name,description,hidden").eq("id", t.id).maybeSingle();
  return data ? { text: `${data.name}\n${data.description}`, hidden: data.hidden } : null;
}

/** Скрыть / вернуть материал по жалобе или отклонить жалобу. false — жалобы нет. */
export async function applyReport(db: SupabaseClient, reportId: string, action: ReportAction): Promise<boolean> {
  const { data: r } = await db.from("community_reports").select("target_type,target_id").eq("id", reportId).maybeSingle();
  if (!r) return false;
  if (action !== "dismiss") {
    const hide = action === "hide";
    if (r.target_type === "post") await db.from("community_posts").update({ hidden: hide }).eq("id", r.target_id);
    if (r.target_type === "message") await db.from("community_messages").update({ hidden: hide }).eq("id", Number(r.target_id));
    if (r.target_type === "profile") await db.from("community_profiles").update({ hidden_by_admin: hide }).eq("user_id", r.target_id);
    if (r.target_type === "org") await db.from("community_orgs").update({ hidden: hide }).eq("id", r.target_id);
  }
  await db.from("community_reports").update({ status: action === "dismiss" ? "dismissed" : action === "hide" ? "resolved" : "open", reviewed_at: new Date().toISOString() }).eq("id", reportId);
  return true;
}

/** Подтвердить или отклонить оплату Pro. null — ошибка базы, false — оплата уже не на проверке. */
export async function reviewPayment(db: SupabaseClient, id: string, approve: boolean): Promise<boolean | null> {
  const { data, error } = await db.rpc("review_pro_launch_payment", { payment_id: id, approve });
  if (error) return null;
  return Boolean(data);
}
