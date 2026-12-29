// Отчёты об ошибках приложения для телефона (POST /api/app/report). Правило проекта: без имён, контактов, текстов и ID людей —
// поэтому перед отправкой и на сервере из текста вырезаются почты, телефоны, длинные токены, UUID и параметры ссылок.

export const REPORT_LIMITS = { message: 500, stack: 4000, screen: 120, version: 20 } as const;

export function scrubReport(s: string, max: number): string {
  return s
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "<jwt>")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "<token>")
    .replace(/\+?\d[\d\s()-]{8,}\d/g, "<phone>")
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s)]*/g, "$1")
    .slice(0, max);
}

/** Экран — только путь маршрута без параметров (id ивентов и программ не нужны для отладки). */
export function scrubScreen(path: string): string {
  return path.split(/[?#]/)[0].replace(/\/[^/]*\d[^/]*/g, "/:id").slice(0, REPORT_LIMITS.screen) || "/";
}
