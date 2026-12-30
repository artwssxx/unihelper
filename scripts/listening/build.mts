// Сборщик тестов IELTS Listening: сценарий и вопросы (ИИ с проверкой кодом и независимым решателем — или процедурный
// тест без ИИ), озвучка разными голосами (speak() в lib/server/llm.ts), MP3 через ffmpeg, загрузка в хранилище и
// таблицу mock_listening_tests (миграция 0053).
//
//   node --conditions=react-server --import tsx scripts/listening/build.mts [--count=3] [--source=ai|code] [--tts=auto|gemini|groq|flite|none] [--upload]
//
// Без --upload всё остаётся на компьютере: .listening/tests/<id>.json и public/listening-dev/<id>/p<n>.mp3 (обе папки
// не в git); сайт при разработке берёт их с LISTENING_LOCAL_DIR=.listening/tests. С --upload — запись в Supabase
// Storage (bucket listening) и строка теста (status auto — когда у всех четырёх частей есть запись).
// Возобновляется: черновики и готовые части лежат в .listening/build/<id>/; повторный запуск продолжает с места
// остановки (в т. ч. после дневного лимита TTS) и ничего не делает дважды. --tts=flite — только для разработки
// (голос ffmpeg без ключей; с --upload запрещён). --list-voices — голоса Gemini с акцентами (библиотека голосов).
// Ключи — из .env.local (GEMINI_API_KEY и/или GROQ_API_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).

import { randomBytes, randomInt } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

for (const line of (existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "").split("\n")) {
  const i = line.indexOf("=");
  if (i > 0 && !line.startsWith("#")) process.env[line.slice(0, i).trim()] ??= line.slice(i + 1).trim().replace(/^"(.*)"$/, "$1");
}

const { procListeningTest } = await import("@/lib/mocks/bank/listeningProc");
const { checkPart, fullScript, groupRanges, NARRATOR } = await import("@/lib/mocks/listening");
const { buildPart, toQuestions } = await import("@/lib/server/listeningGen");
const { speak, encodeWav, decodeWav, geminiVoiceLibrary, GEMINI_VOICES, TtsQuotaError } = await import("@/lib/server/llm");
const { saveListeningTest, LISTENING_BUCKET } = await import("@/lib/server/listeningPool");
const { supabaseAdmin } = await import("@/lib/server/supabase");
type ListeningTest = import("@/lib/mocks/listening").ListeningTest;
type ListeningPart = import("@/lib/mocks/listening").ListeningPart;
type LSpeaker = import("@/lib/mocks/listening").LSpeaker;
type TtsVoice = import("@/lib/server/llm").TtsVoice;
type PartDraft = import("@/lib/server/listeningGen").PartDraft;

const arg = (k: string, d?: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=").slice(1).join("=") ?? (process.argv.includes(`--${k}`) ? "1" : d);
const COUNT = Number(arg("count", "1"));
const SOURCE = arg("source", "ai") as "ai" | "code";
const UPLOAD = arg("upload") === "1";
const OUT = arg("out", ".listening")!;
let TTS = arg("tts", "auto")!;
const RATE = 24000;
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

if (arg("list-voices")) {
  const v = await geminiVoiceLibrary();
  if (!v.length) console.log("Библиотека голосов недоступна (нет ключа или API). Используются готовые голоса:", GEMINI_VOICES);
  const by = new Map<string, number>();
  for (const x of v) by.set(`${x.accent || "—"} / ${x.gender ?? "?"}`, (by.get(`${x.accent || "—"} / ${x.gender ?? "?"}`) ?? 0) + 1);
  console.log([...by].sort().map(([k, n]) => `${k}: ${n}`).join("\n"));
  process.exit(0);
}

if (TTS === "auto") TTS = process.env.GEMINI_API_KEY ? "gemini" : process.env.GROQ_API_KEY ? "groq" : "none";
if (UPLOAD && (TTS === "flite" || TTS === "none")) throw new Error("--upload только с настоящей озвучкой (gemini или groq)");
if (UPLOAD && !supabaseAdmin()) throw new Error("Нет NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
if (SOURCE === "ai" && !process.env.GEMINI_API_KEY && !process.env.GROQ_API_KEY && !process.env.ANTHROPIC_API_KEY) throw new Error("Для --source=ai нужен ключ ИИ; без ИИ — --source=code");
const HAS_FFMPEG = spawnSync("ffmpeg", ["-version"]).status === 0;
if (!HAS_FFMPEG) log("ffmpeg не найден — записи сохранятся в WAV (больше по размеру). Для MP3 установи ffmpeg.");

const BUILD = join(OUT, "build");
mkdirSync(BUILD, { recursive: true });

interface State {
  id: string;
  source: "ai" | "code";
  seed?: number;
  drafts: Partial<Record<1 | 2 | 3 | 4, PartDraft>>;
  test?: ListeningTest;
  voices?: Record<string, TtsVoice>;
  audio: Partial<Record<1 | 2 | 3 | 4, { file: string; durationSec: number; mime: string; provider: string }>>;
  uploaded?: Partial<Record<1 | 2 | 3 | 4, string>>;
  done?: boolean;
  local?: boolean;
}
const stateFile = (id: string) => join(BUILD, id, "state.json");
const save = (s: State) => writeFileSync(stateFile(s.id), JSON.stringify(s, null, 1));

// ───── Содержание ─────

/** Процедурный тест с ID пула: те же сценарии и вопросы, ID вопросов «lt-<id>-q<k>», частей «lt-<id>-p<n>». */
function fromProc(id: string, seed: number): ListeningTest {
  const t = procListeningTest(seed);
  const pid = (old: string) => old.replace(/^lsp-[0-9a-z]+-p(\d)$/, `lt-${id}-p$1`);
  return {
    id: `lt-${id}`, title: t.title, source: "code",
    parts: t.parts.map((p) => ({ ...p, id: pid(p.id) })),
    questions: t.questions.map((q) => ({ ...q, id: q.id.replace(/^lsp-[0-9a-z]+-(\d+)$/, `lt-${id}-q$1`), passageId: pid(q.passageId!) })),
  };
}

async function content(s: State): Promise<ListeningTest> {
  if (s.test) return s.test;
  if (s.source === "code") {
    s.test = fromProc(s.id, s.seed!);
  } else {
    const avoid = existsSync(join(OUT, "topics.json")) ? (JSON.parse(readFileSync(join(OUT, "topics.json"), "utf8")) as string[]) : [];
    for (const n of [1, 2, 3, 4] as const) {
      if (s.drafts[n]) continue;
      log(`${s.id}: пишем Part ${n}…`);
      s.drafts[n] = await buildPart(n, { avoid, log: (m) => log(`${s.id}: ${m}`) });
      save(s);
    }
    const parts: ListeningPart[] = [];
    const questions: import("@/lib/mocks/types").Question[] = [];
    for (const n of [1, 2, 3, 4] as const) {
      const d = s.drafts[n]!;
      const id = `lt-${s.id}-p${n}`;
      parts.push({ ...d.part, id });
      questions.push(...toQuestions(id, n, d.items, questions.length + 1));
    }
    s.test = { id: `lt-${s.id}`, title: parts.map((p) => p.context).join(" · "), source: "ai", parts, questions };
    writeFileSync(join(OUT, "topics.json"), JSON.stringify([...avoid, ...parts.map((p) => p.context)].slice(-60)));
  }
  // Итоговая проверка кодом всей части (порядок ответов, лимит слов, говорящие, длина записи).
  for (const p of s.test.parts) {
    const problems = checkPart(p, s.test.questions.filter((q) => q.passageId === p.id), { questions: s.test.questions.filter((q) => q.passageId === p.id).length, minWords: s.source === "code" ? 200 : 350 });
    if (problems.length) throw new Error(`${s.id} Part ${p.n}: ${problems.join("; ")}`);
  }
  save(s);
  return s.test;
}

// ───── Голоса ─────

let LIB: Awaited<ReturnType<typeof geminiVoiceLibrary>> | null = null;
async function voicesFor(t: ListeningTest): Promise<Record<string, TtsVoice>> {
  if (TTS === "gemini" && LIB === null) LIB = await geminiVoiceLibrary().catch(() => []);
  const used = new Set<string>();
  const accentWord: Record<string, string> = { british: "british", australian: "australian", american: "american", canadian: "canadian", newzealand: "new zealand" };
  const choose = (s: LSpeaker): TtsVoice => {
    if (TTS === "flite") {
      const v = s.gender === "f" ? "slt" : [...["kal16", "awb", "rms"]].find((x) => !used.has(x)) ?? "kal16";
      used.add(v);
      return { speaker: s.id, gender: s.gender, accent: s.accent, voice: v };
    }
    // Голос библиотеки с нужным акцентом (если API отдаёт), иначе готовый голос Gemini того же пола.
    const lib = (LIB ?? []).filter((v) => v.gender === s.gender && v.accent.includes(accentWord[s.accent] ?? s.accent) && !used.has(v.id));
    const voice = lib.length ? lib[randomInt(lib.length)].id : GEMINI_VOICES[s.gender].filter((v) => !used.has(v))[randomInt(Math.max(1, GEMINI_VOICES[s.gender].filter((v) => !used.has(v)).length))] ?? GEMINI_VOICES[s.gender][0];
    used.add(voice);
    return { speaker: s.id, gender: s.gender, accent: s.accent, voice };
  };
  const out: Record<string, TtsVoice> = { [NARRATOR.id]: choose({ ...NARRATOR, gender: randomInt(2) ? "f" : "m" }) };
  for (const p of t.parts) for (const sp of p.speakers) out[`${p.n}:${sp.id}`] = choose(sp);
  return out;
}

const STYLE: Record<number, string> = {
  1: "natural, relaxed telephone conversation at a normal speed",
  2: "friendly and clear, like a guide talking to a group",
  3: "natural academic discussion between students, normal speed",
  4: "clear and measured, like a university lecturer",
};

// ───── Озвучка ─────

function resample(pcm: Int16Array, from: number): Int16Array {
  if (from === RATE) return pcm;
  const n = Math.round((pcm.length * RATE) / from);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * from) / RATE, i0 = Math.floor(x), f = x - i0;
    out[i] = Math.round((pcm[i0] ?? 0) * (1 - f) + (pcm[i0 + 1] ?? pcm[i0] ?? 0) * f);
  }
  return out;
}
const silence = (sec: number) => new Int16Array(Math.round(sec * RATE));

function flite(text: string, voice: string): { pcm: Int16Array; sampleRate: number } {
  const dir = join(BUILD, "_flite");
  mkdirSync(dir, { recursive: true });
  const tf = join(dir, "t.txt"), wf = join(dir, "t.wav");
  writeFileSync(tf, text.replace(/[–—]/g, ", ").replace(/£(\d+)/g, "$1 pounds"));
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `flite=textfile=${tf}:voice=${voice}`, "-ac", "1", "-ar", String(RATE), wf]);
  if (r.status !== 0) throw new Error(`flite: ${r.stderr.toString().slice(0, 200)}`);
  return decodeWav(new Uint8Array(readFileSync(wf)));
}

/**
 * Реплики части → куски для TTS (меньше запросов — бережём бесплатный лимит): подряд идущие реплики не больше двух
 * говорящих (диктор — тоже говорящий) и до ~1500 символов; кусок заканчивается на паузе (время прочитать вопросы).
 */
function chunks(lines: { speaker: string; text: string; pause?: number }[]) {
  const out: { lines: typeof lines; pause: number }[] = [];
  for (const l of lines) {
    const last = out.at(-1);
    const speakers = new Set([...(last?.lines ?? []).map((x) => x.speaker), l.speaker]);
    const len = (last?.lines ?? []).reduce((s, x) => s + x.text.length, 0) + l.text.length;
    if (!last || last.pause || speakers.size > 2 || len > 1500) out.push({ lines: [l], pause: l.pause ?? 0 });
    else {
      last.lines.push(l);
      last.pause = l.pause ?? 0;
    }
  }
  return out;
}

async function synth(s: State, p: ListeningPart): Promise<{ file: string; durationSec: number; mime: string; provider: string }> {
  const t = s.test!;
  const script = fullScript(p, groupRanges(t.questions.filter((q) => q.passageId === p.id)));
  const voiceOf = (speaker: string) => (speaker === NARRATOR.id ? s.voices![NARRATOR.id] : s.voices![`${p.n}:${speaker}`]);
  const pieces: Int16Array[] = [silence(0.6)];
  let provider = TTS;
  for (const c of chunks(script)) {
    const voices = [...new Set(c.lines.map((l) => l.speaker))].map((sp) => ({ ...voiceOf(sp), speaker: sp }));
    if (TTS === "flite") {
      for (const l of c.lines) pieces.push(resample(flite(l.text, voiceOf(l.speaker).voice!).pcm, RATE), silence(0.35));
    } else {
      // Стиль — у каждой реплики свой: диктор ровно, как на записи экзамена, остальные — по типу части.
      const turns = c.lines.map((l) => ({ speaker: l.speaker, text: l.text, style: l.speaker === NARRATOR.id ? "neutral, clear and calm, like the announcer on an exam recording" : STYLE[p.n] }));
      let a;
      try {
        a = await speak({ turns, voices, provider: TTS as "gemini" | "groq" });
      } catch (e) {
        if (e instanceof TtsQuotaError) throw e;
        // Голос библиотеки не подошёл — повтор с готовыми голосами Gemini.
        log(`${s.id} Part ${p.n}: ${(e as Error).message.slice(0, 160)} — повтор с готовыми голосами`);
        a = await speak({ turns, voices: voices.map((v, i) => ({ ...v, voice: GEMINI_VOICES[v.gender][i] })), provider: TTS as "gemini" | "groq" });
      }
      provider = a.provider;
      pieces.push(resample(a.pcm, a.sampleRate), silence(0.35));
    }
    if (c.pause) pieces.push(silence(c.pause));
  }
  pieces.push(silence(1));
  const pcm = new Int16Array(pieces.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of pieces) { pcm.set(x, o); o += x.length; }
  const dir = join(BUILD, s.id);
  const wav = join(dir, `p${p.n}.wav`);
  writeFileSync(wav, encodeWav(pcm, RATE));
  let file = wav, mime = "audio/wav";
  if (HAS_FFMPEG) {
    const mp3 = join(dir, `p${p.n}.mp3`);
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "48k", mp3]);
    if (r.status === 0) { file = mp3; mime = "audio/mpeg"; }
  }
  return { file, durationSec: Math.round((pcm.length / RATE) * 10) / 10, mime, provider };
}

// ───── Выгрузка ─────

async function publish(s: State) {
  const t = s.test!;
  if (UPLOAD) {
    const db = supabaseAdmin()!;
    s.uploaded ??= {};
    for (const p of t.parts) {
      const a = s.audio[p.n]!;
      const path = `${s.id}/p${p.n}.${a.mime === "audio/mpeg" ? "mp3" : "wav"}`;
      if (s.uploaded[p.n] !== path) {
        const { error } = await db.storage.from(LISTENING_BUCKET).upload(path, readFileSync(a.file), { contentType: a.mime, upsert: true, cacheControl: "31536000" });
        if (error) throw new Error(`upload ${path}: ${error.message}`);
        s.uploaded[p.n] = path;
        save(s);
      }
      p.audio = { path, durationSec: a.durationSec, mime: a.mime };
    }
    const r = await saveListeningTest(t, { source: s.source, provider: [...new Set(Object.values(s.audio).map((a) => a!.provider))], drafts: Object.fromEntries(Object.entries(s.drafts).map(([n, d]) => [n, { generated: d!.generated, kept: d!.items.length, dropped: d!.dropped }])) });
    if (!r.ok) throw new Error(`save: ${r.error}`);
    log(`${s.id}: загружен в базу и хранилище`);
  } else {
    const pub = join("public", "listening-dev", s.id);
    mkdirSync(pub, { recursive: true });
    mkdirSync(join(OUT, "tests"), { recursive: true });
    for (const p of t.parts) {
      const a = s.audio[p.n];
      if (!a) continue;
      const name = `p${p.n}.${a.mime === "audio/mpeg" ? "mp3" : "wav"}`;
      copyFileSync(a.file, join(pub, name));
      p.audio = { path: `/listening-dev/${s.id}/${name}`, durationSec: a.durationSec, mime: a.mime };
    }
    writeFileSync(join(OUT, "tests", `${s.id}.json`), JSON.stringify(t));
    log(`${s.id}: сохранён локально — ${join(OUT, "tests", `${s.id}.json`)} (запусти сайт с LISTENING_LOCAL_DIR=${join(OUT, "tests")})`);
  }
  s.done = true;
  s.local = !UPLOAD;
  save(s);
}

async function run(s: State) {
  const t = await content(s);
  if (TTS === "none") {
    log(`${s.id}: содержание готово, озвучка пропущена (--tts=none)`);
    return;
  }
  s.voices ??= await voicesFor(t);
  save(s);
  for (const p of t.parts) {
    if (s.audio[p.n] && existsSync(s.audio[p.n]!.file)) continue;
    log(`${s.id}: озвучка Part ${p.n} (${TTS})…`);
    s.audio[p.n] = await synth(s, p);
    save(s);
    log(`${s.id}: Part ${p.n} — ${Math.round(s.audio[p.n]!.durationSec)} с, ${s.audio[p.n]!.provider}`);
  }
  await publish(s);
}

// Незаконченные сборки — первыми (продолжение после ошибки или дневного лимита), потом новые до --count.
const pending = readdirSync(BUILD).filter((d) => existsSync(stateFile(d))).map((d) => JSON.parse(readFileSync(stateFile(d), "utf8")) as State)
  .filter((s) => !s.done || (UPLOAD && s.local));
const queue: State[] = pending.slice(0, COUNT).map((s) => (UPLOAD && s.local ? { ...s, done: false } : s));
while (queue.length < COUNT) {
  const id = randomBytes(5).toString("hex");
  mkdirSync(join(BUILD, id), { recursive: true });
  const s: State = { id, source: SOURCE, ...(SOURCE === "code" ? { seed: Number(arg("seed")) || randomInt(1, 2_000_000_000) } : {}), drafts: {}, audio: {} };
  save(s);
  queue.push(s);
}

let ok = 0;
for (const s of queue) {
  try {
    log(`тест ${s.id} (${s.source}${s.drafts && Object.keys(s.drafts).length ? `, продолжение` : ""})`);
    await run(s);
    ok++;
  } catch (e) {
    if (e instanceof TtsQuotaError) {
      log(`Дневной лимит озвучки исчерпан. Прогресс сохранён в ${join(BUILD, s.id)} — запусти ту же команду завтра, сборка продолжится.`);
      break;
    }
    log(`тест ${s.id}: ошибка — ${(e as Error).message.slice(0, 400)}. Прогресс сохранён; повторный запуск продолжит.`);
  }
}
log(`готово: ${ok} из ${queue.length}`);
