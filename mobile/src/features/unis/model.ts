import { router, type Href } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { diffMatch, snapChanged, snapOf, type MatchChange, type MatchSnap } from "@/lib/matchDiff";
import { LIMITS, type PlanLimits } from "@/lib/plans";
import type { Major, Program } from "@/lib/types";
import {
  applyReconcile, applyRemoveCustom, applySaveCustom, applyToggle, buildLists, checkSaveCustom, checkToggle, customUnisOf, planAddFromWorld,
  type ListStore, type Lists,
} from "@/lib/uniList";
import { tr, trf } from "~/i18n";
import { getDataState, patchMe, refresh, saveData, useData, type UserData } from "~/lib/data";
import { useUniPool } from "./pool";

// Данные раздела «Вузы»: подбор, «Мой список», свои вузы и общая база — по тем же правилам, что страница программ сайта
// (lib/uniList.ts поверх lib/programMerge.ts и lib/scoring). Правки «Моего списка» и своих вузов — сразу на экране,
// затем в аккаунт поверх свежих данных с сервера (сайт мог что-то поменять).

type Store = UserData & ListStore & { matchSnap?: MatchSnap; profileId?: string | null; contact?: { fullName?: string; phone?: string; email?: string } | null };
const EMPTY: never[] = [];

export const storeOf = (d: UserData | undefined | null) => (d ?? {}) as Store;

/** Всё для экранов вузов. major — фильтр «одно направление» (null — все направления ученика). */
export function useUnis(major: Major | null = null) {
  const { me, content, loading } = useData();
  const store = storeOf(me?.data);
  const profile = store.profile ?? null;
  const catalog: Program[] = content?.programs ?? EMPTY;
  const rawCustom = store.customUnis;
  const customUnis = useMemo(() => customUnisOf({ customUnis: rawCustom }), [rawCustom]);
  const countries: string[] = profile?.targetCountries ?? EMPTY;
  const pool = useUniPool(countries, profile?.major ?? "cs");
  const myPrograms: string[] = store.myPrograms ?? EMPTY;
  const lists = useMemo(() => (profile && content ? buildLists(profile, catalog, customUnis, pool.programs, myPrograms, major) : null), [profile, content, catalog, customUnis, pool.programs, myPrograms, major]);
  // Без фильтра направления — для «Подбор обновился» (как fullMatch у сайта).
  const full = useMemo(() => (major && profile && content ? buildLists(profile, catalog, customUnis, pool.programs, myPrograms, null) : lists), [major, profile, content, catalog, customUnis, pool.programs, myPrograms, lists]);
  const isPro = me?.plan === "pro";
  const limits: PlanLimits = LIMITS[isPro ? "pro" : "free"];
  return { me, store, profile, catalog, content, lists, full, pool, limits, isPro, loading, customUnis };
}

/** «Подбор обновился»: метки сравниваются с прошлым визитом (снимок matchSnap общий с сайтом). */
export function useMatchChanges(full: Lists | null, poolLoading: boolean, prev: MatchSnap | undefined) {
  const [changes, setChanges] = useState<{ up: MatchChange[]; down: MatchChange[] } | null>(null);
  useEffect(() => {
    if (!full?.all.length || poolLoading) return;
    const id = setTimeout(() => {
      const d = diffMatch(prev, full.all);
      if (d.up.length || d.down.length) setChanges(d);
      const next = snapOf(full.all);
      if (snapChanged(prev, next)) void saveData((cur) => ({ ...cur, matchSnap: next }));
    }, 800);
    return () => clearTimeout(id);
    // Снимок записываем один раз на изменение подбора, не на каждую перерисовку.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, poolLoading]);
  return { changes, hide: () => setChanges(null) };
}

/** Записать правку: сразу на экране, затем в аккаунт поверх свежих данных. false — не сохранилось (данные перечитываем). */
async function commit(patch: (s: ListStore) => ListStore): Promise<boolean> {
  patchMe((d) => ({ ...d, ...patch(d as Store) }));
  const ok = await saveData((d) => ({ ...d, ...patch(d as ListStore) }));
  if (!ok) void refresh();
  return ok;
}

export function alertListLimit(limits: PlanLimits) {
  Alert.alert(tr("Список заполнен"), trf("В Free можно держать в списке до # программ. В Pro — без лимита.", limits.myPrograms), [
    { text: tr("Понятно"), style: "cancel" }, { text: tr("Про Pro"), onPress: () => router.push("/pro" as Href) },
  ]);
}
export function alertCustomLimit(limits: PlanLimits) {
  Alert.alert(tr("Свои вузы"), trf("В Free можно добавить до # своих вузов, в Pro — до 50.", limits.customUniversities), [
    { text: tr("Понятно"), style: "cancel" }, { text: tr("Про Pro"), onPress: () => router.push("/pro" as Href) },
  ]);
}
export const alertNotSaved = () => Alert.alert(tr("Не сохранилось"), tr("Проверь интернет и попробуй ещё раз."));

/** «Мой список»: добавить или убрать (со скрытыми дублями и копией вуза общей базы). */
export async function toggleList(lists: Lists, id: string, limits: PlanLimits): Promise<"added" | "removed" | "limit" | "error"> {
  const c = checkToggle(lists, id, limits.myPrograms);
  if ("limit" in c) return "limit";
  const ok = await commit((s) => applyToggle(s, id, c));
  return ok ? (c.on ? "removed" : "added") : "error";
}

/** Сохранить свой вуз (новый или правка). Тот же вуз под другим названием — обновляется, второй копии нет. */
export async function saveCustomUni(lists: Lists, raw: Program, limits: PlanLimits): Promise<{ limit: true } | { error: true } | { id: string; note: "dup" | "updated" | "added" }> {
  const stored = customUnisOf(getDataState().me?.data as Store | undefined);
  const r = checkSaveCustom(raw, stored, lists.custom, limits.customUniversities);
  if ("limit" in r) return r;
  const ok = await commit((s) => applySaveCustom(s, r.program));
  return ok ? { id: r.program.id, note: r.note } : { error: true };
}

export async function removeCustomUni(id: string): Promise<boolean> {
  return commit((s) => applyRemoveCustom(s, id));
}

export type WorldResult =
  | { kind: "catalog"; id: string }
  | { kind: "own"; id: string }
  | { kind: "pooled"; id: string }
  | { kind: "new"; id: string; note: "dup" | "updated" | "added" }
  | { kind: "limit-list" } | { kind: "limit-custom" } | { kind: "error" };

/** «Добавить и оценить»: если вуз уже есть в каталоге, своих или общей базе — без второй копии (как на сайте). */
export async function addFromWorld(lists: Lists, catalog: Program[], p: Program, limits: PlanLimits): Promise<WorldResult> {
  const plan = planAddFromWorld(p, catalog, lists);
  if (plan.kind === "catalog") return plan;
  if (plan.kind === "own") return (await commit((s) => applyReconcile(s, plan.id, p))) ? plan : { kind: "error" };
  if (plan.kind === "pooled") {
    if (plan.inList) return { kind: "pooled", id: plan.id };
    const r = await toggleList(lists, plan.id, limits);
    return r === "limit" ? { kind: "limit-list" } : r === "error" ? { kind: "error" } : { kind: "pooled", id: plan.id };
  }
  const r = await saveCustomUni(lists, p, limits);
  return "limit" in r ? { kind: "limit-custom" } : "error" in r ? { kind: "error" } : { kind: "new", id: r.id, note: r.note };
}

/** Подпись итога «Добавить и оценить» — как у сайта. */
export function worldNote(r: WorldResult): string | null {
  switch (r.kind) {
    case "catalog": return "Этот вуз уже есть в каталоге UniHelper — открыли его оценку.";
    case "own": return "Этот вуз уже есть в твоих вузах — дополнили его данные, второй копии нет.";
    case "pooled": return "Этот вуз уже есть в подборе из общей базы — он в «Моём списке», второй копии нет.";
    case "new": return r.note === "dup" ? "Этот вуз уже был в твоих вузах — обновили его данные, второй копии нет." : r.note === "updated" ? "Вуз обновлён, оценка пересчитана." : "Вуз добавлен и оценён по твоему профилю.";
    default: return null;
  }
}
