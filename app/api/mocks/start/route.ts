import { randomUUID, randomInt } from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import cfg from "@/config/mocks.json";
import { recordStart } from "@/lib/mocks/attemptStore";
import { PASSAGES } from "@/lib/mocks/bank/ieltsReading";
import { buildProcReadingTest } from "@/lib/mocks/bank/readingProc";
import { pickWritingIds, writingTasks } from "@/lib/mocks/bank/ieltsWriting";
import { isMobileUA } from "@/lib/mocks/device";
import { buildReadingTest, buildSatModule1, buildSatTopic, getQuestion, readingPart, toPublic } from "@/lib/mocks/engine";
import { isPartial, parseScope, scopeMinutes, TOPIC_QUESTIONS } from "@/lib/mocks/scope";
import type { Question } from "@/lib/mocks/types";
import { sign, type AttemptState } from "@/lib/mocks/token";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { freshPoolCount, growPoolStep, pickPoolTest } from "@/lib/server/readingPool";
import { audioUrl, pickListeningTest } from "@/lib/server/listeningPool";
import { buildProcListeningTest } from "@/lib/mocks/bank/listeningProc";
import { FINAL_CHECK_SEC, listeningSeconds, publicPart, type ListeningPayload } from "@/lib/mocks/listening";
import { limitsForRequest } from "@/lib/server/plan";
import { getUser } from "@/lib/server/auth";
import { consumeUnlock } from "@/lib/server/coins";

const body = z.object({
  exam: z.enum(["sat", "ielts"]),
  section: z.enum(["math", "rw", "reading", "writing", "listening"]),
  mode: z.enum(["light", "hard"]),
  seen: z.array(z.string().max(40)).max(3000).optional(),
  device: z.object({ telegram: z.boolean(), coarse: z.boolean(), app: z.boolean().optional() }).optional(),
  profileId: z.string().max(64).nullish(),
  /** Часть мока: один модуль, тема, пассаж или задание (см. lib/mocks/scope.ts). */
  scope: z.object({ part: z.string().max(20).nullish(), topic: z.string().max(60).nullish(), n: z.union([z.number(), z.string().max(2)]).nullish() }).nullish(),
  /** Полный мок (SAT: RW + Math, IELTS: L + R + W): общий ID попыток секций (lib/mocks/fullMock.ts). */
  full: z.string().uuid().nullish(),
});

const rand = () => randomInt(0, 1_000_000) / 1_000_000;

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":mockstart", 60).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { exam, section, mode, seen, device, profileId } = parsed.data;
  if ((exam === "sat") !== (section === "math" || section === "rw")) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const scope = parseScope(exam, section, parsed.data.scope ?? {});
  // Часть мока — тренировка: только лёгкий режим.
  if (isPartial(scope) && mode === "hard") return NextResponse.json({ error: "partial_light_only" }, { status: 400 });

  // Тариф: хард-режим и IELTS Writing — в Pro.
  // Приложение для телефона ходит без cookie тарифа — для него тариф берём из аккаунта.
  const limits = await limitsForRequest(req, req.headers.get("authorization") ? (await getUser(req).catch(() => null))?.id : null);
  // Без Pro — можно открыть за UniCoins (купленное открытие тратится здесь).
  // Writing без Pro — тренировка: без оценки ИИ (её решает /api/mocks/writing), хард-режим — по общим правилам ниже.

  // Хард-режим: только браузер на компьютере, вне Telegram (на телефоне уведомления дают ложные срабатывания).
  // Хард: компьютер вне Telegram или приложение UniHelper — там свой «полный экран»: выход из приложения прерывает
  // попытку (lib/mocks/hardApp.ts). Мобильный браузер и Telegram — только лёгкий режим.
  const nativeApp = device?.app === true && req.headers.get("x-uh-app") === "1";
  if (mode === "hard" && !nativeApp && (isMobileUA(req.headers.get("user-agent") ?? "") || device?.telegram || device?.coarse)) {
    return NextResponse.json({ error: "hard_desktop_only" }, { status: 403 });
  }
  // Listening в хард-режиме — только тест с записью. Проверяем до того, как тратить открытие за UniCoins:
  // без записи попытка не начнётся, и купленное открытие не должно сгореть.
  const listeningPool = section === "listening" ? await pickListeningTest(new Set(seen ?? [])).catch(() => null) : null;
  if (section === "listening" && mode === "hard" && !listeningPool) return NextResponse.json({ error: "listening_audio_missing" }, { status: 409 });
  if (mode === "hard" && !limits.hardMode && !(await consumeUnlock(req, "hard_mock"))) {
    return NextResponse.json({ error: "pro_required", coins: "hard_mock" }, { status: 402 });
  }

  const now = Date.now();
  let qids: string[] = [];
  let minutes: number;
  let totalModules = 1;
  let passages = section === "reading" ? PASSAGES : undefined;
  let listening: ListeningPayload | undefined;
  let seconds: number | null = null;
  if (exam === "sat") {
    const spec = cfg.sat[section as "math" | "rw"];
    if (scope.kind === "topic") {
      qids = buildSatTopic(section as "math" | "rw", scope.topic, TOPIC_QUESTIONS, new Set(seen ?? []), rand);
      minutes = scopeMinutes(section, scope, qids.length, { minutes: spec.minutesPerModule, questions: spec.questionsPerModule });
    } else {
      qids = buildSatModule1(section as "math" | "rw", new Set(seen ?? []), rand);
      minutes = spec.minutesPerModule;
      totalModules = scope.kind === "module" ? 1 : spec.modules;
    }
  } else if (section === "reading" && scope.kind === "topic") {
    // Тип вопросов: из нового процедурного теста, а если там такого типа мало — из банка.
    const proc = buildProcReadingTest(rand);
    const fromProc = readingPart(proc.questions, proc.passages, { skill: scope.topic });
    const bankQs = buildReadingTest(rand).map((id) => getQuestion(id)).filter((q): q is Question => Boolean(q));
    const fromBank = readingPart(bankQs, PASSAGES, { skill: scope.topic });
    const part = fromProc.qids.length >= 6 ? fromProc : fromBank.qids.length ? fromBank : fromProc;
    qids = part.qids;
    passages = part.passages;
    minutes = scopeMinutes(section, scope, qids.length, { minutes: cfg.ielts.reading.minutes, questions: 40 });
  } else if (section === "reading") {
    // Сначала — новый тест из пула (ИИ + проверка), которого ученик ещё не видел; иначе — тест из банка.
    const pool = await pickPoolTest(new Set(seen ?? [])).catch(() => null);
    const seenSet = new Set(seen ?? []);
    // Пул почти исчерпан для этого ученика — в фоне делаем ещё один шаг генерации нового теста.
    if ((await freshPoolCount(seenSet).catch(() => 0)) <= 2) after(() => growPoolStep().then((r) => console.log("[reading-pool]", r)).catch(() => {}));
    if (pool) {
      qids = pool.questions.map((q) => q.id);
      passages = pool.passages;
    } else if ([...seenSet].some((id) => /^r\d\d/.test(id))) {
      // Готовый тест уже был, невиденных в пуле нет — новый процедурный тест (тексты и вопросы по сиду).
      const t = buildProcReadingTest(rand);
      qids = t.questions.map((q) => q.id);
      passages = t.passages;
    } else qids = buildReadingTest(rand);
    minutes = cfg.ielts.reading.minutes;
    if (scope.kind === "passage") {
      // Один пассаж из того же теста: его текст и его вопросы.
      const qs = pool ? pool.questions : qids.map((id) => getQuestion(id)).filter((q): q is Question => Boolean(q));
      const part = readingPart(qs, passages ?? PASSAGES, { n: scope.n });
      qids = part.qids;
      passages = part.passages;
      minutes = scopeMinutes(section, scope, qids.length, { minutes, questions: 40 });
    }
  } else if (section === "listening") {
    // Тест с записью из пула (scripts/listening/build.mts), которого ученик ещё не слышал. Нет — процедурный тест,
    // его озвучивает браузер: только лёгкий режим (в хард-режиме нужна настоящая запись, проигрываемая один раз).
    const pool = listeningPool;
    const test = pool ?? buildProcListeningTest(rand);
    const parts = scope.kind === "lpart" ? [test.parts[scope.n - 1]] : test.parts;
    const ids = new Set(parts.map((p) => p.id));
    qids = test.questions.filter((q) => ids.has(q.passageId ?? "")).map((q) => q.id);
    listening = { testId: test.id, voice: pool ? "audio" : "browser", parts: parts.map((p) => publicPart(p, test.questions, audioUrl, !pool)), checkSec: FINAL_CHECK_SEC };
    seconds = listeningSeconds(listening.parts);
    minutes = Math.ceil(seconds / 60);
  } else {
    // Writing: новая диаграмма Task 1 и тема Task 2, которой ещё не было у ученика.
    qids = pickWritingIds(rand, new Set(seen ?? []));
    minutes = scope.kind === "task" ? scopeMinutes(section, scope, 1, { minutes: cfg.ielts.writing.minutes, questions: 2 }) : cfg.ielts.writing.minutes;
  }

  // Listening: время — по длине записи + 2 минуты на проверку (+ минута на загрузку записи в хард-режиме).
  const durationSec = seconds ?? minutes * 60;
  const st: AttemptState = {
    v: 1, id: randomUUID(), exam, section, mode, module: 1, totalModules, qids,
    startedAt: now, deadlineAt: mode === "hard" ? now + (durationSec + (seconds ? 60 : 0)) * 1000 : null, done: [],
    ...(isPartial(scope) ? { scope } : {}),
    ...(parsed.data.full ? { parent: parsed.data.full } : {}),
  };
  await recordStart(st, profileId);

  return NextResponse.json({
    token: sign(st),
    attemptId: st.id,
    module: 1,
    totalModules,
    // Лёгкий режим Listening — мягкий таймер с запасом на паузы и повторы.
    durationSec: seconds && mode === "light" ? seconds + 600 : durationSec,
    deadlineAt: st.deadlineAt,
    serverNow: now,
    questions: section === "writing" ? [] : qids.map((id) => toPublic(getQuestion(id)!)),
    passages,
    writing: section === "writing" ? writingTasks(qids) : undefined,
    taskIds: section === "writing" ? qids : undefined,
    listening,
    scope,
  });
}
