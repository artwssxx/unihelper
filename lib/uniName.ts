// Ключ названия вуза для поиска дублей: «Akfa» и «Akfa University», «Inha University in Tashkent» и «Inha» —
// один вуз. Убираем регистр, диакритику, пунктуацию и общие слова (университет, институт, Ташкент, of/the/in…).

const GENERIC = new Set([
  "university", "universiteti", "universitet", "университет", "университета", "institute", "instituti", "институт", "of", "the", "in", "and",
  "tashkent", "toshkent", "ташкент", "ташкентский", "ташкенте", "international", "xalqaro", "международный", "branch", "filiali", "филиал",
]);

const base = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9а-яё ]/gi, " ").replace(/\s+/g, " ").trim();

export function uniKey(name: string): string {
  const words = base(name).split(" ").filter(Boolean);
  const core = words.filter((w) => !GENERIC.has(w));
  return (core.length ? core : words).join(" ");
}
