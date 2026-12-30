import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { stripThoughts, thoughtFilter } from "@/lib/thoughts";

// Слой ИИ, не привязанный к провайдеру.
//  - gemini (по умолчанию, бесплатный тариф Google AI Studio) — через OpenAI-совместимый endpoint;
//  - groq, mistral, cerebras, openrouter — бесплатные тарифы с OpenAI-совместимым API (ключи GROQ_API_KEY и т. д.);
//  - gemma — бесплатные Gemma 4 через тот же ключ Gemini (лимиты намного выше, чем у Flash; медленнее, рассуждения вырезаем);
//  - compat — любой другой OpenAI-совместимый API (OPENAI_COMPAT_*);
//  - anthropic — Claude API.
// Основной: AI_PROVIDER, иначе первый, для которого задан ключ. Остальные с ключами — запасные по цепочке
// (порядок — AI_FALLBACKS): перегрузка или лимит у основного → тот же запрос уходит следующему.
// «fast» — чат и советы, «smart» — оценка Writing и эссе.

export type Tier = "fast" | "smart";
export type ChatMessage = { role: "user" | "assistant"; content: string };

export type LlmImage = { mime: "image/png" | "image/jpeg" | "image/webp"; data: string };

export interface LLM {
  name: string;
  /** timeoutMs — лимит на один вызов модели (по умолчанию 20/28 с); для длинных ответов, например текста IELTS, больше. */
  /** images — картинки (base64) для распознавания, например скриншот результата экзамена. */
  json<T>(o: { system: string; user: string; schema: z.ZodType<T>; tier: Tier; maxTokens?: number; timeoutMs?: number; images?: LlmImage[]; deadlineAt?: number }): Promise<T>;
  stream(o: { system: string; messages: ChatMessage[]; tier: Tier; maxTokens?: number; deadlineAt?: number }): AsyncGenerator<string>;
  /** Умеет ли провайдер читать картинки. */
  vision?: boolean;
}

const list = (v: string | undefined, d: string[]) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : d);

// ───────────── OpenAI-совместимые провайдеры (Gemini, Groq, OpenRouter…) ─────────────

class RetryableError extends Error {}

// Модель, которой у провайдера больше нет (404), час не пробуем — не тратим время ответа.
const goneModels = new Map<string, number>();
const alive = (provider: string, models: string[]) => {
  const now = Date.now();
  const ok = models.filter((m) => (goneModels.get(`${provider}:${m}`) ?? 0) < now);
  return ok.length ? ok : models;
};

function compatProvider(cfg: { name: string; baseUrl: string; key: string; models: Record<Tier, string[]>; visionModels?: string[]; extraHeaders?: Record<string, string>; thoughts?: boolean }): LLM {
  // Модели, которые пишут рассуждения в ответ: им нужно больше токенов, а <thought>…</thought> вырезаем.
  const budget = (n: number) => (cfg.thoughts ? n + 1500 : n);
  const headers = { authorization: `Bearer ${cfg.key}`, "content-type": "application/json", ...cfg.extraHeaders };

  // Бюджет каждого запроса: укладываемся в лимит функции Vercel (maxDuration = 60 с).
  async function call(model: string, body: Record<string, unknown>, tier: Tier, deadline: number, timeoutMs?: number): Promise<Response> {
    const budgetLeft = () => deadline - Date.now();
    if (budgetLeft() < 3_000) throw new Error(`${cfg.name}: время на ответ исчерпано`);
    let res: Response;
    try {
      res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({ model, ...body }),
        // Модели с рассуждениями отвечают дольше: им — больше времени (в пределах общего бюджета запроса).
        signal: AbortSignal.timeout(Math.max(3_000, Math.min(timeoutMs ?? (cfg.thoughts ? 45_000 : tier === "fast" ? 20_000 : 28_000), budgetLeft()))),
      });
    } catch (e) {
      throw new RetryableError(`${model}: ${(e as Error).message}`);
    }
    // Перегрузка, лимит, модель недоступна → пробуем следующую модель.
    if (res.status === 404) goneModels.set(`${cfg.name}:${model}`, Date.now() + 3_600_000);
    if ([404, 408, 429, 500, 502, 503, 504].includes(res.status)) throw new RetryableError(`${model}: HTTP ${res.status}`);
    if (!res.ok) throw new Error(`${model}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res;
  }

  return {
    name: cfg.name,
    vision: cfg.visionModels ? cfg.visionModels.length > 0 : true,

    async json({ system, user, schema, tier, maxTokens = 4000, timeoutMs, images, deadlineAt }) {
      const deadline = deadlineAt ?? Date.now() + 55_000;
      const models = alive(cfg.name, images?.length && cfg.visionModels ? cfg.visionModels : cfg.models[tier]);
      const content = images?.length
        ? [{ type: "text", text: user }, ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.data}` } }))]
        : user;
      const jsonSchema = JSON.stringify(z.toJSONSchema(schema));
      const sys = `${system}\n\nОтвечай ТОЛЬКО валидным JSON без пояснений и без markdown, строго по этой JSON Schema:\n${jsonSchema}`;
      const errors: string[] = [];
      for (const model of models) {
        try {
          const res = await call(model, {
            messages: [{ role: "system", content: sys }, { role: "user", content }],
            response_format: { type: "json_object" },
            max_tokens: budget(maxTokens),
          }, tier, deadline, timeoutMs);
          const data = await res.json();
          const raw: string = data.choices?.[0]?.message?.content ?? "";
          const text = cfg.thoughts ? stripThoughts(raw) : raw;
          const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
          const parsed = schema.safeParse(JSON.parse(cleaned));
          if (parsed.success) return parsed.data;
          errors.push(`${model}: schema mismatch`);
        } catch (e) {
          if (!(e instanceof RetryableError) && !(e instanceof SyntaxError)) throw e;
          errors.push((e as Error).message);
        }
      }
      throw new Error(`[${cfg.name}] все модели недоступны: ${errors.join("; ")}`);
    },

    async *stream({ system, messages, tier, maxTokens = 3000, deadlineAt }) {
      const deadline = deadlineAt ?? Date.now() + 55_000;
      const errors: string[] = [];
      for (const model of alive(cfg.name, cfg.models[tier])) {
        let res: Response;
        try {
          res = await call(model, { messages: [{ role: "system", content: system }, ...messages], stream: true, max_tokens: budget(maxTokens) }, tier, deadline);
        } catch (e) {
          if (!(e instanceof RetryableError)) throw e;
          errors.push((e as Error).message);
          continue;
        }
        const reader = res.body!.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let got = false;
        let streamErr = "";
        let head = "";
        const filter = cfg.thoughts ? thoughtFilter() : null;
        read: for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = dec.decode(value, { stream: true });
          if (head.length < 300) head += chunk;
          buf += chunk;
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            const l = line.trim();
            if (!l.startsWith("data:")) continue;
            const payload = l.slice(5).trim();
            if (payload === "[DONE]") break read;
            let j: { error?: { message?: string } | string; choices?: { delta?: { content?: string } }[] };
            try {
              j = JSON.parse(payload);
            } catch {
              continue; // неполная строка — пропускаем
            }
            if (j.error) streamErr = (typeof j.error === "string" ? j.error : j.error.message ?? "error").slice(0, 160);
            const raw = j.choices?.[0]?.delta?.content;
            const delta = raw && filter ? filter.feed(raw) : raw;
            if (delta) {
              got = true;
              yield delta;
            }
          }
        }
        reader.cancel().catch(() => {});
        const tail = filter?.flush();
        if (tail) {
          got = true;
          yield tail;
        }
        if (got) return;
        // Не поток, а обычный JSON (провайдер проигнорировал stream) — берём текст из него.
        if (!head.includes("data:")) {
          try {
            const j = JSON.parse(head + buf);
            const full = j.choices?.[0]?.message?.content;
            const text = typeof full === "string" && cfg.thoughts ? stripThoughts(full) : full;
            if (typeof text === "string" && text.trim()) {
              yield text;
              return;
            }
          } catch {
            /* не JSON */
          }
        }
        // Поток закрылся без текста (лимит, фильтр, ошибка внутри потока) — это сбой, пробуем следующую модель.
        const where = res.redirected ? ` → ${new URL(res.url).host}${new URL(res.url).pathname}` : "";
        errors.push(`${model}: пустой ответ (${streamErr || head.replace(/\s+/g, " ").slice(0, 220) || "нет данных"}; HTTP ${res.status} ${res.headers.get("content-type") ?? ""}${where})`);
      }
      throw new Error(`[${cfg.name}] все модели недоступны: ${errors.join("; ")}`);
    },
  };
}

// ───────────── Claude ─────────────

function anthropicProvider(): LLM {
  const client = new Anthropic();
  const model = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
  // Отказ по политике безопасности → сервер повторит запрос на модели-замене.
  const fallback = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };
  return {
    name: "anthropic",
    async json({ system, user, schema, tier, maxTokens = 4000, images }) {
      const content = images?.length
        ? [...images.map((i) => ({ type: "image" as const, source: { type: "base64" as const, media_type: i.mime, data: i.data } })), { type: "text" as const, text: user }]
        : user;
      const res = await client.beta.messages.parse({
        model, max_tokens: maxTokens, ...fallback,
        output_config: { effort: tier === "smart" ? "medium" : "low", format: betaZodOutputFormat(schema) },
        system, messages: [{ role: "user", content }],
      });
      if (res.stop_reason === "refusal" || res.parsed_output == null) throw new Error("anthropic: no output");
      return res.parsed_output as z.infer<typeof schema>;
    },
    async *stream({ system, messages, tier, maxTokens = 8000 }) {
      const stream = client.beta.messages.stream({
        model, max_tokens: maxTokens, ...fallback,
        output_config: { effort: tier === "smart" ? "medium" : "low" },
        system, messages,
      });
      for await (const ev of stream) {
        if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
      }
      const final = await stream.finalMessage();
      if (final.stop_reason === "refusal") yield "\n\nНе могу ответить на этот вопрос.";
    },
  };
}

// ───────────── Цепочка: основной + запасные ─────────────

/** Пробует провайдеров по очереди. Стрим переключается, только если ещё ничего не успел отдать. */
/** Провайдер только что не ответил (перегрузка, лимит) — минуту ставим его в конец очереди, чтобы не ждать снова. */
const cooldown = new Map<string, number>();
const COOLDOWN_MS = 60_000;
/** Ключ не принят или нужна оплата (401/402/403) — это не пройдёт за минуту: 6 часов в конце очереди. */
const pause = (e: unknown) => (/HTTP 40[123]\b/.test((e as Error).message) ? 6 * 3_600_000 : COOLDOWN_MS);
const ordered = (list: LLM[]) => {
  const now = Date.now();
  return [...list].sort((a, b) => Number((cooldown.get(a.name) ?? 0) > now) - Number((cooldown.get(b.name) ?? 0) > now));
};

export function chain(input: LLM[], primaryBudgetMs = 30_000): LLM {
  if (input.length === 1) return input[0];
  return {
    name: input.map((l) => l.name).join(" → "),
    vision: input.some((l) => l.vision !== false),
    async json(o) {
      const end = Date.now() + 55_000;
      const errors: string[] = [];
      const list = ordered(input);
      const usable = o.images?.length ? list.filter((l) => l.vision !== false) : list;
      for (const [i, l] of usable.entries()) {
        // Основному — не весь лимит функции: запасным тоже нужно время.
        const deadlineAt = i === 0 && usable.length > 1 ? Math.min(end, Date.now() + primaryBudgetMs) : end;
        if (deadlineAt - Date.now() < 3_000) break;
        try {
          const r = await l.json({ ...o, deadlineAt });
          cooldown.delete(l.name);
          return r;
        } catch (e) {
          cooldown.set(l.name, Date.now() + pause(e));
          errors.push(`${l.name}: ${(e as Error).message.slice(0, 160)}`);
        }
      }
      throw new Error(`все провайдеры недоступны: ${errors.join(" | ")}`);
    },
    async *stream(o) {
      const end = Date.now() + 55_000;
      const errors: string[] = [];
      const list = ordered(input);
      for (const [i, l] of list.entries()) {
        const deadlineAt = i === 0 ? Math.min(end, Date.now() + primaryBudgetMs) : end;
        if (deadlineAt - Date.now() < 3_000) break;
        let started = false;
        try {
          for await (const t of l.stream({ ...o, deadlineAt })) {
            if (!t) continue;
            started = true;
            yield t;
          }
          if (!started) throw new Error("пустой ответ");
          cooldown.delete(l.name);
          return;
        } catch (e) {
          if (started) throw e; // часть ответа уже у ученика — не начинаем заново у другого провайдера
          cooldown.set(l.name, Date.now() + pause(e));
          errors.push(`${l.name}: ${(e as Error).message.slice(0, 160)}`);
        }
      }
      throw new Error(`все провайдеры недоступны: ${errors.join(" | ")}`);
    },
  };
}

// ───────────── Выбор провайдера ─────────────

let cached: LLM | null | undefined;

/** Бесплатные OpenAI-совместимые тарифы. Модели можно заменить переменными <ИМЯ>_MODELS / <ИМЯ>_MODELS_VISION. */
const PRESETS: Record<string, { env: string; baseUrl: string; fast: string[]; smart: string[]; vision: string[] }> = {
  groq: { env: "GROQ_API_KEY", baseUrl: "https://api.groq.com/openai/v1", fast: ["openai/gpt-oss-120b", "meta-llama/llama-4-scout-17b-16e-instruct", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"], smart: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "meta-llama/llama-4-scout-17b-16e-instruct"], vision: ["meta-llama/llama-4-scout-17b-16e-instruct"] },
  mistral: { env: "MISTRAL_API_KEY", baseUrl: "https://api.mistral.ai/v1", fast: ["mistral-small-latest"], smart: ["mistral-medium-latest", "mistral-small-latest"], vision: ["mistral-small-latest"] },
  cerebras: { env: "CEREBRAS_API_KEY", baseUrl: "https://api.cerebras.ai/v1", fast: ["gpt-oss-120b"], smart: ["gpt-oss-120b"], vision: [] },
  openrouter: { env: "OPENROUTER_API_KEY", baseUrl: "https://openrouter.ai/api/v1", fast: ["openai/gpt-oss-120b:free", "meta-llama/llama-3.3-70b-instruct:free"], smart: ["openai/gpt-oss-120b:free"], vision: [] },
  // GitHub Models — бесплатно с личным токеном GitHub (scope models:read), лимиты на день.
  github: { env: "GITHUB_MODELS_TOKEN", baseUrl: "https://models.github.ai/inference", fast: ["openai/gpt-4.1-mini", "openai/gpt-4.1-nano"], smart: ["openai/gpt-4.1", "openai/gpt-4.1-mini"], vision: ["openai/gpt-4.1-mini"] },
  sambanova: { env: "SAMBANOVA_API_KEY", baseUrl: "https://api.sambanova.ai/v1", fast: ["Meta-Llama-3.3-70B-Instruct"], smart: ["Meta-Llama-3.3-70B-Instruct"], vision: [] },
};

/** Какие провайдеры настроены (имена, без ключей) — для админки. */
export function providerNames(): string[] {
  const out: string[] = [];
  if (process.env.GEMINI_API_KEY) out.push("gemini", "gemma");
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) out.push("anthropic");
  if (process.env.OPENAI_COMPAT_API_KEY && process.env.OPENAI_COMPAT_BASE_URL) out.push("compat");
  for (const [name, pre] of Object.entries(PRESETS)) if (process.env[pre.env]) out.push(name);
  return out;
}

/** Один провайдер отдельно (проверка из админки). */
export function providerByName(name: string): LLM | null {
  return makeProvider(name);
}

function makeProvider(name: string): LLM | null {
  const gemini = process.env.GEMINI_API_KEY;
  const compat = process.env.OPENAI_COMPAT_API_KEY && process.env.OPENAI_COMPAT_BASE_URL;
  const claude = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN;
  if (name === "gemini" && gemini) {
    return compatProvider({
      name: "gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      key: gemini,
      models: {
        fast: list(process.env.GEMINI_MODELS_FAST, ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash"]),
        smart: list(process.env.GEMINI_MODELS_SMART, ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-flash-lite-latest"]),
      },
    });
  }
  if (name === "gemma" && gemini) {
    return compatProvider({
      name: "gemma",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      key: gemini,
      models: {
        fast: list(process.env.GEMMA_MODELS, ["gemma-4-26b-a4b-it", "gemma-4-31b-it"]),
        smart: list(process.env.GEMMA_MODELS, ["gemma-4-31b-it", "gemma-4-26b-a4b-it"]),
      },
      visionModels: [],
      thoughts: true,
    });
  }
  const pre = PRESETS[name];
  if (pre && process.env[pre.env]) {
    const up = name.toUpperCase();
    const models = list(process.env[`${up}_MODELS`], []);
    return compatProvider({
      name,
      baseUrl: pre.baseUrl,
      key: process.env[pre.env]!,
      models: { fast: models.length ? models : pre.fast, smart: models.length ? models : pre.smart },
      visionModels: list(process.env[`${up}_MODELS_VISION`], pre.vision),
      ...(name === "openrouter" ? { extraHeaders: { "x-title": "UniHelper" } } : name === "github" ? { extraHeaders: { "x-github-api-version": "2022-11-28" } } : {}),
    });
  }
  if (name === "compat" && compat) {
    const models = list(process.env.OPENAI_COMPAT_MODELS, []);
    if (!models.length) return null;
    return compatProvider({
      name: "compat",
      baseUrl: process.env.OPENAI_COMPAT_BASE_URL!.replace(/\/$/, ""),
      key: process.env.OPENAI_COMPAT_API_KEY!,
      models: { fast: models, smart: models },
    });
  }
  if (name === "anthropic" && claude) return anthropicProvider();
  return null;
}

export function llm(): LLM | null {
  if (cached !== undefined) return cached;
  const want = process.env.AI_PROVIDER;
  const order = ["gemini", "anthropic", "compat", "groq", "mistral", "cerebras", "github", "sambanova", "openrouter"];
  const primary = want ? makeProvider(want) : order.map(makeProvider).find(Boolean) ?? null;
  if (!primary) return (cached = null);
  const fallbackOrder = list(process.env.AI_FALLBACKS, ["groq", "gemma", "mistral", "cerebras", "github", "sambanova", "openrouter", "compat", "gemini", "anthropic"]);
  const fallbacks = fallbackOrder.filter((n) => n !== primary.name).map(makeProvider).filter((x): x is LLM => Boolean(x));
  cached = chain([primary, ...fallbacks]);
  return cached;
}

// ── Речь → текст (IELTS Speaking) ──
// Groq Whisper (бесплатный тариф): текст, длительность, уверенность и паузы по отрезкам. Запасной путь — Gemini
// (аудио во входе модели). Аудио передаётся только сервису распознавания и нигде не сохраняется.

export interface Transcript { text: string; durationSec: number | null; confidence: number | null; longPauses: number | null; provider: string }

export const sttAvailable = () => Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY);

// Подсказка для Whisper: с ней он не вычищает «um», «uh» и повторы — они важны для оценки беглости.
const STT_PROMPT = "Umm, let me think... uh, well, I, I mean, like, it's, hmm, it's quite interesting.";

/** Распознавание вопроса голосом (Юни): любой язык ученика (ru/uz/en), без подсказки про IELTS. */
export type SttMode = "ielts" | "free";

async function groqWhisper(audio: { bytes: Uint8Array; mime: string; name: string }, strict = false, mode: SttMode = "ielts"): Promise<Transcript> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio.bytes)], { type: audio.mime }), audio.name);
  form.append("model", process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  if (mode === "ielts") form.append("language", "en");
  form.append("temperature", "0");
  // Строгий режим (чтение вслух): без подсказки, чтобы модель меньше «додумывала» правильные слова.
  if (!strict && mode === "ielts") form.append("prompt", STT_PROMPT);
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST", headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: form, signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`groq stt ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const j = (await res.json()) as { text?: string; duration?: number; segments?: { start: number; end: number; avg_logprob?: number; no_speech_prob?: number }[] };
  const segs = (j.segments ?? []).filter((s) => (s.no_speech_prob ?? 0) < 0.8);
  const total = segs.reduce((a, s) => a + Math.max(0, s.end - s.start), 0);
  const confidence = total > 0 ? segs.reduce((a, s) => a + Math.exp(s.avg_logprob ?? -1) * Math.max(0, s.end - s.start), 0) / total : null;
  let longPauses = 0;
  for (let i = 1; i < segs.length; i++) if (segs[i].start - segs[i - 1].end > 2) longPauses++;
  return { text: (j.text ?? "").trim(), durationSec: j.duration ?? null, confidence: confidence === null ? null : Math.round(confidence * 100) / 100, longPauses, provider: "groq" };
}

const STT_STRICT = "Transcribe exactly what the speaker says, word by word, as it sounds. The speaker is a language learner reading a text: if a word is mispronounced so that it sounds like a different word or a non-word (for example 'tree' instead of 'three', 'wery' instead of 'very'), write what you actually hear. Never correct the speaker and never complete the text from memory. Output only the transcript.";

async function geminiStt(audio: { bytes: Uint8Array; mime: string }, strict = false, mode: SttMode = "ielts"): Promise<Transcript> {
  // OpenAI-совместимый endpoint Gemini (как у остальных вызовов): аудио — частью сообщения (input_audio).
  const models = list(process.env.GEMINI_STT_MODELS, ["gemini-3.5-flash", "gemini-flash-latest", "gemini-3.5-flash-lite"]);
  const format = audio.mime.includes("wav") ? "wav" : audio.mime.includes("mpeg") ? "mp3" : audio.mime.split("/")[1];
  let last = "";
  for (const model of models) {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GEMINI_API_KEY}` },
      body: JSON.stringify({
        model, temperature: 0,
        messages: [{ role: "user", content: [
          { type: "text", text: mode === "free" ? "Transcribe this speech verbatim in the language it is spoken in (usually Russian, Uzbek or English; Uzbek — in Latin script). Output only the transcript. If there is no speech, output nothing." : strict ? STT_STRICT : "Transcribe this English speech verbatim. Keep filler words (um, uh, er), repetitions and self-corrections exactly as spoken. Do not correct grammar or add words. Output only the transcript. If there is no speech, output nothing." },
          { type: "input_audio", input_audio: { data: Buffer.from(audio.bytes).toString("base64"), format } },
        ] }],
      }),
      signal: AbortSignal.timeout(40_000),
    });
    if (!res.ok) {
      last = `gemini stt ${model} ${res.status}`;
      continue;
    }
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = (j.choices?.[0]?.message?.content ?? "").trim();
    return { text, durationSec: null, confidence: null, longPauses: null, provider: `gemini:${model}` };
  }
  throw new Error(last || "gemini stt failed");
}

/** Распознать речь: сначала Groq Whisper, при ошибке — Gemini. strict — для чтения вслух (без исправлений). */
export async function transcribe(audio: { bytes: Uint8Array; mime: string; name: string }, strict = false, mode: SttMode = "ielts"): Promise<Transcript> {
  const errors: string[] = [];
  if (process.env.GROQ_API_KEY) {
    try {
      return await groqWhisper(audio, strict, mode);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  if (process.env.GEMINI_API_KEY) {
    try {
      return await geminiStt(audio, strict, mode);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  throw new Error(errors.join("; ") || "no stt provider");
}

/** ИИ слушает запись (Gemini, аудио во входе) и отвечает JSON по схеме. null — нет ключа Gemini. */
export async function listenJson<T>(o: { audio: { bytes: Uint8Array; mime: string }; system: string; user: string; schema: z.ZodType<T>; timeoutMs?: number }): Promise<T | null> {
  if (!process.env.GEMINI_API_KEY) return null;
  const models = list(process.env.GEMINI_AUDIO_MODELS, ["gemini-3.5-flash", "gemini-flash-latest", "gemini-3.5-flash-lite"]);
  const format = o.audio.mime.includes("wav") ? "wav" : o.audio.mime.includes("mpeg") ? "mp3" : o.audio.mime.split("/")[1];
  const sys = `${o.system}\n\nОтвечай ТОЛЬКО валидным JSON без пояснений и без markdown, строго по этой JSON Schema:\n${JSON.stringify(z.toJSONSchema(o.schema))}`;
  let last = "";
  for (const model of models) {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GEMINI_API_KEY}` },
      body: JSON.stringify({
        model, temperature: 0, response_format: { type: "json_object" },
        messages: [{ role: "system", content: sys }, { role: "user", content: [{ type: "text", text: o.user }, { type: "input_audio", input_audio: { data: Buffer.from(o.audio.bytes).toString("base64"), format } }] }],
      }),
      signal: AbortSignal.timeout(o.timeoutMs ?? 45_000),
    }).catch((e) => ({ ok: false, status: 0, statusText: (e as Error).message }) as Response);
    if (!res.ok) {
      last = `listen ${model} ${res.status}`;
      if (res.status === 429) await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = (j.choices?.[0]?.message?.content ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    const parsed = o.schema.safeParse(JSON.parse(text));
    if (parsed.success) return parsed.data;
    last = `listen ${model}: схема не совпала`;
  }
  throw new Error(last || "listen failed");
}

/** Для чтения вслух: все доступные распознаватели параллельно (строгий режим). У каждого свои «исправления» —
 *  ошибки, услышанные хотя бы одним, объединяются в коде. Неудачные пропускаются. */
export async function transcribeAll(audio: { bytes: Uint8Array; mime: string; name: string }): Promise<Transcript[]> {
  const jobs: Promise<Transcript>[] = [];
  if (process.env.GROQ_API_KEY) jobs.push(groqWhisper(audio, true));
  if (process.env.GEMINI_API_KEY) jobs.push(geminiStt(audio, true));
  const res = await Promise.allSettled(jobs);
  return res.filter((r): r is PromiseFulfilledResult<Transcript> => r.status === "fulfilled").map((r) => r.value);
}

// ── Текст → речь (IELTS Listening: сборщик scripts/listening/build.mts) ──
// Gemini TTS (бесплатный ключ Google AI Studio): до двух говорящих в одном запросе, у каждого свой голос; Interactions
// API (gemini-3.8-flash-tts и др.), запасной путь — старый generateContent (gemini-2.5-flash-preview-tts). Запасной
// провайдер — Groq (Orpheus, по реплике). Ответ — WAV, 16 бит моно. При 429 — пауза по Retry-After / retryDelay и повтор;
// дневной лимит исчерпан — ошибка TtsQuotaError (сборщик сохраняет прогресс и продолжит в следующий запуск).

export type TtsGender = "f" | "m";
export interface TtsVoice { speaker: string; gender: TtsGender; accent: string; voice?: string }
export interface TtsTurn { speaker: string; text: string; style?: string }
export interface TtsAudio { pcm: Int16Array; sampleRate: number; provider: string }
export class TtsQuotaError extends Error {}

export const ttsAvailable = () => Boolean(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);

/** Готовые голоса Gemini по полу (женские / мужские) — названия из документации Google AI Studio. */
export const GEMINI_VOICES: Record<TtsGender, string[]> = {
  f: ["Kore", "Leda", "Aoede", "Callirrhoe", "Autonoe", "Despina", "Erinome", "Laomedeia", "Achernar", "Gacrux", "Pulcherrima", "Vindemiatrix", "Sulafat", "Zephyr"],
  m: ["Puck", "Charon", "Fenrir", "Orus", "Enceladus", "Iapetus", "Umbriel", "Algieba", "Algenib", "Rasalgethi", "Alnilam", "Schedar", "Achird", "Zubenelgenubi", "Sadachbia", "Sadaltager"],
};
const GROQ_VOICES: Record<TtsGender, string[]> = {
  f: list(process.env.GROQ_TTS_VOICES_F, ["hannah", "diana", "autumn"]),
  m: list(process.env.GROQ_TTS_VOICES_M, ["daniel", "austin", "troy"]),
};

/** WAV (RIFF, PCM 16 бит) → отсчёты моно и частота. Стерео сводится в моно. */
export function decodeWav(bytes: Uint8Array): { pcm: Int16Array; sampleRate: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.slice(0, 4)) !== "RIFF") throw new Error("not a wav");
  let off = 12, rate = 24000, channels = 1, bits = 16;
  while (off + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.slice(off, off + 4));
    const size = v.getUint32(off + 4, true);
    if (id === "fmt ") {
      channels = v.getUint16(off + 10, true);
      rate = v.getUint32(off + 12, true);
      bits = v.getUint16(off + 22, true);
    }
    if (id === "data") {
      if (bits !== 16) throw new Error(`wav ${bits} bit`);
      const end = Math.min(bytes.length, off + 8 + (size || bytes.length));
      const n = Math.floor((end - off - 8) / 2 / channels);
      const pcm = new Int16Array(n);
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let c = 0; c < channels; c++) sum += v.getInt16(off + 8 + (i * channels + c) * 2, true);
        pcm[i] = Math.round(sum / channels);
      }
      return { pcm, sampleRate: rate };
    }
    off += 8 + size + (size % 2);
  }
  throw new Error("wav without data");
}

/** Отсчёты моно 16 бит → WAV. */
export function encodeWav(pcm: Int16Array, sampleRate: number): Uint8Array {
  const out = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(out.buffer);
  const w = (o: number, s: string) => [...s].forEach((ch, i) => (out[o + i] = ch.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, pcm[i], true);
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Сколько ждать после 429: Retry-After или retryDelay из ответа Google; дневной лимит — TtsQuotaError. */
async function waitFor429(res: Response, attempt: number): Promise<void> {
  const body = await res.text().catch(() => "");
  if (/per.?day|daily|PerDay/i.test(body)) throw new TtsQuotaError(`дневной лимит TTS: ${body.slice(0, 200)}`);
  const ra = Number(res.headers.get("retry-after"));
  const rd = body.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/);
  const sec = Number.isFinite(ra) && ra > 0 ? ra : rd ? Number(rd[1]) : Math.min(120, 8 * 2 ** attempt);
  await sleep(Math.ceil(sec * 1000) + 500);
}

/** Gemini TTS, Interactions API: один или два говорящих в одном запросе. */
async function geminiInteractions(model: string, turns: TtsTurn[], voices: TtsVoice[]): Promise<Response> {
  const speakers = [...new Set(turns.map((t) => t.speaker))];
  const voiceOf = (s: string) => voices.find((v) => v.speaker === s)?.voice ?? GEMINI_VOICES.f[0];
  const config = speakers.length > 1 ? { speakers: speakers.map((s) => ({ speaker: s, voice: voiceOf(s) })) } : [{ voice: voiceOf(speakers[0]) }];
  return fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      model,
      input: [{ type: "user_input", content: turns.map((t) => ({ type: "text", text: t.text, annotations: [{ type: "speech_metadata", ...(speakers.length > 1 ? { speaker: t.speaker } : {}), ...(t.style ? { style: t.style } : {}) }] })) }],
      response_format: { type: "audio" },
      generation_config: { speech_config: config },
    }),
    signal: AbortSignal.timeout(180_000),
  });
}

/** Gemini TTS, старый путь generateContent (модели *-preview-tts): ответ — PCM 24 кГц без заголовка. */
async function geminiGenerate(model: string, turns: TtsTurn[], voices: TtsVoice[]): Promise<Response> {
  const speakers = [...new Set(turns.map((t) => t.speaker))];
  const voiceOf = (s: string) => voices.find((v) => v.speaker === s)?.voice ?? GEMINI_VOICES.f[0];
  const style = turns.find((t) => t.style)?.style;
  const text = speakers.length > 1 ? turns.map((t) => `${t.speaker}: ${t.text}`).join("\n") : turns.map((t) => t.text).join(" ");
  const speechConfig = speakers.length > 1
    ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: speakers.map((s) => ({ speaker: s, voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceOf(s) } } })) } }
    : { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceOf(speakers[0]) } } };
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${style ? `Read aloud in a ${style} way.\n` : ""}${speakers.length > 1 ? `TTS the following conversation between ${speakers.join(" and ")}:\n` : ""}${text}` }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig },
    }),
    signal: AbortSignal.timeout(180_000),
  });
}

async function geminiTts(turns: TtsTurn[], voices: TtsVoice[]): Promise<TtsAudio> {
  const models = list(process.env.GEMINI_TTS_MODELS, ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"]);
  let last = "";
  for (const model of models) {
    const legacy = /preview-tts$|^gemini-2\./.test(model);
    for (let attempt = 0; attempt < 6; attempt++) {
      const res = await (legacy ? geminiGenerate : geminiInteractions)(model, turns, voices).catch((e) => ({ ok: false, status: 0, text: async () => (e as Error).message, headers: new Headers() }) as Response);
      if (res.status === 429) {
        await waitFor429(res, attempt);
        continue;
      }
      if (res.status >= 500 || res.status === 0) {
        last = `gemini tts ${model} ${res.status}`;
        await sleep(3000 * (attempt + 1));
        continue;
      }
      if (!res.ok) {
        last = `gemini tts ${model} ${res.status}: ${(await res.text()).slice(0, 200)}`;
        break; // модель недоступна или запрос не подошёл — следующая модель
      }
      const j = (await res.json()) as {
        steps?: { type?: string; content?: { type?: string; data?: string; mime_type?: string }[] }[];
        outputs?: { type?: string; data?: string }[];
        candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[];
      };
      const fromSteps = j.steps?.flatMap((s) => s.content ?? []).find((c) => c.type === "audio" && c.data)?.data ?? j.outputs?.find((o) => o.type === "audio" && o.data)?.data;
      const inline = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      const b64 = fromSteps ?? inline?.data;
      if (!b64) {
        last = `gemini tts ${model}: в ответе нет аудио`;
        break;
      }
      const bytes = new Uint8Array(Buffer.from(b64, "base64"));
      if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF") return { ...decodeWav(bytes), provider: `gemini:${model}` };
      // Без заголовка: PCM 16 бит, частота — из mimeType («audio/L16;codec=pcm;rate=24000»), по умолчанию 24 кГц.
      const rate = Number(inline?.mimeType?.match(/rate=(\d+)/)?.[1] ?? 24000);
      return { pcm: new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + (bytes.byteLength & ~1))), sampleRate: rate, provider: `gemini:${model}` };
    }
  }
  throw new Error(last || "gemini tts failed");
}

/** Groq (Orpheus): по одной реплике, длинную — по предложениям (не больше ~200 символов на запрос). */
async function groqTts(turns: TtsTurn[], voices: TtsVoice[]): Promise<TtsAudio> {
  const model = process.env.GROQ_TTS_MODEL || "canopylabs/orpheus-v1-english";
  const parts: Int16Array[] = [];
  let rate = 24000;
  for (const t of turns) {
    const v = voices.find((x) => x.speaker === t.speaker);
    const voice = v?.voice && !GEMINI_VOICES.f.includes(v.voice) && !GEMINI_VOICES.m.includes(v.voice) ? v.voice : GROQ_VOICES[v?.gender ?? "f"][0];
    const chunks = t.text.match(/[^.!?]+[.!?]*\s*/g)?.reduce<string[]>((acc, s) => {
      if (acc.length && (acc[acc.length - 1] + s).length <= 200) acc[acc.length - 1] += s;
      else acc.push(s);
      return acc;
    }, []) ?? [t.text];
    for (const chunk of chunks) {
      for (let attempt = 0; ; attempt++) {
        const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
          body: JSON.stringify({ model, voice, input: chunk.trim(), response_format: "wav" }),
          signal: AbortSignal.timeout(60_000),
        });
        if (res.status === 429 && attempt < 6) {
          await waitFor429(res, attempt);
          continue;
        }
        if (!res.ok) throw new Error(`groq tts ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const wav = decodeWav(new Uint8Array(await res.arrayBuffer()));
        rate = wav.sampleRate;
        parts.push(wav.pcm, new Int16Array(Math.round(rate * 0.25)));
        break;
      }
    }
  }
  const pcm = new Int16Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { pcm.set(p, o); o += p.length; }
  return { pcm, sampleRate: rate, provider: `groq:${model}` };
}

/**
 * Озвучить реплики (не больше двух говорящих за вызов — так умеет Gemini). Сначала Gemini, при ошибке (кроме
 * исчерпанного дневного лимита) — Groq. provider — принудительно один провайдер.
 */
export async function speak(o: { turns: TtsTurn[]; voices: TtsVoice[]; provider?: "gemini" | "groq" }): Promise<TtsAudio> {
  if (new Set(o.turns.map((t) => t.speaker)).size > 2) throw new Error("speak: не больше двух говорящих за вызов");
  const errors: string[] = [];
  const order = o.provider ? [o.provider] : (["gemini", "groq"] as const);
  for (const p of order) {
    if (p === "gemini" && process.env.GEMINI_API_KEY) {
      try {
        return await geminiTts(o.turns, o.voices);
      } catch (e) {
        if (e instanceof TtsQuotaError && !process.env.GROQ_API_KEY) throw e;
        errors.push((e as Error).message);
      }
    }
    if (p === "groq" && process.env.GROQ_API_KEY) {
      try {
        return await groqTts(o.turns, o.voices);
      } catch (e) {
        errors.push((e as Error).message);
      }
    }
  }
  if (errors.some((e) => /лимит/.test(e))) throw new TtsQuotaError(errors.join("; "));
  throw new Error(errors.join("; ") || "no tts provider");
}

/** Голоса библиотеки Gemini с акцентом (Extended Voice Library, GET /v1beta/voices); [] — недоступно. */
export async function geminiVoiceLibrary(): Promise<{ id: string; gender: TtsGender | null; accent: string; language: string }[]> {
  if (!process.env.GEMINI_API_KEY) return [];
  const out: { id: string; gender: TtsGender | null; accent: string; language: string }[] = [];
  let token = "";
  for (let page = 0; page < 20; page++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/voices?pageSize=200${token ? `&pageToken=${token}` : ""}`, {
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    if (!res?.ok) break;
    const j = (await res.json()) as { voices?: { id?: string; name?: string; gender?: string; accent?: string; language_code?: string; languageCode?: string }[]; next_page_token?: string; nextPageToken?: string };
    for (const v of j.voices ?? []) {
      const id = v.id ?? v.name;
      if (!id) continue;
      const g = (v.gender ?? "").toLowerCase();
      out.push({ id, gender: g.startsWith("f") ? "f" : g.startsWith("m") ? "m" : null, accent: (v.accent ?? "").toLowerCase(), language: v.language_code ?? v.languageCode ?? "" });
    }
    token = j.next_page_token ?? j.nextPageToken ?? "";
    if (!token) break;
  }
  return out;
}
