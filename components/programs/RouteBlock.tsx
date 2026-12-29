import * as I from "@/components/icons";
import { entryRoute, routeCap, type Applicant } from "@/lib/entryRoutes";
import type { Program } from "@/lib/types";

// «Путь из Узбекистана» в «Подробнее»: что даёт аттестат за 11 классов в этой стране и что добрать.
// Текст и источник — из lib/entryRoutes (официальные страницы, исследование UniHelper).

const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");

export default function RouteBlock({ program, applicant }: { program: Program; applicant: Applicant }) {
  if (program.isLocal) return null;
  const r = entryRoute(String(program.country));
  if (!r) return null;
  const cap = routeCap(String(program.country), applicant);
  const lifted = r.cap != null && !cap;
  return (
    <div className={`rounded-xl border p-3 text-sm ${cap ? "border-orange/40 bg-orange-soft" : "border-line"}`}>
      <p className="leading-relaxed">{r.summary}</p>
      {cap && applicant.schoolDoc === "college" && <p className="mt-1.5 font-semibold">{`Для тебя (диплом колледжа): ${cap.reason}.`}</p>}
      {r.cap && lifted && <p className="mt-1.5 font-semibold text-green">У тебя к началу учёбы будет нужный курс вуза — это ограничение тебя не касается.</p>}
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        <span>Официальные источники:</span>
        {r.sources.map((u) => (
          <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline" translate="no">
            {host(u)} <I.External size={12} />
          </a>
        ))}
      </p>
    </div>
  );
}
