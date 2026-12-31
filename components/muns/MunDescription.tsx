"use client";

import EventText from "@/components/events/EventText";
import { useLang } from "@/lib/i18n/lang";
import { munDescription, type MunItem, type MunLang } from "@/lib/muns";

// Описание MUN на языке сайта (нет перевода — русское): абзацы, списки и ссылки — как у ивентов.
export default function MunDescription({ m }: { m: MunItem }) {
  const lang = useLang() as MunLang;
  const text = munDescription(m, lang);
  if (!text.trim()) return null;
  return (
    <section>
      <h2 className="mb-3 font-[family-name:var(--font-mag)] text-3xl font-semibold">О MUN</h2>
      <div className="text-[15px] leading-relaxed [&_.bg-primary]:bg-[var(--mun-gold)] [&_.text-body]:text-[var(--mun-ink)] [&_.text-primary]:text-[var(--mun-gold-2)]" translate="no">
        <EventText text={text} />
      </div>
    </section>
  );
}
