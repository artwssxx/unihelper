import { appRouteFor } from "@/lib/appRoutes";
import { ACHIEVEMENTS, REASON_RU, SHOP, TASKS, type CoinState, type ShopItemId, type TaskId } from "@/lib/coins";
import { SOCIAL } from "~/lib/config";
import type { GlyphName } from "./glyphs";
import { fmtDate } from "~/i18n/dates";
import { tr, trf } from "~/i18n";

// Подписи и привязки для экрана UniCoins — те же правила, что у сайта (app/(app)/coins/page.tsx).

export type HistoryRow = CoinState["history"][number] & { count: number };

/** Подряд идущие одинаковые начисления за один день — одной строкой (как на сайте). */
export function groupHistory(rows: CoinState["history"]): HistoryRow[] {
  const out: HistoryRow[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.reason === r.reason && last.reason !== "spend" && !last.reason.startsWith("spend:") && last.at.slice(0, 10) === r.at.slice(0, 10) && Math.sign(last.delta) === Math.sign(r.delta)) {
      last.delta += r.delta;
      last.count += 1;
    } else out.push({ ...r, count: 1 });
  }
  return out;
}

export function historyLabel(reason: string, count = 1) {
  if (reason.startsWith("task:")) return `Задание: ${TASKS.find((t) => t.id === reason.slice(5))?.title ?? reason.slice(5)}`;
  if (reason.startsWith("spend:")) return `Покупка: ${SHOP.find((s) => s.id === reason.slice(6))?.title ?? reason.slice(6)}`;
  if (reason.startsWith("ach:")) {
    const a = ACHIEVEMENTS.find((x) => x.id === reason.slice(4));
    return a ? trf("Достижение «#»", tr(a.title)) : REASON_RU.ach;
  }
  if (reason === "ach" && count > 1) return `Достижения: ${count}`;
  const base = REASON_RU[reason] ?? reason;
  return count > 1 ? `${base} (${count})` : base;
}

export function historyGlyph(reason: string): GlyphName {
  if (reason.startsWith("spend")) return "bag";
  if (reason.startsWith("task")) return "checkCircle";
  if (reason.startsWith("ach")) return "trophy";
  return ({ checkin: "calendarCheck", streak: "flame", mock: "target", lesson: "book", invite: "users", invited: "users", level: "crown", strength: "trend", pb: "star", step: "flag", daily: "gift" } as Record<string, GlyphName>)[reason] ?? "plus";
}

/** «12 дек.» по Ташкенту. */
export const shortDate = (iso: string) => fmtDate(iso, { day: "numeric", month: "short", timeZone: "Asia/Tashkent" });

/** Куда ведёт задание в приложении: свой экран, раздел сайта внутри приложения или внешняя ссылка (подписка). */
export type TaskLink = { kind: "app"; path: string } | { kind: "web"; path: string; title: string } | { kind: "follow"; url: string };

const FOLLOW: Partial<Record<TaskId, string>> = { instagram: SOCIAL.instagram, telegram_channel: SOCIAL.telegram };

export function taskLink(id: TaskId, href?: string): TaskLink | null {
  const url = FOLLOW[id];
  if (url) return { kind: "follow", url };
  if (id === "tiktok" || id === "youtube") return { kind: "web", path: "/coins", title: "UniCoins" };
  if (!href) return null;
  const native = appRouteFor(href);
  if (native) return { kind: "app", path: native };
  const titles: Record<string, string> = { "/profile": "Профиль", "/community": "Комьюнити", "/portfolio": "Портфолио" };
  return { kind: "web", path: href, title: titles[href] ?? "UniHelper" };
}

export const TASK_GLYPH: Record<TaskId, GlyphName> = {
  profile: "user", telegram_bot: "send", telegram_channel: "send", instagram: "instagram", tiktok: "note", youtube: "play",
  community_card: "users", portfolio_public: "layout", first_mock: "target", feedback: "chat",
};

export const QUEST_GLYPH: Record<string, GlyphName> = { checkin: "calendarCheck", lesson: "book", mock: "target", step: "flag" };

export const SHOP_GLYPH: Record<ShopItemId, GlyphName> = {
  pro_day: "key", pro_week: "crown", hard_mock: "bolt", writing_ai: "pen", essay_check: "docCheck", chat_pack: "chat", fit_reasons: "reasons", portfolio_pro: "layout",
};

export const ACH_GLYPH = (metric: string): GlyphName =>
  (({ mocks: "target", strength: "trend", streakMax: "flame", stepsDone: "flag", lessons: "book", bestSat: "star", bestIelts: "star", invites: "users" }) as Record<string, GlyphName>)[metric] ?? "trophy";
