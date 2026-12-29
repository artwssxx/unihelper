import { useSyncExternalStore } from "react";
import type { CoinState } from "@/lib/coins";
import { api } from "./data";

// UniCoins: баланс, серия, задания, уровень — с сервера (/api/coins). Начисления и списания — только на сервере.
let coins: CoinState | null = null;
const subs = new Set<() => void>();
let inflight: Promise<void> | null = null;

export function refreshCoins(): Promise<void> {
  if (inflight) return inflight;
  inflight = api("/api/coins")
    .then((r) => (r.ok ? r.json() : null))
    .then((c: CoinState | null) => { if (c) { coins = c; subs.forEach((f) => f()); } })
    .catch(() => {})
    .finally(() => { inflight = null; });
  return inflight;
}

export function useCoins(): CoinState | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => coins, () => coins);
}

export const getCoins = () => coins;
