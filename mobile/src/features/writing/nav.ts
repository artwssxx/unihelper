import { router, type Href } from "expo-router";

// Переходы на нативные экраны IELTS Writing, Speaking и «Разбор результата» (вместо сайта в веб-окне).
// Пока типы маршрутов не пересобраны (expo start), адрес приводится к Href вручную — сам переход от этого не меняется.

const href = (pathname: string, params?: Record<string, string>) => ({ pathname, params }) as unknown as Href;

/** Writing: params — часть мока (?part=task&n=1), как у сайта; без них — оба задания. */
export const goWriting = (params: Record<string, string> = {}, replace = false) => (replace ? router.replace : router.push)(href("/mocks/writing", params));
/** Результат Writing по id попытки (разбор — если писал на этом телефоне, иначе балл из истории). */
export const goWritingResult = (id: string) => router.push(href("/mocks/writing", { id }));
/** Speaking; full — ID полного IELTS, если Speaking — его последняя секция. */
export const goSpeaking = (params: { full?: string } = {}) => router.push(href("/mocks/speaking", params.full ? { full: params.full } : undefined));
export const goReport = () => router.push(href("/mocks/report"));
