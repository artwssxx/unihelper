import Link from "next/link";
import MunLogo from "@/components/muns/MunLogo";
import { munPath, type MunItem } from "@/lib/muns";

// Лента логотипов «На повестке»: логотипы ближайших MUNов плывут по кругу (две копии для бесшовности),
// при наведении — пауза, при reduced-motion — обычная прокрутка без движения. Каждый логотип ведёт на страницу MUN.
export default function MunLogoWall({ muns }: { muns: MunItem[] }) {
  const list = muns.filter((m) => m.logo);
  if (list.length < 4) return null;
  const row = (copy: number) =>
    list.map((m) => (
      <Link
        key={`${copy}-${m.id}`}
        href={munPath(m.id)}
        className="mun-wall-item group flex shrink-0 flex-col items-center gap-2"
        aria-label={m.name}
        tabIndex={copy ? -1 : 0}
        aria-hidden={copy ? true : undefined}
      >
        <span className="block transition-transform duration-300 group-hover:-translate-y-1 group-focus-visible:-translate-y-1">
          <MunLogo m={m} size={84} />
        </span>
        <span className="mun-code max-w-[96px] truncate text-center" style={{ color: "var(--mun-faint)" }} translate="no">{m.shortName || m.name}</span>
      </Link>
    ));
  return (
    <section aria-label="Логотипы MUNов на повестке" className="border-b py-7" style={{ borderColor: "var(--mun-line-2)" }}>
      <div className="mx-auto mb-4 flex max-w-6xl items-center gap-3 px-4">
        <span className="mun-code font-bold" style={{ color: "var(--mun-ink)" }}>На повестке</span>
        <span className="h-px flex-1" style={{ background: "var(--mun-line)" }} />
        <span className="mun-code" style={{ color: "var(--mun-faint)" }}>{list.length}</span>
      </div>
      <div className="mun-wall">
        <div className="mun-wall-track">
          {row(0)}
          {row(1)}
        </div>
      </div>
    </section>
  );
}
