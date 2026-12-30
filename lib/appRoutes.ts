// Ссылки сайта (из уведомлений, плана и т. п.) → экраны приложения (пути expo-router в mobile/src/app).
// Неизвестный путь — null: приложение остаётся на месте, а не открывает сайт. Чистые функции, с тестами.

import { parseFriendCode } from "./friends";

const HOSTS = new Set(["unihelper.net", "www.unihelper.net", "unihelper-eight.vercel.app"]);

/** Путь сайта без адреса: «https://unihelper.net/events#x» → «/events#x»; чужой сайт — null. */
export function sitePath(link: string | null | undefined): string | null {
  const s = (link ?? "").trim();
  if (!s) return null;
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  const m = /^https?:\/\/([^/?#]+)(.*)$/i.exec(s);
  if (!m || !HOSTS.has(m[1].toLowerCase())) return null;
  return m[2] && /^[/?#]/.test(m[2]) ? (m[2].startsWith("/") ? m[2] : `/${m[2]}`) : "/";
}

const enc = (id: string) => {
  try {
    return encodeURIComponent(decodeURIComponent(id));
  } catch {
    return encodeURIComponent(id);
  }
};
const ID = /^[\w%.~-]{1,80}$/;

/** Экран приложения для ссылки сайта; null — такого экрана нет (остаёмся в списке). */
export function appRouteFor(link: string | null | undefined): string | null {
  const p = sitePath(link);
  if (!p) return null;
  const [beforeHash, hash = ""] = p.split("#", 2);
  const [path, query = ""] = beforeHash.split("?", 2);
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(query);
  const head = parts[0] ?? "";

  // Ивент: /events#<id>, /events?ev=<id>, /e/<id> — экран ивента (там же заявка и билет).
  if (head === "events" || head === "e") {
    const id = head === "e" ? parts[1] ?? "" : params.get("ev") || hash;
    if (id && ID.test(id)) return `/event/${enc(id)}`;
    return head === "events" ? "/events" : null;
  }
  if (head === "") return "/";
  if (head === "dashboard") return "/";
  if (head === "coins") return "/coins";
  if (head === "pricing" || head === "pro") return "/pro";
  if (head === "mocks") {
    if (parts[1] === "history") return "/mocks/history";
    // Результат мока (в том числе Listening с текстом записи) и полный мок — нативные экраны.
    if (parts[1] === "result" && parts[2] && ID.test(parts[2])) return `/mocks/result?id=${enc(parts[2])}`;
    if (parts[1] === "full") {
      const id = params.get("id");
      const kind = params.get("new");
      if (id && ID.test(id)) return `/mocks/full?id=${enc(id)}`;
      if (kind === "sat" || kind === "ielts") return `/mocks/full?new=${kind}`;
    }
    return "/mocks";
  }
  if (head === "interview") return "/interview";
  if (head === "plan" || head === "roadmap") return "/plan";
  if (head === "assistant") return "/yuni";
  if (head === "programs") {
    const open = params.get("open");
    return open && ID.test(open) ? `/program/${enc(open)}` : "/programs";
  }
  if (head === "quiz") return "/quiz";
  if (head === "notifications") return "/notifications";
  if (head === "support") return "/support";
  if (head === "diary") return "/diary";
  if (head === "flashcards") return "/flashcards";
  if (head === "essays") return parts[1] && ID.test(parts[1]) ? `/essays/${enc(parts[1])}` : "/essays";
  if (head === "lessons") {
    if (parts[1] === "review") return "/review";
    if (parts[1] === "notes") return "/lessons/notes";
    return parts[1] && ID.test(parts[1]) ? `/lessons/${enc(parts[1])}` : "/lessons";
  }
  if (head === "activities") return "/activities";
  if (head === "portfolio") return "/portfolio";
  if (head === "profile") return "/profile";
  if (head === "parent") return "/parent";
  if (head === "join" && parts[1] && ID.test(parts[1])) return `/profile/join?code=${enc(parts[1])}`;
  if (head === "review") return "/app-review";
  if (head === "timer") return "/timer";
  if (head === "career") return "/career";
  // Ссылка друга /f/<код> и страница друзей (уведомления о заявках, ?add=<код> — карточка «добавить в друзья»).
  if (head === "f") {
    const code = parseFriendCode(parts[1] ?? "");
    return code ? `/community/friends?add=${code}` : null;
  }
  if (head === "community" && parts[1] === "friends") {
    const code = parseFriendCode(params.get("add") ?? "");
    return code ? `/community/friends?add=${code}` : "/community/friends";
  }
  if (head === "community") {
    const chat = parts[1] === "chats" ? params.get("c") : parts[1] === "chat" ? parts[2] : null;
    if (chat && ID.test(chat)) return `/community/chat/${enc(chat)}`;
    if (parts[1] === "org" && parts[2] && ID.test(parts[2])) return `/community/org/${enc(parts[2])}`;
    return "/community";
  }
  return null;
}

/**
 * Обратно: экран приложения → адрес сайта для Метрики (одна функция — один адрес и на сайте, и в приложении).
 * ID в пути не передаём: ивент, программа, колода и т. п. сводятся к разделу.
 */
export function siteEquivalent(appPath: string): string {
  const p = (appPath || "/").split(/[?#]/)[0];
  const parts = p.split("/").filter(Boolean);
  const head = parts[0] ?? "";
  const MAP: Record<string, string> = {
    "": "/dashboard", yuni: "/assistant", plan: "/roadmap", pro: "/pricing", "app-review": "/review", more: "/app/more",
    event: "/events", e: "/events", apply: "/events", program: "/programs", unis: "/programs", compare: "/programs",
    login: "/app/login", auth: "/app/login", quiz: "/quiz", web: "/app/web", f: "/community/friends",
  };
  if (head in MAP) return MAP[head];
  if (head === "review") return "/lessons/review";
  if (head === "lessons") return parts[1] === "notes" ? "/lessons/notes" : "/lessons";
  if (head === "mocks") return parts[1] ? `/mocks/${parts[1] === "run" ? "run" : parts[1]}` : "/mocks";
  if (head === "flashcards") return "/flashcards";
  if (head === "essays") return "/essays";
  if (head === "community") return parts[1] === "friends" ? "/community/friends" : "/community";
  if (head === "activities") return "/activities";
  if (head === "profile") return "/profile";
  return `/${head}`;
}
