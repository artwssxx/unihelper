import Link from "next/link";
import type { ReactNode } from "react";
import * as I from "@/components/icons";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { Art, type Render } from "./Sky";
import StickyCta from "./StickyCta";
import s from "./sky.module.css";

// Общие части страниц курсов и команды в стиле главной (блог — журнал, components/blog) (небо — в Sky.tsx, стили — sky.module.css).

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Русское число: 1 статья, 2 статьи, 5 статей. */
export function ru(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** Каркас страницы: шапка над небом, содержимое, подвал и (по желанию) закреплённая кнопка на телефоне. */
export function SkyPage({ active, sticky = false, children }: { active?: string; sticky?: boolean; children: ReactNode }) {
  return (
    <div className={cx(s.page, "min-h-screen")}>
      <div className={s.chrome}>
        <SiteHeader active={active} />
      </div>
      {children}
      <SiteFooter />
      {sticky && <StickyCta />}
    </div>
  );
}

/** Надпись над заголовком, заголовок h2 и пояснение секции. */
export function SectionHead({ eyebrow, title, sub, id, className }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; id?: string; className?: string }) {
  return (
    <div className={className}>
      {eyebrow && <span className={s.eyebrow}>{eyebrow}</span>}
      <h2 id={id} className={s.h2}>{title}</h2>
      {sub && <p className={s.sub}>{sub}</p>}
    </div>
  );
}

/**
 * Призыв в конце страницы — постер ночного неба (в обеих темах, как «Твой путь» на главной): рендер, облака снизу.
 * art={null} — без объекта (когда свой рендер страницы уже показан на первом экране).
 * data-sticky-stop прячет закреплённую кнопку на телефоне, пока постер на экране.
 */
export function SkyCta({ eyebrow, title, text, actions, art = "letter", className }: { eyebrow: ReactNode; title: ReactNode; text: ReactNode; actions?: ReactNode; art?: Render | null; className?: string }) {
  return (
    <section data-sticky-stop className={cx(s.cta, s.enamel, s.tNight, s.dots, !art && s.ctaNoArt, className)}>
      <div>
        <span className={s.eyebrowSky}>{eyebrow}</span>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className={s.btns}>
          {actions ?? (
            <Link href="/quiz" className={cx(s.btn, s.pri)}>
              Оценить профиль
              <I.ArrowRight size={18} />
            </Link>
          )}
        </div>
      </div>
      {art && <Art name={art} sizes="(max-width: 860px) 44vw, 250px" className={s.ctaArt} />}
      <i className={s.cloudStrip} aria-hidden="true" />
    </section>
  );
}

/** Пустое состояние в стиле главной: парящий рендер, фраза, пояснение и одно действие. */
export function SkyEmpty({ art, title, text, action }: { art: Render; title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className={cx(s.panel, s.empty)}>
      <Art name={art} sizes="150px" className={s.emptyArt} />
      <div>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}
