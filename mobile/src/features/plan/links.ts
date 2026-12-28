import { router, type Href } from "expo-router";
import { openSite } from "~/lib/nav";

// Ссылки шагов плана (`RoadmapItem.link` — пути сайта): нативные экраны приложения или раздел сайта внутри приложения.
const NATIVE: Record<string, string> = { "/programs": "/programs", "/events": "/events", "/mocks": "/mocks" };
const TITLE: Record<string, string> = { "/essays": "Эссе", "/portfolio": "Портфолио", "/profile": "Профиль" };

export function openStepLink(link: string) {
  const native = NATIVE[link];
  if (native) return router.push(native as Href);
  openSite(link, TITLE[link] ?? (link.startsWith("/lessons") ? "Урок" : "UniHelper"));
}
