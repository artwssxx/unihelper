import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import type { ApplyDraft } from "@/lib/applicationSteps";
import { useData } from "~/lib/data";

// Черновик заявки на телефоне — на каждый ивент и аккаунт отдельно: длинная форма переживает уход с экрана,
// закрытие приложения и потерю сети. Удаляется после отправки или кнопкой «Начать заново».

const key = (uid: string, eventId: string) => `uh-apply-draft:${uid}:${eventId}`;

export async function readDraft(uid: string, eventId: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key(uid, eventId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeDraft(uid: string, d: ApplyDraft): Promise<boolean> {
  return AsyncStorage.setItem(key(uid, d.eventId), JSON.stringify(d)).then(() => true, () => false);
}

export function clearDraft(uid: string, eventId: string): Promise<void> {
  return AsyncStorage.removeItem(key(uid, eventId)).catch(() => {});
}

/** Есть ли черновик заявки на этот ивент (проверяем, когда экран снова в фокусе). */
export function useHasDraft(eventId: string | undefined): boolean {
  const { me } = useData();
  const uid = me?.user.id;
  const [has, setHas] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!uid || !eventId) { setHas(false); return; }
      readDraft(uid, eventId).then((d) => { if (alive) setHas(Boolean(d)); });
      return () => { alive = false; };
    }, [uid, eventId]),
  );
  return has;
}
