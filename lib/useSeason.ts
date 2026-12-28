"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { DEFAULT_SEASON, SEASON_LS, parseSeason, seasonParts, type Season } from "@/lib/season";

// Зимнее оформление на клиенте: сначала — из кеша браузера (сразу, без мигания на повторных визитах),
// затем один запрос /api/season за загрузку страницы (CDN кеширует его на минуту).

let current: Season | null = null;
let fetched = false;
const subs = new Set<() => void>();

function read(): Season {
  if (current) return current;
  try {
    current = parseSeason(JSON.parse(localStorage.getItem(SEASON_LS) || "null"));
  } catch {
    current = DEFAULT_SEASON;
  }
  return current;
}

function load() {
  if (fetched) return;
  fetched = true;
  fetch("/api/season")
    .then((r) => (r.ok ? r.json() : null))
    .then((v) => {
      if (!v) return;
      const next = parseSeason(v);
      try {
        localStorage.setItem(SEASON_LS, JSON.stringify(next));
      } catch {}
      if (JSON.stringify(next) !== JSON.stringify(read())) {
        current = next;
        subs.forEach((f) => f());
      }
    })
    .catch(() => {});
}

function subscribe(f: () => void) {
  subs.add(f);
  load();
  return () => subs.delete(f);
}

const OFF: Season = { ...DEFAULT_SEASON, winter: false };

export function useSeason(): Season {
  return useSyncExternalStore(subscribe, read, () => OFF);
}

/** Что из зимнего показывать на текущей странице. */
export function useWinter() {
  const s = useSeason();
  return seasonParts(s, usePathname() || "/");
}
