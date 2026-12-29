import AsyncStorage from "@react-native-async-storage/async-storage";
import { Children, useSyncExternalStore, type ReactNode } from "react";
import { I18nManager } from "react-native";
import { LANGS, isLang, translateText, type Dict, type Lang } from "@/lib/i18n/translate";

// Язык приложения: ru (основной) / uz / en. Перевод — те же словари и та же логика, что у сайта
// (lib/i18n/translate.ts: ключ — русская строка, числа → «#», составные строки по частям), но в приложение
// попадают только его строки (mobile/src/i18n/{uz,en}.json собирает mobile/scripts/i18n-app.mjs).
// Экраны пишут по-русски как раньше: Txt переводит свой текст сам, tr() — для текста вне Txt
// (подсказки в полях, Alert, подписи для озвучки, тексты «Поделиться»).

export type { Lang };
export const LANG_OPTIONS = LANGS.map((l) => ({ key: l.id, label: l.name }));

// Словарь грузится при первом обращении (Metro выполняет модуль по первому require): на русском он не нужен вовсе.
const dicts: Partial<Record<Exclude<Lang, "ru">, Dict>> = {};
const dictOf = (l: Exclude<Lang, "ru">): Dict => (dicts[l] ??= (l === "uz" ? require("./uz.json") : require("./en.json")) as Dict);
const KEY = "uh-lang";

/** Язык телефона, если это узбекский или английский; иначе русский. Без отдельного пакета: локаль отдаёт React Native. */
function deviceLang(): Lang {
  let id = "";
  try { id = (I18nManager.getConstants() as { localeIdentifier?: string | null }).localeIdentifier ?? ""; } catch {}
  if (!id) try { id = Intl.DateTimeFormat().resolvedOptions().locale ?? ""; } catch {}
  const code = id.slice(0, 2).toLowerCase();
  return code === "uz" || code === "en" ? code : "ru";
}

let lang: Lang = deviceLang();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

// Выбор ученика хранится на телефоне (переживает выход из аккаунта); пока не выбирал — язык телефона.
/** Выбор ученика прочитан с телефона — фоновые задачи (уведомления в шторке) ждут его перед переводом. */
export const langReady: Promise<void> = AsyncStorage.getItem(KEY)
  .then((v) => { if (isLang(v) && v !== lang) { lang = v; emit(); } })
  .catch(() => {});

export const getLang = (): Lang => lang;

export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  emit();
  AsyncStorage.setItem(KEY, l).catch(() => {});
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Текущий язык; компонент перерисуется при смене. */
export const useLang = (): Lang => useSyncExternalStore(subscribe, getLang, getLang);

const cache: Record<Exclude<Lang, "ru">, Map<string, string>> = { uz: new Map(), en: new Map() };

/** Перевод русской строки на текущий язык; нет в словаре — строка как есть.
 *  В компонентах передавай язык из useLang() вторым аргументом: React Compiler кеширует вызов по аргументам,
 *  и без языка среди них перевод не обновится при смене uz ↔ en (ru ↔ * — обновится, но полагаться не стоит). */
export function tr(text: string, l: Lang = lang): string {
  if (l === "ru" || !text) return text;
  const c = cache[l];
  const hit = c.get(text);
  if (hit != null) return hit;
  const out = translateText(dictOf(l), text) ?? text;
  if (c.size > 4000) c.clear();
  c.set(text, out);
  return out;
}

/** Перевод шаблона с «#» и подстановка значений по порядку — для строк с датой, именем или названием внутри:
 *  trf("Pro оплачен до #.", date). Ключ тот же, что сборщик словаря берёт из шаблона `Pro оплачен до ${date}.`. */
export function trf(template: string, ...args: (string | number)[]): string {
  let i = 0;
  return tr(template).replace(/#/g, () => String(args[i++] ?? "#"));
}

const isText = (x: unknown): x is string | number => typeof x === "string" || typeof x === "number";
const cyr = (s: string) => s.match(/[А-Яа-яЁё]/g)?.length ?? 0;

/** Подряд идущие строки и числа: сначала целиком («{n} из {m}» → «# из #»); не вышло — по частям,
 *  как их видит сборщик словаря (каждый кусок JSX-текста — свой ключ), берём вариант, где меньше русского. */
function trRun(run: (string | number)[], l: Lang): string {
  const whole = tr(run.join(""), l);
  if (run.length < 2 || !cyr(whole)) return whole;
  const parts = run.map((p) => (typeof p === "string" ? tr(p, l) : String(p))).join("");
  return cyr(parts) < cyr(whole) ? parts : whole;
}

/** Перевод детей Txt: строки и числа подряд склеиваются и переводятся целиком («{n} из {m}» → ключ «# из #»),
 *  вложенные элементы (другой Txt, иконка) остаются как есть — они переводят себя сами. */
export function trNode(node: ReactNode, l: Lang = lang): ReactNode {
  if (l === "ru") return node;
  if (typeof node === "string") return tr(node, l);
  if (!Array.isArray(node)) return node;
  const flat = Children.toArray(node);
  if (flat.every(isText)) return trRun(flat, l);
  const out: ReactNode[] = [];
  let run: (string | number)[] = [];
  const flush = () => { if (run.length) { out.push(trRun(run, l)); run = []; } };
  for (const p of flat) {
    if (isText(p)) run.push(p);
    else { flush(); out.push(p); }
  }
  flush();
  return out;
}
