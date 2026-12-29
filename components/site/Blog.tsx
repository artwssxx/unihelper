import Link from "next/link";
import * as I from "@/components/icons";
import type { BlogPost } from "@/lib/content/posts";
import { Art, type Render } from "./Sky";
import s from "./sky.module.css";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function fmtDate(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Рубрика, дата и время чтения. onSky — на ночном постере (свои цвета неба). */
export function PostMeta({ p, onSky = false }: { p: BlogPost; onSky?: boolean }) {
  return (
    <div className={cx(s.meta, onSky && s.metaSky)}>
      <span className={s.cat}><i aria-hidden="true" />{p.category}</span>
      <span>{fmtDate(p.publishedAt)}</span>
      <span>{`${p.readMinutes} мин`}</span>
    </div>
  );
}

// Обложка рубрики — эмаль из токенов главной и рендер Blender, у рубрики два варианта (выбирается по id статьи, чтобы
// соседние статьи одной темы не повторялись). Рубрику на обложке не пишем: она уже есть в PostMeta.
type Look = { tone: string; art: Render; w: string };
const LOOK: Record<BlogPost["category"], [Look, Look]> = {
  Гранты: [{ tone: s.tNavy, art: "coin", w: "26%" }, { tone: s.tDusk, art: "key", w: "25%" }],
  Тесты: [{ tone: s.tNight, art: "cup", w: "34%" }, { tone: s.tBlue, art: "key", w: "25%" }],
  Эссе: [{ tone: s.tOrange, art: "letter", w: "38%" }, { tone: s.tNavy, art: "letter", w: "38%" }],
  Стратегия: [{ tone: s.tDusk, art: "plane", w: "40%" }, { tone: s.tBlue, art: "plane", w: "40%" }],
  "Новости UniHelper": [{ tone: s.tBlue, art: "fox", w: "24%" }, { tone: s.tNight, art: "fox", w: "24%" }],
};
const look = (p: BlogPost): Look => LOOK[p.category][[...p.id].reduce((h, ch) => h + ch.charCodeAt(0), 0) % 2];

export const postArt = (p: BlogPost): Render => look(p).art;
/** Рендер рубрики для пустого состояния на белой карточке (белый самолётик там не виден — вместо него ключ). */
export const categoryArt = (c: BlogPost["category"]): Render => (LOOK[c][0].art === "plane" ? "key" : LOOK[c][0].art);

/** Обложка статьи (16:8): эмаль рубрики, звёзды, рендер и полоса облаков. round — отдельной плиткой со скруглением. */
export function Cover({ p, round = false, className = "" }: { p: BlogPost; round?: boolean; className?: string }) {
  const l = look(p);
  return (
    <div aria-hidden="true" className={cx(s.cover, s.enamel, s.dots, l.tone, round && s.coverRound, className)}>
      <Art name={l.art} sizes="(max-width: 860px) 40vw, 200px" className={s.coverArt} style={{ ["--cw" as string]: l.w }} />
      <i className={s.cloudStrip} />
    </div>
  );
}

/** Карточка статьи в списке: обложка, рубрика и дата, заголовок, начало. */
export function PostCard({ p, as: H = "h2" }: { p: BlogPost; as?: "h2" | "h3" }) {
  return (
    <Link href={`/blog/${p.id}`} className={cx(s.panel, s.post)}>
      <Cover p={p} />
      <div className={s.postBody}>
        <PostMeta p={p} />
        <H className={s.postTitle}>{p.title}</H>
        <p className={s.postText}>{p.excerpt}</p>
      </div>
    </Link>
  );
}

/** Главная статья — постер ночного неба с рендером рубрики. */
export function FeaturePost({ p }: { p: BlogPost }) {
  return (
    <Link href={`/blog/${p.id}`} className={cx(s.feature, s.enamel, s.tNight, s.dots)}>
      <div className="relative z-[2]">
        <PostMeta p={p} onSky />
        <h2>{p.title}</h2>
        <p>{p.excerpt}</p>
        <span className={cx(s.btn, s.pri)}>
          Читать статью
          <I.ArrowRight size={18} />
        </span>
      </div>
      <Art name={postArt(p)} sizes="(max-width: 860px) 52vw, 330px" className={s.featureArt} />
      <i className={s.cloudStrip} aria-hidden="true" />
    </Link>
  );
}
