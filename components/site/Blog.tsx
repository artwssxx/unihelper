import * as I from "@/components/icons";
import type { BlogPost } from "@/lib/content/posts";

export function fmtDate(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function PostMeta({ p }: { p: BlogPost }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
      <span className="pill bg-primary-soft text-primary-ink">{p.category}</span>
      <span>{fmtDate(p.publishedAt)}</span>
      <span>· {p.readMinutes} мин</span>
    </div>
  );
}

// Обложки — градиенты из токенов по теме (смесь с --inv держит белую иконку читаемой и в тёмной теме).
// Рубрику на обложке не пишем: она уже есть плашкой в PostMeta — вместо неё иконка темы.
const TONE: Record<BlogPost["category"], string> = {
  Гранты: "linear-gradient(135deg, color-mix(in srgb, var(--green) 70%, var(--inv)), color-mix(in srgb, var(--green) 85%, var(--pri)))",
  Тесты: "linear-gradient(135deg, var(--pri), var(--pri2))",
  Эссе: "linear-gradient(135deg, var(--pri2), color-mix(in srgb, var(--pri2) 55%, var(--acc)))",
  Стратегия: "linear-gradient(135deg, var(--acc-strong), color-mix(in srgb, var(--acc) 80%, var(--acc-strong)))",
  "Новости UniHelper": "linear-gradient(135deg, var(--pri), var(--acc-strong))",
};

const ICON: Record<BlogPost["category"], typeof I.Award> = {
  Гранты: I.Award,
  Тесты: I.Timer,
  Эссе: I.Pen,
  Стратегия: I.Target,
  "Новости UniHelper": I.Spark,
};

/** Обложка статьи. big — у главной статьи в списке, slim — в самой статье. На телефоне прячется снаружи (className). */
export function Cover({ p, big = false, slim = false, className = "" }: { p: BlogPost; big?: boolean; slim?: boolean; className?: string }) {
  const Icon = ICON[p.category];
  return (
    <div
      aria-hidden
      className={`relative overflow-hidden rounded-[20px] ${big ? "min-h-[180px]" : slim ? "h-[120px]" : "aspect-[16/7]"} ${className}`}
      style={{ background: TONE[p.category] }}
    >
      <span className="absolute -right-6 -top-6 h-28 w-28 rounded-full border-[18px] border-white/15" />
      <span className="absolute bottom-4 left-5 text-white/90">
        <Icon size={big ? 48 : 36} />
      </span>
    </div>
  );
}
