import Link from "next/link";
import { languageRequirements } from "@/lib/languages";
import type { Profile, Program } from "@/lib/types";

// Языки обучения программы в «Подробнее»: для каждого трека — порог, какими экзаменами его подтверждают
// и уровень ученика. Программа без английского трека не показывает IELTS: её экзамены — экзамены языка обучения.

export default function LanguageBlock({ program, profile }: { program: Program; profile: Profile }) {
  const reqs = languageRequirements(program, profile);
  return (
    <div className="space-y-2">
      {reqs.length > 1 && <p className="text-sm text-body">Можно учиться на любом из этих языков — хватает одного.</p>}
      {reqs.map((r) => (
        <div key={r.lang} className="rounded-xl border border-line p-3 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <b>{`Обучение на языке: ${r.name}`}</b>
            <span className="font-semibold">{r.level}</span>
          </div>
          {r.certificates.length > 0 && (
            <p className="mt-1 text-muted">
              {r.lang === "en" ? "Подтверждают: " : "Уровень подтверждают: "}
              <span translate="no">{r.certificates.join(", ")}</span>
            </p>
          )}
          {!r.school && (
            <p className="mt-1">
              {r.mine ? (
                <>
                  <span className="text-muted">Твой уровень: </span>
                  <b>{r.mine}</b>
                </>
              ) : (
                <>
                  <span className="text-muted">Твой уровень не указан — </span>
                  <Link href="/profile" className="inline-flex min-h-9 items-center font-bold text-primary">добавь в профиле</Link>
                </>
              )}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
