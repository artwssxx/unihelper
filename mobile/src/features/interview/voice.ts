import * as Speech from "expo-speech";
import type { InterviewLang } from "@/lib/interview";

// Голос интервьюера — синтез речи телефона (expo-speech), как у сайта (speechSynthesis): английский — британский,
// если есть; для русского и узбекского — только свой голос (чужой исказит вопрос, тогда вопросы только текстом).

const CODE: Record<InterviewLang, string> = { en: "en-GB", ru: "ru-RU", uz: "uz-UZ" };
const norm = (l: string) => l.replace("_", "-").toLowerCase();

let voices: Speech.Voice[] | null = null;
async function all(): Promise<Speech.Voice[]> {
  if (voices) return voices;
  try {
    voices = await Speech.getAvailableVoicesAsync();
  } catch {
    voices = [];
  }
  return voices;
}

/** Голос для языка интервью: null — нет (для en — всё равно читаем голосом по умолчанию). */
export async function voiceFor(lang: InterviewLang): Promise<Speech.Voice | null> {
  const vs = await all();
  if (lang === "en") return vs.find((v) => norm(v.language) === "en-gb") ?? vs.find((v) => norm(v.language).startsWith("en")) ?? null;
  return vs.find((v) => norm(v.language).startsWith(lang)) ?? null;
}

/** Есть ли голос для языка (для английского — всегда: в телефоне хотя бы голос по умолчанию). */
export async function hasVoice(lang: InterviewLang): Promise<boolean> {
  return lang === "en" || Boolean(await voiceFor(lang));
}

/** Прочитать вопрос; ждём конца речи, но не дольше разумного. */
export async function sayIn(text: string, lang: InterviewLang, on: boolean): Promise<void> {
  if (!on) return;
  const v = await voiceFor(lang);
  if (!v && lang !== "en") return;
  await Speech.stop().catch(() => {});
  await new Promise<void>((resolve) => {
    let done = false;
    const end = () => { if (!done) { done = true; resolve(); } };
    try {
      Speech.speak(text, { language: v?.language ?? CODE[lang], voice: v?.identifier, rate: 0.95, onDone: end, onStopped: end, onError: end });
    } catch {
      end();
    }
    setTimeout(end, 1500 + text.split(/\s+/).length * 450);
  });
}

export const hushInterview = () => { Speech.stop().catch(() => {}); };
