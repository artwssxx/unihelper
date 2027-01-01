"use client";

import { useEffect } from "react";
import { translateDom, type Translator } from "@/lib/i18n/dom";
import { useLang } from "@/lib/i18n/lang";
import { collectQueries } from "@/lib/i18n/quick";
import { translateText, type Dict, type Lang } from "@/lib/i18n/translate";

// Перевод всего сайта на узбекский/английский. Словарь грузится отдельным чанком только для uz/en.
// До первого прохода страница скрыта (html[data-lang] без data-tr, см. globals.css) — без вспышки русского.
// Чтобы смена языка не ждала весь словарь (≈ 380 КБ сжатого — на мобильном интернете это секунды), видимые
// строки сразу переводит сервер (/api/i18n, несколько КБ), а полный словарь заменяет этот перевод, когда придёт.

const load: Record<Exclude<Lang, "ru">, () => Promise<Dict>> = {
  uz: () => import("@/lib/i18n/dict/uz.json").then((m) => m.default as Dict),
  en: () => import("@/lib/i18n/dict/en.json").then((m) => m.default as Dict),
};
/** Загруженные словари — повторная смена языка в той же вкладке мгновенная. */
const loaded: Partial<Record<Lang, Dict>> = {};

type W = { __uhTr?: (s: string) => string; __i18nMissing?: Set<string> };

export default function I18n() {
  const lang = useLang();
  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    if (lang === "ru") {
      html.removeAttribute("data-lang");
      html.dataset.tr = "1";
      return;
    }
    html.dataset.lang = lang;
    const w = window as unknown as W;
    let current: Translator | null = null;
    let cancelled = false;
    let full = false;
    const reveal = () => {
      if (!cancelled) html.dataset.tr = "1";
    };
    const apply = (look: (s: string) => string | null, isFull: boolean) => {
      // stop() возвращает русский текст, новый проход сразу переводит — в одном такте, без мигания.
      current?.stop();
      current = translateDom(look);
      // Перевод строки для кода, который сам ставит текст (заголовок вкладки), — чтобы не спорить с переводом.
      w.__uhTr = (s) => look(s) ?? s;
      if (isFull) w.__i18nMissing = current.missing;
      reveal();
    };
    const applyFull = (dict: Dict) => {
      if (cancelled) return;
      full = true;
      apply((s) => translateText(dict, s), true);
    };

    const ready = loaded[lang];
    if (ready) applyFull(ready);
    else {
      const l = lang;
      load[l]()
        .then((dict) => {
          loaded[l] = dict;
          applyFull(dict);
        })
        .catch(() => {})
        .finally(reveal);
      // Пока словарь грузится — быстрый перевод того, что уже на странице.
      const q = collectQueries((look) => translateDom(look));
      if (q.length) {
        fetch("/api/i18n", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang: l, q }) })
          .then((r) => (r.ok ? (r.json() as Promise<{ t?: Record<string, string> }>) : null))
          .then((res) => {
            if (cancelled || full || !res?.t) return;
            const map = new Map(Object.entries(res.t));
            apply((s) => map.get(s) ?? null, false);
          })
          .catch(() => {});
      }
    }
    return () => {
      cancelled = true;
      delete w.__uhTr;
      current?.stop();
    };
  }, [lang]);
  return null;
}
