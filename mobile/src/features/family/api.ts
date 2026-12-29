import type { ChildSummary } from "@/lib/family";
import type { Profile } from "@/lib/types";
import { api } from "~/lib/data";

// Родители и дети — те же запросы, что у сайта (app/api/family/*). Сводку прогресса ребёнка считает сервер
// (lib/family.ts: только итоги — без переписки, эссе и контактов); приложение её только показывает.

const json = async <T,>(r: Response | null): Promise<T | null> => (r ? ((await r.json().catch(() => null)) as T | null) : null);

// ── Ребёнок: код для родителя и подключённые родители ──

export async function childCode(): Promise<string | null> {
  const r = await api("/api/family/code").catch(() => null);
  return r?.ok ? (await json<{ code?: string }>(r))?.code ?? null : null;
}

export type ParentItem = { id: string; name: string; since: string | null };
export async function myParents(): Promise<ParentItem[] | null> {
  const r = await api("/api/family/parents").catch(() => null);
  if (!r?.ok) return null;
  return (await json<{ items?: ParentItem[] }>(r))?.items ?? [];
}

export async function revokeParent(id: string): Promise<boolean> {
  const r = await api(`/api/family/parents?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
  return Boolean(r?.ok && (await json<{ ok?: boolean }>(r))?.ok);
}

// ── Ребёнок принимает приглашение родителя (/join/<код>) ──

export async function inviteInfo(code: string): Promise<{ childName: string; parentName: string } | null> {
  const r = await api(`/api/family/claim?code=${encodeURIComponent(code)}`).catch(() => null);
  return r?.ok ? await json<{ childName: string; parentName: string }>(r) : null;
}

export async function claimInvite(code: string): Promise<{ ok: boolean; message?: string }> {
  const r = await api("/api/family/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
  if (!r) return { ok: false, message: "Нет связи. Проверь интернет и попробуй ещё раз." };
  const j = await json<{ ok?: boolean; message?: string }>(r);
  return { ok: Boolean(r.ok && j?.ok), message: j?.message };
}

// ── Родитель: дети ──

export async function myChildren(): Promise<ChildSummary[] | null> {
  const r = await api("/api/family/children").catch(() => null);
  if (!r?.ok) return null;
  return (await json<{ items?: ChildSummary[] }>(r))?.items ?? [];
}

export type AddChild = { mode: "code"; code: string } | { mode: "new"; name: string; profile: Profile };
export async function addChild(body: AddChild): Promise<{ ok: boolean; inviteUrl?: string; message?: string }> {
  const r = await api("/api/family/children", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { ok: false, message: "Нет связи. Проверьте интернет и попробуйте ещё раз." };
  const j = await json<{ ok?: boolean; inviteUrl?: string; message?: string }>(r);
  return { ok: Boolean(r.ok && j?.ok !== false), inviteUrl: j?.inviteUrl, message: j?.message ?? (r.ok ? undefined : "Не получилось. Попробуйте ещё раз.") };
}

export async function removeChild(linkId: string): Promise<boolean> {
  const r = await api(`/api/family/children?id=${encodeURIComponent(linkId)}`, { method: "DELETE" }).catch(() => null);
  return Boolean(r?.ok);
}
