import { C, errText } from "./api";
import { go } from "./format";
import { loadChats } from "./store";

// Адреса экранов комьюнити и переход в личный чат.

const q = (params: Record<string, string | undefined>) => {
  const s = Object.entries(params).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
  return s ? `?${s}` : "";
};

export const paths = {
  hub: (tab?: string) => `/community${q({ tab })}`,
  member: (id: string) => `/community/member/${encodeURIComponent(id)}`,
  project: (id: string) => `/community/project/${encodeURIComponent(id)}`,
  org: (id: string) => `/community/org/${encodeURIComponent(id)}`,
  chat: (id: string, p: { title?: string; kind?: "direct" | "org"; peer?: string; draft?: string; org?: string } = {}) => `/community/chat/${encodeURIComponent(id)}${q(p)}`,
  card: () => "/community/card",
  newPost: (kind?: string) => `/community/new-post${q({ kind })}`,
  newOrg: () => "/community/new-org",
};

/** Открыть (или создать) личный чат с участником. Ошибка — текстом (например, «Сначала заполни карточку»). */
export async function openDirect(userId: string, name: string, draft?: string): Promise<string | null> {
  const r = await C.startChat(userId);
  if (!r.ok) return errText(r, "Не удалось открыть чат.");
  void loadChats();
  go(paths.chat(r.data.id, { title: name, kind: "direct", peer: userId, draft }));
  return null;
}
