"use client";

import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { countryName } from "@/lib/countries";
import { FACT_FIELDS, formatFact, isFactField } from "@/lib/catalogFacts";

// Факты из официальных и открытых источников (catalog_facts): «О вузе» и «Поступление в страну».
// У каждой строки — источник, год и ссылка; непроверенные помечены. ИИ не участвует.

type Fact = {
  field: string; value: unknown; unit: string | null; as_of: string | null; source_id: string; source_url: string | null;
  note: string | null; unverified: boolean; source_name: string; license: string | null;
};
type Res = { institution: Fact[]; country: Fact[] };

const cache = new Map<string, Promise<Res | null>>();
function load(instId: string | null, country: string | null): Promise<Res | null> {
  const key = `${instId ?? ""}|${country ?? ""}`;
  let p = cache.get(key);
  if (!p) {
    const sp = new URLSearchParams({ ...(instId ? { id: instId } : {}), ...(country ? { country } : {}) });
    p = fetch(`/api/universities/facts?${sp}`).then((r) => (r.ok ? (r.json() as Promise<Res>) : null)).catch(() => null);
    cache.set(key, p);
  }
  return p;
}

function FactList({ facts }: { facts: Fact[] }) {
  const rows = facts.map((f) => ({ f, v: formatFact(f) })).filter((x): x is { f: Fact; v: string } => x.v != null && isFactField(x.f.field));
  if (!rows.length) return null;
  return (
    <ul className="divide-y divide-line-3">
      {rows.map(({ f, v }) => (
        <li key={`${f.source_id}:${f.field}`} className="py-2 text-sm">
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5">
            <span className="text-muted">{FACT_FIELDS[f.field as keyof typeof FACT_FIELDS].label}</span>
            <span className="text-right font-semibold" translate={FACT_FIELDS[f.field as keyof typeof FACT_FIELDS].kind === "text" ? "no" : undefined}>{v}</span>
          </div>
          {f.note && <p className="mt-0.5 text-xs text-muted">{f.note}</p>}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
            <span translate="no">{f.source_name}</span>
            {f.as_of && <><span aria-hidden>·</span><span translate="no">{f.as_of}</span></>}
            {f.unverified && <><span aria-hidden>·</span><span>не проверено — сверь</span></>}
            {f.source_url && /^https?:\/\//.test(f.source_url) && (
              <a href={f.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-6 items-center gap-0.5 font-bold text-primary">
                источник <I.External size={11} />
              </a>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Факты о вузе и/или о стране. Пустые блоки не показываются. */
export default function CatalogFacts({ instId, country, show = "both" }: { instId?: string | null; country?: string | null; show?: "both" | "institution" | "country" }) {
  const [res, setRes] = useState<Res | null>(null);
  useEffect(() => {
    let off = false;
    setRes(null);
    load(show === "country" ? null : instId ?? null, show === "institution" ? null : country ?? null).then((r) => !off && setRes(r));
    return () => {
      off = true;
    };
  }, [instId, country, show]);
  if (!res) return null;
  const inst = show === "country" ? [] : res.institution;
  const ctry = show === "institution" ? [] : res.country;
  const hasInst = inst.some((f) => formatFact(f) != null);
  const hasCtry = ctry.some((f) => formatFact(f) != null);
  if (!hasInst && !hasCtry) return null;
  return (
    <div className="space-y-4">
      {hasInst && (
        <section className="rounded-2xl border border-line p-4" aria-label="О вузе — данные источников">
          <h3 className="mb-1 font-extrabold">О вузе — данные источников</h3>
          <FactList facts={inst} />
        </section>
      )}
      {hasCtry && country && (
        <section className="rounded-2xl border border-line p-4" aria-label="Поступление в страну">
          <h3 className="mb-1 font-extrabold">{`Поступление: ${countryName(country)}`}</h3>
          <p className="mb-1 text-xs text-muted">Общие правила страны с официальных сайтов. Требования конкретного вуза сверяй на его сайте.</p>
          <FactList facts={ctry} />
        </section>
      )}
    </div>
  );
}
