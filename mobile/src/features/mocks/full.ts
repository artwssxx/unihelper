import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { appHardAllowed } from "@/lib/mocks/hardApp";
import { completeStep, mergeFullMocks, newFullMock, sectionExam, type FullKind, type FullMock, type FullSection, type FullStep } from "@/lib/mocks/fullMock";
import { getDataState, saveData, useData } from "~/lib/data";
import { goSpeaking, goWriting } from "~/features/writing/nav";
import { runParams } from "./catalog";
import { nav } from "./nav";

// Полный мок в приложении — те же данные, что у сайта: store.fullMocks (lib/mocks/fullMock.ts), слияние двух копий —
// mergeFullMocks (как lib/stateMerge.ts). Каждая правка сразу ложится на телефон (переживает перезапуск и отсутствие
// сети), потом уходит в аккаунт. Ключ «uh-mock-…» стирается при выходе из аккаунта (clearData в ~/lib/data).

const LOCAL = "uh-mock-full";

let local: FullMock[] = [];
let loaded: Promise<void> | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

function loadLocal(): Promise<void> {
  loaded ??= AsyncStorage.getItem(LOCAL)
    .then((raw) => { local = mergeFullMocks(JSON.parse(raw || "[]"), local); emit(); })
    .catch(() => {});
  return loaded;
}

const accountList = () => (getDataState().me?.data as { fullMocks?: unknown } | undefined)?.fullMocks;

/** Полные моки: аккаунт + копия с телефона (у каждого — более свежая запись). */
export function useFullMocks(): FullMock[] {
  const { me } = useData();
  const loc = useSyncExternalStore(subscribe, () => local, () => local);
  useEffect(() => { void loadLocal(); }, []);
  return useMemo(() => mergeFullMocks((me?.data as { fullMocks?: unknown } | undefined)?.fullMocks, loc), [me, loc]);
}

export async function getFull(id: string): Promise<FullMock | null> {
  await loadLocal();
  return mergeFullMocks(accountList(), local).find((f) => f.id === id) ?? null;
}

let flushing: Promise<boolean> | null = null;
let dirty = false;
/** Копия с телефона → аккаунт (свежее по updatedAt); правки во время отправки уйдут следующим заходом. */
export function flushFull(): Promise<boolean> {
  dirty = true;
  if (flushing) return flushing;
  flushing = (async () => {
    await loadLocal();
    let ok = true;
    while (dirty && local.length) {
      dirty = false;
      const snap = local;
      ok = await saveData((d) => ({ ...d, fullMocks: mergeFullMocks(d.fullMocks, snap) }));
      if (!ok) break;
    }
    return ok;
  })().finally(() => { flushing = null; });
  return flushing;
}

export async function saveFull(f: FullMock): Promise<void> {
  await loadLocal();
  local = mergeFullMocks(local.filter((x) => x.id !== f.id), [f]);
  emit();
  await AsyncStorage.setItem(LOCAL, JSON.stringify(local)).catch(() => {});
  void flushFull();
}

/** Секция полного мока закончена (или прервана в хард-режиме) — записать баллы, как recordFullStep у сайта. */
export async function recordFullStep(id: string, section: FullSection, rec: Omit<FullStep, "section" | "status"> & { status: "done" | "interrupted" }): Promise<void> {
  const f = await getFull(id);
  if (!f) return;
  const next = completeStep(f, section, rec);
  if (next !== f) await saveFull(next);
}

/** UUID v4: ID полного мока сервер проверяет как UUID (mock_attempts.parent_id). */
function uuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export async function startFull(kind: FullKind, mode: "light" | "hard", speaking: boolean): Promise<FullMock> {
  const f = newFullMock({ id: uuid(), kind, mode, speaking });
  await saveFull(f);
  return f;
}

/**
 * Режим секции в приложении: хард — только там, где приложение его умеет (lib/mocks/hardApp.ts: SAT, Reading,
 * Listening); Writing и Speaking полного мока в хард-режиме проходятся в лёгком.
 */
export const stepMode = (f: Pick<FullMock, "mode">, section: FullSection): "light" | "hard" => (f.mode === "hard" && appHardAllowed(section, { kind: "full" }) ? "hard" : "light");

/** Открыть секцию полного мока: экран мока, Writing или Speaking (как stepHref у сайта). */
export function goStep(f: FullMock, i: number) {
  const s = f.steps[i]?.section;
  if (!s) return;
  if (s === "speaking") return goSpeaking({ full: f.id });
  if (s === "writing") return goWriting({ full: f.id });
  nav.run(runParams(sectionExam(s), s, { kind: "full" }, { full: f.id, mode: stepMode(f, s) }));
}
