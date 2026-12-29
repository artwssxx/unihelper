import { openPath } from "~/lib/nav";

// Ссылки шагов плана (`RoadmapItem.link` — пути сайта): нативные экраны приложения или раздел сайта внутри приложения.
const TITLE: Record<string, string> = { "/essays": "Эссе", "/portfolio": "Портфолио", "/profile": "Профиль" };

export function openStepLink(link: string) {
  openPath(link, TITLE[link] ?? (link.startsWith("/lessons") ? "Урок" : "UniHelper"));
}
