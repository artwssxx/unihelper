import { setAudioModeAsync } from "expo-audio";
import { Directory, File, Paths } from "expo-file-system";
import * as Speech from "expo-speech";
import { useEffect, useState } from "react";
import { SITE } from "~/lib/config";
import type { PublicListeningPart } from "./types";

// Звук IELTS Listening в приложении. Запись части — MP3 из хранилища (адрес даёт /api/mocks/start); в хард-режиме
// все части заранее скачиваются в кеш телефона, чтобы запись не прервалась (как у сайта — в память браузера), и
// удаляются, когда мок закрыт. Нет записи — реплики читает синтез речи телефона (expo-speech), только лёгкий режим.

/** Адрес записи: путь «/…» (локальная разработка сайта) — от адреса сайта. */
export const audioUri = (url: string) => (/^https?:\/\//i.test(url) ? url : `${SITE}${url.startsWith("/") ? "" : "/"}${url}`);

/** Звук мока: в беззвучном режиме тоже, чужая музыка на паузе. При уходе с экрана — как было. */
export function useListeningAudioMode() {
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "doNotMix", allowsRecording: false, shouldPlayInBackground: false }).catch(() => {});
    return () => {
      Speech.stop().catch(() => {});
      setAudioModeAsync({ interruptionMode: "mixWithOthers" }).catch(() => {});
    };
  }, []);
}

const DIR = "listening";

/** Убрать скачанные записи (после мока или остатки после закрытого посреди мока приложения). */
export function sweepListening() {
  try {
    const d = new Directory(Paths.cache, DIR);
    if (d.exists) d.delete();
  } catch {}
}

/**
 * Хард-режим: скачать все части до старта. Возвращает файлы (id части → адрес на телефоне) и сколько частей готово;
 * не скачалась часть — играет по ссылке (как у сайта). Ушли с экрана — файлы удаляются.
 */
export function useHardDownloads(parts: PublicListeningPart[], on: boolean): { files: Record<string, string>; ready: number } {
  const [files, setFiles] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(0);
  useEffect(() => {
    if (!on) return;
    let off = false;
    (async () => {
      sweepListening();
      let dir: Directory;
      try {
        dir = new Directory(Paths.cache, DIR);
        dir.create({ idempotent: true, intermediates: true });
      } catch {
        if (!off) setReady(parts.length);
        return;
      }
      for (const p of parts) {
        if (off) return;
        if (p.audio) {
          try {
            const ext = /\.(mp3|m4a|wav|ogg)(\?|$)/i.exec(p.audio.url)?.[1] ?? "mp3";
            const f = await File.downloadFileAsync(audioUri(p.audio.url), new File(dir, `${p.id.replace(/[^\w-]/g, "_")}.${ext}`), { idempotent: true });
            if (!off) setFiles((x) => ({ ...x, [p.id]: f.uri }));
          } catch {}
        }
        if (!off) setReady((n) => n + 1);
      }
    })();
    return () => {
      off = true;
      setTimeout(sweepListening, 500);
    };
  }, [on, parts]);
  return { files, ready };
}

/** Проверка звука перед хард-режимом: короткая фраза голосом телефона (сама запись звучит только один раз). */
export function soundCheck() {
  Speech.stop().catch(() => {});
  Speech.speak("This is a sound check. If you can hear this clearly, you are ready to start.", { language: "en-GB", rate: 0.95 });
}

// ───── Голос телефона для теста без записи ─────

const LANG: Record<string, string> = { british: "en-gb", australian: "en-au", american: "en-us", canadian: "en-ca", newzealand: "en-nz" };
const FEMALE = /female|woman|samantha|karen|moira|tessa|serena|kate|susan|hazel|libby|sonia|natasha|victoria|fiona|zira|aria|jenny|emma|amy|olivia|catherine|martha|ava|allison|nicky/i;
const MALE = /\bmale\b|daniel|arthur|george|ryan|thomas|oliver|alex|fred|rishi|david|mark|guy|william|james|brian|tom|lee|gordon|aaron/i;
const norm = (l: string) => l.replace("_", "-").toLowerCase();

let voicesCache: Speech.Voice[] | null = null;
export async function englishVoices(): Promise<Speech.Voice[]> {
  if (voicesCache) return voicesCache;
  try {
    const all = await Speech.getAvailableVoicesAsync();
    // Улучшенные голоса — первыми: они звучат естественнее.
    voicesCache = all.filter((v) => norm(v.language).startsWith("en")).sort((a, b) => Number(b.quality === Speech.VoiceQuality.Enhanced) - Number(a.quality === Speech.VoiceQuality.Enhanced));
  } catch {
    voicesCache = [];
  }
  return voicesCache;
}

/**
 * Голос говорящего: по акценту и, если система говорит, по полу; разные говорящие — разные голоса, насколько они есть
 * в телефоне. Высота голоса чуть разная для мужских и женских реплик — так их легче различить и на одном голосе.
 */
export function voiceFor(voices: Speech.Voice[], gender: "f" | "m", accent: string, slot: number): { voice?: string; language: string; pitch: number } {
  const want = LANG[accent] ?? "en-gb";
  const sexed = voices.filter((v) => (gender === "f" ? FEMALE.test(v.name) && !/\bmale\b/i.test(v.name.replace(/female/i, "")) : MALE.test(v.name) && !/female/i.test(v.name)));
  const pool = sexed.length ? sexed : voices;
  const ordered = [...pool.filter((v) => norm(v.language) === want), ...pool.filter((v) => norm(v.language) !== want)];
  const v = ordered.length ? ordered[slot % ordered.length] : undefined;
  return { voice: v?.identifier, language: v?.language ?? want, pitch: sexed.length ? 1 : gender === "m" ? 0.85 : 1.1 };
}
