import "server-only";
import type { EventItem } from "@/lib/content/events";
import { getContent } from "./contentStore";
import { supabaseAdmin } from "./supabase";

// Билеты на ивенты: ученик записывается (билет приходит из его браузера), организатор отмечает присутствие по QR в боте.
// В портфолио идут только отметки attended — «участие подтверждено организатором».

export type TicketStatus = "registered" | "waitlist" | "cancelled" | "attended";
export type TicketRow = { ticket: string; event_id: string; status: TicketStatus; attended_at: string | null };

export async function saveTicket(userId: string, eventId: string, ticket: string, status: Exclude<TicketStatus, "attended">): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  // Повторная запись на тот же ивент: новый билет заменяет старый, отметку присутствия не трогаем.
  const { data: cur } = await db.from("event_tickets").select("ticket,status").eq("event_id", eventId).eq("user_id", userId).maybeSingle();
  if (cur?.status === "attended") return true;
  if (cur) {
    const { error } = await db.from("event_tickets").update({ ticket, status }).eq("event_id", eventId).eq("user_id", userId);
    return !error;
  }
  const { error } = await db.from("event_tickets").insert({ ticket, event_id: eventId, user_id: userId, status });
  return !error;
}

export async function userTickets(userId: string): Promise<TicketRow[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  const { data } = await db.from("event_tickets").select("ticket,event_id,status,attended_at").eq("user_id", userId).limit(500);
  return (data ?? []) as TicketRow[];
}

export type CheckinResult =
  | { ok: true; event: string; already: boolean }
  | { ok: false; reason: "not_found" | "cancelled" | "not_yours" | "db" };

/** Отметить присутствие. ownEvents — ивенты модератора (админ — null: может любые). */
export async function checkIn(ticket: string, by: string, ownEvents: Set<string> | null): Promise<CheckinResult> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, reason: "db" };
  const { data: t } = await db.from("event_tickets").select("ticket,event_id,status").eq("ticket", ticket).maybeSingle();
  if (!t) return { ok: false, reason: "not_found" };
  if (ownEvents && !ownEvents.has(t.event_id)) return { ok: false, reason: "not_yours" };
  const ev = ((await getContent("events")) as EventItem[]).find((e) => e.id === t.event_id);
  const title = ev?.title ?? t.event_id;
  if (t.status === "attended") return { ok: true, event: title, already: true };
  if (t.status === "cancelled") return { ok: false, reason: "cancelled" };
  const { error } = await db.from("event_tickets").update({ status: "attended", attended_at: new Date().toISOString(), checked_by: by }).eq("ticket", ticket);
  return error ? { ok: false, reason: "db" } : { ok: true, event: title, already: false };
}
