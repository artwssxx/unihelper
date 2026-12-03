"use client";

import * as I from "@/components/icons";
import { CEFR, LANG_CODES, LANG_NAME, LANG_TESTS, skillLevel, type Cefr, type LangCode, type LangSkill } from "@/lib/languages";

/** Быстрые кнопки: языки, которые чаще всего нужны ученикам из Узбекистана. */
const QUICK: LangCode[] = ["ru", "de", "ko", "tr", "ja", "zh", "fr", "it", "hu"];
const MAX = 8;

/**
 * Другие языки (кроме английского — он через IELTS): язык, уровень A1–C2 или «родной», по желанию сертификат.
 * Сертификат задаёт уровень сам (TOPIK 4 → B2). Используется в анкете и в профиле.
 */
export default function LanguageSkills({ value, onChange }: { value: LangSkill[]; onChange: (v: LangSkill[]) => void }) {
  const used = new Set(value.map((s) => s.lang));
  const add = (lang: LangCode) => {
    if (used.has(lang) || value.length >= MAX) return;
    onChange([...value, { lang, level: lang === "ru" ? "native" : "A2" }]);
  };
  const patch = (i: number, s: Partial<LangSkill>) => onChange(value.map((x, j) => (j === i ? { ...x, ...s } : x)));
  const others = LANG_CODES.filter((l) => !used.has(l));

  return (
    <div className="space-y-3">
      {value.map((s, i) => {
        const tests = LANG_TESTS[s.lang] ?? [];
        const certValue = s.cert ? `${s.cert.test}|${s.cert.result}` : "";
        const lvl = skillLevel(s);
        return (
          <div key={s.lang} className="rounded-2xl border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <b className="text-[15px] first-letter:uppercase">{LANG_NAME[s.lang]}</b>
              <button type="button" className="flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:text-red" aria-label={`Убрать: ${LANG_NAME[s.lang]}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <I.Trash size={18} />
              </button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-semibold text-muted">
                Уровень
                <select
                  className="input mt-1"
                  value={s.cert ? lvl : s.level}
                  disabled={Boolean(s.cert)}
                  onChange={(e) => patch(i, { level: e.target.value as Cefr | "native" })}
                >
                  {CEFR.map((c) => <option key={c} value={c}>{c}</option>)}
                  <option value="native">Родной / свободный</option>
                </select>
              </label>
              {tests.length > 0 && (
                <label className="text-xs font-semibold text-muted">
                  Сертификат
                  <select
                    className="input mt-1"
                    value={certValue}
                    onChange={(e) => {
                      if (!e.target.value) return patch(i, { cert: null });
                      const [test, result] = e.target.value.split("|");
                      const cefr = tests.find((t) => t.id === test)?.results.find((r) => r.label === result)?.cefr;
                      patch(i, { cert: { test, result }, ...(cefr ? { level: cefr } : {}) });
                    }}
                  >
                    <option value="">Нет сертификата</option>
                    {tests.map((t) => (
                      <optgroup key={t.id} label={t.name}>
                        {t.results.map((r) => <option key={r.label} value={`${t.id}|${r.label}`}>{`${t.name}: ${r.label}`}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <p className="mt-2 text-xs text-muted">
              {s.cert ? `По сертификату — примерно ${lvl}. Вуз смотрит на свой порог.` : lvl === "native" ? "Родной язык: сертификат обычно не нужен, но вуз может попросить подтверждение." : "Самооценка. Для поступления на этом языке понадобится сертификат."}
            </p>
          </div>
        );
      })}

      {value.length < MAX && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {QUICK.filter((l) => !used.has(l)).map((l) => (
              <button key={l} type="button" className="chip gap-1.5 px-3 py-1.5 text-sm" onClick={() => add(l)}>
                <I.Plus size={14} className="flex-none" />
                <span className="first-letter:uppercase">{LANG_NAME[l]}</span>
              </button>
            ))}
          </div>
          {others.some((l) => !QUICK.includes(l)) && (
            <select className="input sm:max-w-xs" aria-label="Другой язык" value="" onChange={(e) => e.target.value && add(e.target.value as LangCode)}>
              <option value="">Другой язык…</option>
              {others.filter((l) => !QUICK.includes(l)).map((l) => <option key={l} value={l}>{LANG_NAME[l]}</option>)}
            </select>
          )}
        </div>
      )}
    </div>
  );
}
