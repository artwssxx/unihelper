"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiFetch, useAuth } from "@/lib/auth";

// Уведомления на сайте: общий снимок для колокольчика, меню и страницы. Опрос раз в минуту, пока вкладка открыта.

export type Notice = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };
type Snap = { items: Notice[]; unread: number; loaded: boolean };

let snap: Snap = { items: [], unread: 0, loaded: false };
const subs = new Set<() => void>();
const emit = (next: Snap) => {
  snap = next;
  subs.forEach((f) => f());
};
let inflight: Promise<void> | null = null;

export function refreshNotifications(): Promise<void> {
  inflight ??= apiFetch("/api/notifications", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { items?: Notice[]; unread?: number } | null) => {
      if (j) emit({ items: j.items ?? [], unread: j.unread ?? 0, loaded: true });
    })
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export async function markAllRead() {
  if (!snap.unread) return;
  const now = new Date().toISOString();
  emit({ ...snap, unread: 0, items: snap.items.map((n) => ({ ...n, read_at: n.read_at ?? now })) });
  await apiFetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: "all" }) }).catch(() => undefined);
}

export function useNotifications(): Snap {
  const { user } = useAuth();
  const s = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => snap,
    () => snap,
  );
  useEffect(() => {
    if (!user) return;
    void refreshNotifications();
    const t = setInterval(() => document.visibilityState === "visible" && void refreshNotifications(), 60_000);
    return () => clearInterval(t);
  }, [user]);
  return s;
}
