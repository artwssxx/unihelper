"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { SchoolBrand as Brand } from "@/lib/schoolBrand";

// Режим школы: ученик пришёл из my.school (/s/<школа> или ?school=<школа>). Скрипт в <head>
// (app/layout.tsx) запоминает школу и сразу ставит сохранённый CSS; здесь бренд обновляется
// с сервера, а шапка и вход получают название и логотип школы через useSchoolBrand().
// Выйти из режима — ?school=none.

const KEY = "uh-school";
const BRAND_KEY = "uh-school-brand";
const EVENT = "uh-school-change";

function read(): Brand | null {
  try {
    const slug = localStorage.getItem(KEY);
    if (!slug) return null;
    const b = JSON.parse(localStorage.getItem(BRAND_KEY) || "null") as Brand | null;
    return b && b.slug === slug ? b : null;
  } catch {
    return null;
  }
}

let snapshot: Brand | null | undefined;
function getSnapshot(): Brand | null {
  if (snapshot === undefined) snapshot = read();
  return snapshot;
}
function subscribe(cb: () => void) {
  const on = () => {
    snapshot = read();
    cb();
  };
  window.addEventListener(EVENT, on);
  return () => window.removeEventListener(EVENT, on);
}

/** Школа, в оформлении которой открыт UniHelper; null — обычный режим. */
export function useSchoolBrand(): Brand | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

function apply(b: Brand | null) {
  const d = document.documentElement;
  let st = document.getElementById("uh-school-css");
  if (!b) {
    st?.remove();
    delete d.dataset.school;
    return;
  }
  if (!st) {
    st = document.createElement("style");
    st.id = "uh-school-css";
    document.head.appendChild(st);
  }
  if (st.textContent !== b.css) st.textContent = b.css;
  d.dataset.school = b.slug;
}

export default function SchoolBrand() {
  useEffect(() => {
    let slug: string | null = null;
    try {
      slug = localStorage.getItem(KEY);
    } catch {}
    if (!slug) return;
    const ctrl = new AbortController();
    fetch(`/api/school-brand?slug=${encodeURIComponent(slug)}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (r.status === 404) {
          // Школы нет или поступление у неё выключено — обычный UniHelper.
          localStorage.removeItem(KEY);
          localStorage.removeItem(BRAND_KEY);
          apply(null);
        } else if (r.ok) {
          const b = (await r.json()) as Brand;
          localStorage.setItem(BRAND_KEY, JSON.stringify(b));
          apply(b);
        }
        window.dispatchEvent(new Event(EVENT));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  return null;
}
