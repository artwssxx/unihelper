// Логотип MUN — квадратная плитка. Логотипы организаторов — квадраты со своим фоном, поэтому показываем их целиком
// (object-cover) со скруглением и тонкой рамкой. Нет логотипа — плитка с инициалами (SIF, TIMUN…) того же размера,
// чтобы строки повестки не прыгали. Без хуков — годится и на сервере.

import type { MunItem } from "@/lib/muns";

export function munInitials(m: Pick<MunItem, "name" | "shortName">): string {
  const base = (m.shortName || m.name).replace(/\b(MUN|Model|United|Nations|UN|Forum|Diplomatic|2027|20\d\d)\b/gi, " ").trim();
  const words = base.split(/[\s×x&·-]+/).filter(Boolean);
  const text = words.length === 1 ? words[0].slice(0, 4) : words.map((w) => w[0]).join("").slice(0, 3);
  return (text || m.name.slice(0, 3)).toUpperCase();
}

export default function MunLogo({ m, size, className = "", eager = false }: { m: Pick<MunItem, "name" | "shortName" | "logo" | "brandColor">; size: number; className?: string; eager?: boolean }) {
  const radius = Math.max(6, Math.round(size * 0.16));
  if (m.logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={m.logo}
        alt={`Логотип ${m.name}`}
        width={size}
        height={size}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className={`shrink-0 object-cover ${className}`}
        style={{ width: size, height: size, borderRadius: radius, boxShadow: "0 0 0 1px var(--mun-line-2)" }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center font-extrabold tracking-tight ${className}`}
      style={{ width: size, height: size, borderRadius: radius, fontSize: Math.round(size * 0.28), color: "var(--mun-muted)", background: "var(--mun-surface)", boxShadow: "inset 0 0 0 1px var(--mun-line)" }}
      translate="no"
    >
      {munInitials(m)}
    </span>
  );
}
