import { router, type Href } from "expo-router";

// Переходы между экранами моков в одном месте. Экраны «Результат» и «История» новые: пока типы маршрутов
// не пересобраны (expo start), адрес приводится к Href вручную — сам переход от этого не меняется.

const href = (pathname: string, params?: Record<string, string>) => ({ pathname, params }) as unknown as Href;

export const nav = {
  run: (params: Record<string, string>, replace = false) => (replace ? router.replace : router.push)(href("/mocks/run", params)),
  result: (id: string, opts: { replace?: boolean; fresh?: boolean } = {}) =>
    (opts.replace ? router.replace : router.push)(href("/mocks/result", opts.fresh ? { id, fresh: "1" } : { id })),
  history: (replace = false) => (replace ? router.replace : router.push)(href("/mocks/history")),
  web: (path: string, title: string) => router.push(href("/web", { path, title })),
  /** Полный мок: { new: "sat" | "ielts" } — подготовка, { id } — ход и итог. */
  full: (params: { id: string } | { new: "sat" | "ielts" }, replace = false) => (replace ? router.replace : router.push)(href("/mocks/full", params)),
  /** Секция полного мока сдана — назад к полному моку (экран уже в истории — к нему, иначе вместо текущего). */
  backToFull: (id: string) => router.dismissTo(href("/mocks/full", { id })),
  hub: () => (router.canGoBack() ? router.back() : router.replace(href("/mocks"))),
};
