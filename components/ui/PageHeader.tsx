import Link from "next/link";
import type { ReactNode } from "react";
import * as I from "@/components/icons";

/**
 * Шапка страницы кабинета и сайта — одна на всех: ссылка «назад» (по желанию), надпись над заголовком (если она
 * добавляет смысл, а не повторяет название раздела), h1 28/40, подзаголовок и место для действий справа.
 */
export default function PageHeader({
  back,
  eyebrow,
  title,
  lead,
  actions,
  className = "",
}: {
  back?: { href: string; label: string };
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      {back && <BackLink href={back.href} label={back.label} />}
      <div className={`flex flex-wrap items-end justify-between gap-4 ${back ? "mt-3" : ""}`}>
        <div className="min-w-0 flex-[1_1_320px]">
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h1 className={`${eyebrow ? "mt-2.5" : ""} text-balance text-[28px] font-extrabold leading-[1.1] tracking-tight sm:text-[40px]`}>{title}</h1>
          {lead && <div className="mt-2.5 max-w-[680px] text-[15px] leading-relaxed text-body sm:text-base">{lead}</div>}
        </div>
        {actions && <div className="flex flex-none flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </section>
  );
}

/** Ссылка «назад»: иконка вместо символа-стрелки, нажимаемая область не меньше 36 px. */
export function BackLink({ href, label, className = "" }: { href: string; label: string; className?: string }) {
  return (
    <Link href={href} className={`-ml-1 inline-flex min-h-9 items-center gap-1 rounded-lg pr-2 text-sm font-bold text-primary hover:text-primary-ink ${className}`}>
      <I.ChevronLeft size={18} />
      {label}
    </Link>
  );
}
