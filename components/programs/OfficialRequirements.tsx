"use client";

import { useEffect, useState } from "react";
import { External } from "@/components/icons";
import { apiFetch } from "@/lib/auth";
import { useLang } from "@/lib/i18n/lang";
import { REQ_FIELDS, REQ_LABEL, type UniReq } from "@/lib/uniRequirements";
import type { UniRef } from "@/lib/uniProfile";

// «Требования с официальных страниц» в карточке вуза: факты базы требований вузов (ссылка + дословная цитата,
// сверены командой). Нет вуза в базе — блок не показывается. Официальное не смешивается с карточкой, собранной ИИ.

const cache = new Map<string, Promise<UniReq | null>>();
function load(u: UniRef): Promise<UniReq | null> {
  const key = `${u.country}:${u.name}`;
  let p = cache.get(key);
  if (!p) {
    const sp = new URLSearchParams({ name: u.name, country: u.country, ...(u.web ? { web: u.web } : {}) });
    p = apiFetch(`/api/universities/requirements?${sp}`)
      .then(async (r) => (r.ok ? (((await r.json()) as { item: UniReq | null }).item ?? null) : null))
      .catch(() => null);
    cache.set(key, p);
  }
  return p;
}

const LEVEL: Record<string, string> = { master: "магистратура", foundation: "подготовительный год" };
const ORDER = new Map(REQ_FIELDS.map((f, i) => [f, i]));

export default function OfficialRequirements({ uni }: { uni: UniRef }) {
  const [item, setItem] = useState<UniReq | null>(null);
  const lang = useLang();
  useEffect(() => {
    let off = false;
    load(uni).then((r) => !off && setItem(r));
    return () => {
      off = true;
    };
  }, [uni.name, uni.country, uni.web]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!item) return null;
  const facts = [...item.facts].sort((a, b) => (ORDER.get(a.field) ?? 99) - (ORDER.get(b.field) ?? 99));
  const asOf = facts.map((f) => f.as_of).sort().pop();
  return (
    <section className="space-y-2" aria-labelledby={`req-${item.key}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 id={`req-${item.key}`} className="font-display text-base font-extrabold">Требования с официальных страниц</h4>
        {asOf && <span className="text-xs text-muted">Сверено {new Date(asOf).toLocaleDateString(lang === "ru" ? "ru-RU" : lang === "uz" ? "uz-UZ" : "en-GB")}</span>}
      </div>
      <ul className="divide-y divide-line-3 rounded-2xl border border-line-3">
        {facts.map((f) => (
          <li key={f.id} className="space-y-1 px-3 py-2.5 text-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {REQ_LABEL[f.field]}
              {f.level && LEVEL[f.level] ? ` · ${LEVEL[f.level]}` : ""}
            </p>
            {/* На английском показываем дословную цитату со страницы вуза, на русском и узбекском — пересказ по-русски. */}
            {lang === "en" ? <p translate="no">“{f.excerpt}”</p> : <p translate="no">{f.text}</p>}
            <a href={f.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-xs font-bold text-primary">
              Источник <External size={12} />
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Факты взяты со страниц вуза и официальных порталов приёма, у каждого — ссылка. Правила меняются: перед подачей открой источник.</p>
    </section>
  );
}
