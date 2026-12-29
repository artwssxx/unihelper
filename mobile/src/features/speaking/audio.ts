import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from "expo-audio";
import { Directory, File, Paths } from "expo-file-system";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSharedValue, type SharedValue } from "react-native-reanimated";

// Звук мока Speaking. Запись — поток микрофона в WAV 16 кГц моно 16 бит (как у сайта, lib/audio.ts: его понимают
// все сервисы распознавания, а две минуты речи — меньше 4 МБ). Файл лежит в кеше приложения только до распознавания
// (ответ Part 2 — до оценки произношения) и сразу удаляется. Вопросы читает синтез речи телефона (expo-speech).

export const SAMPLE_RATE = 16000;
/** Лимит сервера на запись Part 2 для оценки произношения (/api/mocks/speaking/evaluate). */
export const MAX_PART2_BYTES = 4_000_000;

export interface Take { uri: string; durationSec: number; size: number }

/** URI файла из записи (Java-формат «file:/data/…») → «file:///data/…». */
export const fileUri = (u: string) => (/^file:\/[^/]/.test(u) ? `file:///${u.slice(6)}` : u);

/** Удалить запись с телефона. Ошибки не важны: файла могло уже не быть. */
export function discard(uri?: string | null) {
  if (!uri) return;
  try {
    const f = new File(fileUri(uri));
    if (f.exists) f.delete();
  } catch {}
}

/**
 * Убрать все записи мока из кеша (папка AudioStream — её пишет только Speaking): остатки после закрытого
 * посреди записи приложения. Вызывать, когда запись не идёт.
 */
export function sweepRecordings() {
  try {
    const d = new Directory(Paths.cache, "AudioStream");
    if (d.exists) d.delete();
  } catch {}
}

export async function micAllowed(): Promise<boolean> {
  try {
    return (await requestRecordingPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Уровень сигнала 0–1 по куску PCM (int16): видно, что микрофон слышит. */
function levelOf(buf: ArrayBuffer): number {
  const v = new Int16Array(buf);
  if (!v.length) return 0;
  let sum = 0, n = 0;
  for (let i = 0; i < v.length; i += 4) { sum += v[i] * v[i]; n++; }
  return Math.min(1, (Math.sqrt(sum / Math.max(1, n)) / 32768) * 5);
}

export const BARS = 28;
export type Levels = SharedValue<number[]>;

/**
 * Запись ответа: start → stop (WAV-файл и длительность) или cancel (файл удаляется).
 * levels — живая «волна» последних ~3 секунд: общее значение для анимации, без перерисовки экрана.
 */
export function useRecorder() {
  const levels = useSharedValue<number[]>(Array(BARS).fill(0));
  const last = useRef<number[]>(Array(BARS).fill(0));
  const [recording, setRecording] = useState(false);
  const busy = useRef(false);
  const active = useRef(false);
  const file = useRef<string | null>(null);
  const { stream } = useAudioStream({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    encoding: "int16",
    onBuffer: (b) => {
      if (!active.current) return;
      last.current = [...last.current.slice(1), levelOf(b.data)];
      levels.set(last.current);
    },
  });

  const start = useCallback(async () => {
    if (busy.current || active.current) return;
    busy.current = true;
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }).catch(() => {});
      await stream.start();
      file.current = (await stream.startFileRecordingAsync({ format: "wav", directory: "cache" })).uri;
      active.current = true;
      last.current = Array(BARS).fill(0);
      levels.set(last.current);
      setRecording(true);
    } catch (e) {
      // Микрофон занят или файл не создался — не оставляем микрофон включённым.
      try { stream.stop(); } catch {}
      throw e;
    } finally {
      busy.current = false;
    }
  }, [stream, levels]);

  const stop = useCallback(async (): Promise<Take | null> => {
    if (!active.current) return null;
    active.current = false;
    setRecording(false);
    try {
      const r = await stream.stopFileRecordingAsync();
      file.current = null;
      return { uri: fileUri(r.uri), durationSec: Math.round(r.duration * 10) / 10, size: r.size };
    } catch {
      discard(file.current);
      file.current = null;
      return null;
    } finally {
      try { stream.stop(); } catch {}
    }
  }, [stream]);

  /** Прервать без сохранения (выход из мока): запись останавливается и удаляется. */
  const cancel = useCallback(async () => {
    const t = await stop();
    discard(t?.uri);
  }, [stop]);

  // Ушли с экрана посреди записи — остановить микрофон и удалить недописанный файл.
  useEffect(() => () => {
    if (active.current) {
      active.current = false;
      try { stream.stop(); } catch {}
      discard(file.current);
      file.current = null;
    }
  }, [stream]);

  return useMemo(() => ({ start, stop, cancel, recording, levels }), [start, stop, cancel, recording, levels]);
}

// ───── Голос экзаменатора ─────

let voiceId: string | null | undefined;
async function englishVoice(): Promise<string | null> {
  if (voiceId !== undefined) return voiceId;
  try {
    const vs = await Speech.getAvailableVoicesAsync();
    const norm = (l: string) => l.replace("_", "-").toLowerCase();
    const v = vs.find((x) => norm(x.language) === "en-gb") ?? vs.find((x) => norm(x.language).startsWith("en-"));
    voiceId = v?.identifier ?? null;
  } catch {
    voiceId = null;
  }
  return voiceId;
}

/** Прочитать текст по-английски (британский голос, если есть). Ждём конца речи, но не дольше разумного. */
export async function say(text: string, on: boolean): Promise<void> {
  if (!on) return;
  const voice = await englishVoice();
  await Speech.stop().catch(() => {});
  await new Promise<void>((resolve) => {
    let done = false;
    const end = () => { if (!done) { done = true; resolve(); } };
    try {
      Speech.speak(text, { language: "en-GB", voice: voice ?? undefined, rate: 0.95, onDone: end, onStopped: end, onError: end });
    } catch {
      end();
    }
    setTimeout(end, 3000 + text.split(/\s+/).length * 450);
  });
}

export const hush = () => { Speech.stop().catch(() => {}); };
