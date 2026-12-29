import type { PortfolioSnapshot } from "@/lib/portfolio";
import type { Profile } from "@/lib/types";
import { api } from "~/lib/data";

// Запросы раздела «Портфолио» — те же, что у страницы /portfolio сайта. Сервер хранит только публичный снимок.

/** Опубликованная страница (GET /api/portfolio → { site }). */
export type SiteRow = { slug: string; visibility: "link" | "public"; link_token: string | null; published_at: string | null };

const json = async (r: Response | null): Promise<Record<string, unknown>> => (r ? ((await r.json().catch(() => ({}))) as Record<string, unknown>) : {});

/** undefined — не удалось узнать (нет сети), null — страница не опубликована. */
export async function fetchSite(): Promise<SiteRow | null | undefined> {
  const r = await api("/api/portfolio").catch(() => null);
  if (!r?.ok) return undefined;
  const j = await json(r);
  return (j.site as SiteRow | null) ?? null;
}

/** id ивентов с подтверждённым участием (билет со статусом attended); null — не удалось загрузить. */
export async function fetchAttended(): Promise<string[] | null> {
  const r = await api("/api/events/ticket").catch(() => null);
  if (!r?.ok) return null;
  const j = await json(r);
  const tickets = Array.isArray(j.tickets) ? (j.tickets as { event_id: string; status: string }[]) : [];
  return tickets.filter((t) => t.status === "attended").map((t) => t.event_id);
}

/** PUT /api/portfolio { slug, visibility, parentConsent, minor, snapshot } → { ok, path } или { error, message }. */
export async function putSite(body: { slug: string; visibility: "link" | "public"; parentConsent: boolean; minor: boolean; snapshot: PortfolioSnapshot }) {
  const r = await api("/api/portfolio", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const j = await json(r);
  return { status: r?.status ?? 0, ok: Boolean(r?.ok), path: typeof j.path === "string" ? j.path : null, message: typeof j.message === "string" ? j.message : null };
}

/** DELETE /api/portfolio — снять страницу с публикации. */
export async function deleteSite(): Promise<boolean> {
  const r = await api("/api/portfolio", { method: "DELETE" }).catch(() => null);
  return Boolean(r?.ok);
}

/** POST /api/ai/portfolio { profile } → { about, projects, source: "ai" | "rules" } (без ИИ сервер отдаёт шаблон по анкете). */
export async function draftTexts(profile: Profile): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const r = await api("/api/ai/portfolio", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile }) }).catch(() => null);
  return { ok: Boolean(r?.ok), data: await json(r) };
}

/** Pro-шаблоны навсегда за UniCoins: POST /api/coins/buy { item: "portfolio_pro" }. */
export async function buyTemplates(): Promise<{ ok: boolean; message?: string }> {
  const r = await api("/api/coins/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ item: "portfolio_pro" }) }).catch(() => null);
  const j = await json(r);
  return r?.ok ? { ok: true } : { ok: false, message: typeof j.message === "string" && j.message ? j.message : r ? "Не получилось." : "Нет связи. Проверь интернет." };
}

/** Награда за публичную страницу: POST /api/coins/claim { task: "portfolio_public" }. */
export async function claimPublic(): Promise<{ ok: boolean; awarded?: number; message?: string }> {
  const r = await api("/api/coins/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task: "portfolio_public" }) }).catch(() => null);
  const j = await json(r);
  return r?.ok ? { ok: true, awarded: Number(j.awarded) || 0 } : { ok: false, message: typeof j.message === "string" && j.message ? j.message : r ? "Не получилось." : "Нет связи. Проверь интернет." };
}
