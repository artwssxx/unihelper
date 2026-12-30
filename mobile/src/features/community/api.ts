import type { ChatSummary, Message, Org, OrgKind, Post, PostKind, PublicProfile } from "@/lib/community";
import { api } from "~/lib/data";

// Запросы комьюнити — те же API сайта (app/api/community/*) с токеном приложения. Ответ: данные или код и текст ошибки сервера.

export type Res<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error?: string; message?: string };

export async function call<T>(path: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET", json?: unknown): Promise<Res<T>> {
  try {
    const res = await api(path, {
      method,
      headers: json !== undefined ? { "content-type": "application/json" } : undefined,
      body: json !== undefined ? JSON.stringify(json) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, status: res.status, data: data as T };
    return { ok: false, status: res.status, error: typeof data.error === "string" ? data.error : undefined, message: typeof data.message === "string" ? data.message : undefined };
  } catch {
    return { ok: false, status: 0, error: "network", message: "Нет связи с сервером. Проверь интернет." };
  }
}

export type MyCard = PublicProfile & { visible: boolean; hiddenByAdmin: boolean };
export type MeRes = { profile: MyCard | null; blocked: string[] };
export type Person = PublicProfile & { me: boolean };
export type OrgMember = { role: "owner" | "member"; profile: PublicProfile };
export type OrgRes = { org: Org; chatId: string | null; members: OrgMember[] };
export type CardBody = { name: string; grade: number | null; city: string | null; major: string | null; bio: string; skills: string[]; lookingFor: string; visible: boolean };
export type ReportTarget = "post" | "message" | "profile" | "org";
export type DirPerson = { userId: string; name: string; grade: number | null; city: string | null; major: string | null; avatar: string | null; hasCard: boolean };
export type DirPage = { items: DirPerson[]; total: number; page: number; pages: number; hidden: boolean };

const enc = encodeURIComponent;

export const C = {
  me: () => call<MeRes>("/api/community/me"),
  saveCard: (body: CardBody) => call<{ ok: true }>("/api/community/me", "PUT", body),
  people: (q: string, major: string) => call<{ items: Person[] }>(`/api/community/people?q=${enc(q)}&major=${enc(major)}`),
  person: (id: string) => call<{ item: Person }>(`/api/community/people?id=${enc(id)}`),
  // Все участники (по умолчанию в списке каждый ученик с анкетой; можно скрыться) — /api/community/directory.
  directory: (q: string, grade: number | null, page: number) => call<DirPage>(`/api/community/directory?q=${enc(q)}&grade=${grade ?? ""}&page=${page}`),
  setDirectoryHidden: (hidden: boolean) => call<{ ok: true; hidden: boolean }>("/api/community/directory", "PUT", { hidden }),
  posts: (kind?: PostKind) => call<{ items: Post[] }>(`/api/community/posts${kind ? `?kind=${kind}` : ""}`),
  createPost: (body: { kind: PostKind; title: string; body: string; roles: string[] }) => call<{ ok: true; id: string }>("/api/community/posts", "POST", body),
  setPostStatus: (id: string, status: "open" | "closed") => call<{ ok: true }>(`/api/community/posts/${enc(id)}`, "PATCH", { status }),
  deletePost: (id: string) => call<{ ok: true }>(`/api/community/posts/${enc(id)}`, "DELETE"),
  orgs: () => call<{ items: Org[] }>("/api/community/orgs"),
  createOrg: (body: { name: string; kind: OrgKind; city: string | null; description: string }) => call<{ ok: true; id: string; slug: string }>("/api/community/orgs", "POST", body),
  org: (id: string) => call<OrgRes>(`/api/community/orgs/${enc(id)}`),
  orgAction: (id: string, action: "join" | "leave") => call<{ ok: true; chatId?: string | null }>(`/api/community/orgs/${enc(id)}`, "POST", { action }),
  chats: () => call<{ items: ChatSummary[] }>("/api/community/chats"),
  startChat: (userId: string) => call<{ ok: true; id: string }>("/api/community/chats", "POST", { userId }),
  messages: (chatId: string, after: number) => call<{ items: Message[] }>(`/api/community/chats/${enc(chatId)}/messages${after ? `?after=${after}` : ""}`),
  send: (chatId: string, body: string) => call<{ ok: true; id: number }>(`/api/community/chats/${enc(chatId)}/messages`, "POST", { body }),
  block: (userId: string, block: boolean) => call<{ ok: true }>("/api/community/block", "POST", { userId, block }),
  report: (targetType: ReportTarget, targetId: string | number, reason: string) => call<{ ok: true }>("/api/community/report", "POST", { targetType, targetId: String(targetId), reason }),
};

/** Понятный текст ошибки: сообщение сервера или общее. */
export const errText = (r: { message?: string; status: number }, fallback = "Не получилось. Попробуй ещё раз.") =>
  r.message ?? (r.status === 0 ? "Нет связи с сервером. Проверь интернет." : fallback);
