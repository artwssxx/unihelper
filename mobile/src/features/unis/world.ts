import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import type { PlanLimits } from "@/lib/plans";
import type { Major, Program } from "@/lib/types";
import { withOfficialFacts } from "@/lib/uniFacts";
import type { Lists } from "@/lib/uniList";
import { programFromProfile } from "@/lib/uniProfile";
import { tr } from "~/i18n";
import { loadUniProfileRetry, type Hit } from "./api";
import { addFromWorld, alertCustomLimit, alertListLimit, alertNotSaved, type WorldResult } from "./model";

export const hitKeyOf = (h: Pick<Hit, "country" | "name">) => `${h.country}:${h.name}`;

/**
 * «Добавить и оценить» в один нажим: карточку вуза собирает система (общий кеш, ИИ один раз для всех), официальные
 * цифры (США, национальные базы) важнее черновика ИИ, оценку ставит код подбора. Ручная форма — только если данных нет.
 */
export function useAddFromWorld(o: { lists: Lists | null; catalog: Program[]; limits: PlanLimits; major: Major }) {
  const [adding, setAdding] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);

  async function add(h: Hit): Promise<WorldResult | null> {
    if (adding) return null;
    if (!o.lists) {
      // Оценка считается по профилю: без анкеты добавлять некуда.
      Alert.alert(tr("Сначала анкета"), tr("Оценка вуза считается по твоему профилю."), [
        { text: tr("Позже"), style: "cancel" }, { text: tr("Заполнить анкету"), onPress: () => router.push("/quiz" as Href) },
      ]);
      return null;
    }
    const key = hitKeyOf(h);
    setAdding(key);
    setFailed(null);
    setRetry(0);
    const ref = { name: h.name, country: h.country, web: h.web };
    const r = await loadUniProfileRetry(ref, (n) => setRetry(n));
    if ("error" in r) {
      setAdding(null);
      setFailed(key);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return null;
    }
    const p = withOfficialFacts(programFromProfile(ref, r.profile, o.major), h.facts);
    const res = await addFromWorld(o.lists, o.catalog, p, o.limits);
    setAdding(null);
    if (res.kind === "limit-list") alertListLimit(o.limits);
    else if (res.kind === "limit-custom") alertCustomLimit(o.limits);
    else if (res.kind === "error") alertNotSaved();
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    return res;
  }

  return { add, adding, retry, failed, clearFailed: () => setFailed(null) };
}
