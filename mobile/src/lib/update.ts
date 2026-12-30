import { APK_UPDATES } from "~/lib/platform";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { SUPABASE_URL } from "./config";

// Обновление вне Google Play: latest.json в публичном хранилище app-releases (выкладывает mobile/scripts/publish-apk.mjs).
// Новее нашей сборки — показываем карточку «Доступна новая версия»; «Позже» прячет её до следующей версии.
export type Release = { version: string; versionCode: number; url: string; notes?: string; size?: number };
const SKIP = "uh-update-skip";
const current = () => Number((Constants.expoConfig?.android as { versionCode?: number } | undefined)?.versionCode ?? 0);

let cached: Promise<Release | null> | null = null;
function latest(): Promise<Release | null> {
  if (Platform.OS !== "android" || !SUPABASE_URL) return Promise.resolve(null);
  cached ??= fetch(`${SUPABASE_URL}/storage/v1/object/public/app-releases/latest.json?t=${Math.floor(Date.now() / 600_000)}`)
    .then((r) => (r.ok ? (r.json() as Promise<Release>) : null))
    .then((r) => (r && typeof r.versionCode === "number" && /^https:\/\//.test(r.url) ? r : null))
    .catch(() => null);
  return cached;
}

export function useUpdate(): { release: Release | null; skip: () => void } {
  const [release, setRelease] = useState<Release | null>(null);
  useEffect(() => {
    if (!APK_UPDATES) return;
    let off = false;
    (async () => {
      const r = await latest();
      if (!r || r.versionCode <= current()) return;
      const skipped = Number(await AsyncStorage.getItem(SKIP).catch(() => null)) || 0;
      if (!off && r.versionCode > skipped) setRelease(r);
    })();
    return () => { off = true; };
  }, []);
  return { release, skip: () => { if (release) AsyncStorage.setItem(SKIP, String(release.versionCode)).catch(() => {}); setRelease(null); } };
}
