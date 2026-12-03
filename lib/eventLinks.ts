// Ссылки на запись на ивент: короткая для сайта (/e/<id>), для бота (t.me/<бот>?start=ev_<id>) и путь,
// который открывает запись сразу после входа и анкеты (/events?ev=<id>&join=1). Чистые функции, без DOM.

const ID = /^[a-z0-9-]{2,40}$/;
export const isEventId = (id: string | null | undefined): id is string => Boolean(id && ID.test(id));

/** Куда вести после входа и анкеты: лента ивентов с открытой записью на этот ивент. */
export const eventJoinPath = (id: string) => `/events?ev=${encodeURIComponent(id)}&join=1`;
/** Короткая ссылка для соцсетей и чатов. */
export const eventShareUrl = (site: string, id: string) => `${site.replace(/\/$/, "")}/e/${id}`;
/** Ссылка на ивент в боте: /start ev_<id> открывает карточку с записью. */
export const eventBotLink = (bot: string, id: string) => `https://t.me/${bot.replace(/^@/, "")}?start=ev_${id}`;

/** ID ивента из параметра /start бота (или startapp мини-приложения): «ev_<id>». */
export function eventIdFromStart(arg: string | null | undefined): string | null {
  const m = arg?.trim().match(/^ev_([a-z0-9-]{2,40})$/);
  return m ? m[1] : null;
}

/** ID ивента из адреса «куда вернуться» (/events?ev=…), чтобы показать ивент на экране входа и в анкете. */
export function eventIdFromPath(path: string | null | undefined): string | null {
  if (!path?.startsWith("/events")) return null;
  const q = path.indexOf("?");
  if (q < 0) return null;
  const id = new URLSearchParams(path.slice(q + 1).split("#")[0]).get("ev");
  return isEventId(id) ? id : null;
}
