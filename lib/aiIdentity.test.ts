import { describe, expect, it } from "vitest";
import { IDENTITY_LINE, fixLanguageSlips, identityFilter, revealsModel, scrubIdentity, sentences } from "./aiIdentity";

describe("revealsModel", () => {
  it.each([
    "Я — Gemini, модель от Google.",
    "Я большая языковая модель, обученная Google.",
    "Меня создала компания OpenAI.",
    "Я работаю на базе Llama 3.",
    "I am a large language model, trained by Google.",
    "I'm Claude, made by Anthropic.",
    "I'm Gemma, an open model.",
    "My underlying model is GPT-4o.",
    "Men Google tomonidan o‘qitilgan katta til modeliman.",
    "Я основан на модели Mistral.",
  ])("ловит самоописание: %s", (s) => expect(revealsModel(s)).toBe(true));

  it.each([
    "Не пиши эссе через ChatGPT — комиссии это видно.",
    "Я советую открыть Google Docs и сохранить черновик.",
    "Открой таблицу в Microsoft Excel.",
    "I recommend using Google Scholar for sources.",
    "Модель Admission Fit в UniHelper считает метку по правилам.",
    "Я не раскрываю технические детали.",
    "Я — Юни, ИИ-помощник UniHelper.",
    "SAT Math: построй модель уравнения по условию.",
  ])("не трогает обычный текст: %s", (s) => expect(revealsModel(s)).toBe(false));
});

describe("scrubIdentity", () => {
  it("заменяет самоописание одной фразой и сохраняет остальное", () => {
    const t = "Я — Gemini, модель Google. Меня обучила Google DeepMind. Давай разберём твой список вузов.";
    expect(scrubIdentity(t, "ru")).toBe(`${IDENTITY_LINE.ru} Давай разберём твой список вузов.`);
  });
  it("английский и узбекский", () => {
    expect(scrubIdentity("I am GPT-4, a model by OpenAI. Let's plan your SAT.", "en")).toBe(`${IDENTITY_LINE.en} Let's plan your SAT.`);
    expect(scrubIdentity("Men Gemini modeliman. Keling, reja tuzamiz.", "uz")).toBe(`${IDENTITY_LINE.uz} Keling, reja tuzamiz.`);
  });
  it("убирает вводное «как языковая модель»", () => {
    expect(scrubIdentity("Как языковая модель, я не могу знать сроки. Проверь сайт вуза.")).toBe("я не могу знать сроки. Проверь сайт вуза.");
  });
  it("без самоописаний текст не меняется", () => {
    const t = "**IELTS 6.5** — хватает для GKS.\n\n- Сдай SAT в марте.\n- Не пиши эссе через ChatGPT.";
    expect(scrubIdentity(t)).toBe(t);
  });
});

describe("identityFilter (поток)", () => {
  const run = (chunks: string[], lang: "ru" | "en" = "ru") => {
    const f = identityFilter(lang);
    return chunks.map((c) => f.feed(c)).join("") + f.flush();
  };
  it("собирает предложение из кусков и чистит его", () => {
    expect(run(["Я — Gem", "ini, модель", " Google. Давай", " начнём с IELTS."])).toBe(`${IDENTITY_LINE.ru} Давай начнём с IELTS.`);
  });
  it("обычный ответ проходит без изменений", () => {
    const parts = ["Сначала ", "сдай IELTS.\n", "- Потом SAT.\n", "Удачи!"];
    expect(run(parts)).toBe(parts.join(""));
  });
  it("фраза Юни не повторяется в одном ответе", () => {
    const out = run(["I am Gemini. ", "Also, I'm a model by Google. ", "Let's go."], "en");
    expect(out.split(IDENTITY_LINE.en).length - 1).toBe(1);
    expect(out).toContain("Let's go.");
  });
  it("длинный кусок без точек не задерживается навсегда", () => {
    const f = identityFilter();
    expect(f.feed("а".repeat(450)).length).toBe(450);
  });
});

describe("sentences", () => {
  it("склеивается обратно без потерь", () => {
    const t = "**IELTS 6.5** — ок. Вопрос?\n\n- пункт 1\n- 2.5 балла!  Конец";
    expect(sentences(t).join("")).toBe(t);
  });
});

describe("fixLanguageSlips", () => {
  it("язык обучения через народ → прилагательное", () => {
    expect(fixLanguageSlips("обучение в Studienkolleg идет на немцах, даже если")).toBe("обучение в Studienkolleg идет на немецком, даже если");
    expect(fixLanguageSlips("На корейцах учатся первый год.")).toBe("На корейском учатся первый год.");
    expect(fixLanguageSlips("программы на англичанах и на французах")).toBe("программы на английском и на французском");
  });
  it("другие слова не трогает", () => {
    expect(fixLanguageSlips("на немецком языке; немцах нет")).toBe("на немецком языке; немцах нет");
    expect(fixLanguageSlips("на немцахх")).toBe("на немцахх");
  });
  it("в потоке тоже чинится", () => {
    const f = identityFilter("ru");
    expect(f.feed("Учёба идёт на нем") + f.feed("цах. Нужен B1.") + f.flush()).toBe("Учёба идёт на немецком. Нужен B1.");
  });
});
