import { useMemo, useSyncExternalStore } from "react";
import { TRACKS, buildRoadmap, effectiveStatus, type RoadmapItem, type StepStatus, type Track } from "@/lib/roadmap";
import type { Program } from "@/lib/types";
import { saveData, useData } from "~/lib/data";

// Дорожная карта приложения: та же, что на сайте (app/(app)/roadmap) — шаблоны lib/roadmap.ts + свои шаги ученика.
// Статус шага меняется сразу на экране, а в аккаунт уходит по очереди: сохранения не перетирают друг друга.

export type Stored = "todo" | "doing" | "done";
export type Step = RoadmapItem & { status: StepStatus };
type CustomStep = { id: string; title: string; month: string; track: string };

let pending: Record<string, Stored> = {};
let unsent: Record<string, Stored> = {};
let chain: Promise<boolean> = Promise.resolve(true);
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** Поставить статус шагу: на экране — сразу, в аккаунт — следом за прошлыми сохранениями. false — не сохранилось (статус вернётся). */
export function setStepStatus(id: string, status: Stored): Promise<boolean> {
  pending = { ...pending, [id]: status };
  unsent = { ...unsent, [id]: status };
  emit();
  chain = chain.then(async () => {
    if (!Object.keys(unsent).length) return true; // уже ушло вместе с прошлым сохранением
    const batch = unsent;
    unsent = {};
    const ok = await saveData((d) => ({ ...d, roadmap: { ...((d.roadmap as Record<string, Stored> | undefined) ?? {}), ...batch } }));
    // Сохранилось — данные аккаунта уже свежие, своя пометка не нужна; не сохранилось — показываем, что было.
    const next = { ...pending };
    for (const [k, v] of Object.entries(batch)) if (next[k] === v && !unsent[k]) delete next[k];
    pending = next;
    emit();
    return ok;
  });
  return chain;
}

/** Свой шаг (как «Добавить свой шаг» на сайте): id c-…, месяц — первое число. */
export async function addCustomStep(title: string, month: string, track: Track): Promise<boolean> {
  const step: CustomStep = { id: `c-${Date.now()}`, title: title.trim().slice(0, 120), month: `${month}-01`, track };
  return saveData((d) => ({ ...d, customSteps: [...((d.customSteps as CustomStep[] | undefined) ?? []), step] }));
}

const normMonth = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? `${m}-01` : m.slice(0, 10));
export const trackLabel = (track: string) => TRACKS.find((x) => x.id === track)?.label ?? "Другое";

/** Шаги плана со статусами (свои пометки важнее данных аккаунта, пока не сохранились). */
export function useRoadmap(): { steps: Step[] | null; hasProfile: boolean | null } {
  const { me, content } = useData();
  const p = useSyncExternalStore(subscribe, () => pending, () => pending);
  const data = me?.data as (Record<string, unknown> & { roadmap?: Record<string, Stored>; customSteps?: CustomStep[]; customUnis?: Program[]; myPrograms?: string[] }) | undefined;
  const profile = me?.data.profile;
  return useMemo(() => {
    if (!me) return { steps: null, hasProfile: null };
    if (!profile) return { steps: [], hasProfile: false };
    if (!content) return { steps: null, hasProfile: true };
    const auto = buildRoadmap(profile, data?.myPrograms ?? [], new Date(), [...content.programs, ...(data?.customUnis ?? [])]);
    const manual: RoadmapItem[] = (data?.customSteps ?? []).map((c) => ({ id: c.id, title: c.title, track: c.track as Track, due: normMonth(c.month), estimated: false, source: "manual" }));
    const stored = { ...(data?.roadmap ?? {}), ...p };
    const steps = [...auto, ...manual]
      .sort((a, b) => a.due.localeCompare(b.due))
      .map((it) => ({ ...it, status: effectiveStatus(it, stored[it.id]) }));
    return { steps, hasProfile: true };
  }, [me, profile, content, data, p]);
}
