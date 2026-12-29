"use client";

import Image from "next/image";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useWinter } from "@/lib/useSeason";
import { RENDER, type Render } from "./renders";
import s from "./sky.module.css";

// Небо публичных страниц (курсы, команда; в блоге — только звёзды шапки журнала) — как на главной: ночью звёзды и метеор, утром воздушные шары,
// самолётик и блики; объект — рендер Blender из public/landing; облака плывут двумя слоями. Вне экрана — пауза.

export type { EditorialRender, LandingRender, Render } from "./renders";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
type V = CSSProperties & Record<`--${string}`, string>;
const vars = (pos: CSSProperties, v: Record<string, string> = {}): V =>
  ({ ...pos, ...Object.fromEntries(Object.entries(v).map(([k, val]) => [`--${k}`, val])) }) as V;

/** Рендер-объект: картинка с качеством 90 (на эмали и золоте при 75 видна «лесенка»); зимой лис и письмо — зимние. */
export function Art({ name, sizes, className, style, priority = false, children }: { name: Render; sizes: string; className?: string; style?: CSSProperties; priority?: boolean; children?: ReactNode }) {
  const r = RENDER[name];
  const winter = useWinter();
  const src = winter.decor && r.winter ? r.winter : r.src;
  return (
    <div className={cx(s.art, className)} style={style} aria-hidden="true">
      <Image src={src} width={r.w} height={r.h} quality={90} sizes={sizes} priority={priority} alt="" draggable={false} />
      {children}
    </div>
  );
}

/** Звёздочка-блик на объекте: позиция в % объекта, размер, задержка. */
export function Spark({ x, y, size, d = 0 }: { x: number; y: number; size: number; d?: number }) {
  return <i className={s.spark} style={vars({ left: `${x}%`, top: `${y}%` }, { s: `${size}px`, d: `${d}s` })} aria-hidden="true" />;
}

export type SkyVariant = "blog" | "courses" | "team" | "post" | "lesson";

// Размер объекта на компьютере (--ow) и телефоне (--owm), высота его основания (--ob), где передние облака на телефоне (--cft).
const OBJ_STYLE: Partial<Record<Render, Record<string, string>>> = {
  fox: { ow: "clamp(240px, 25vw, 340px)", owm: "min(42vw, 168px)", ob: "10%", cft: "150px" },
  letter: { ow: "clamp(250px, 27vw, 370px)", owm: "min(48vw, 196px)", ob: "18%", cft: "120px" },
  coin: { ow: "clamp(220px, 22vw, 310px)", owm: "min(40vw, 160px)", ob: "14%", cft: "130px" },
  key: { ow: "clamp(200px, 21vw, 290px)", owm: "min(38vw, 150px)", ob: "12%", cft: "136px" },
  cup: { ow: "clamp(250px, 26vw, 360px)", owm: "min(46vw, 184px)", ob: "16%", cft: "122px" },
  plane: { ow: "clamp(240px, 26vw, 360px)", owm: "min(46vw, 184px)", ob: "30%", cft: "80px" },
  puzzle: { ow: "clamp(250px, 27vw, 370px)", owm: "min(48vw, 196px)", ob: "14%", cft: "124px" },
  backpack: { ow: "clamp(210px, 22vw, 300px)", owm: "min(38vw, 152px)", ob: "12%", cft: "134px" },
  triangle: { ow: "clamp(250px, 27vw, 370px)", owm: "min(48vw, 196px)", ob: "16%", cft: "120px" },
  magnifier: { ow: "clamp(240px, 26vw, 350px)", owm: "min(46vw, 184px)", ob: "14%", cft: "124px" },
  headphones: { ow: "clamp(240px, 25vw, 340px)", owm: "min(44vw, 176px)", ob: "14%", cft: "126px" },
  bulb: { ow: "clamp(170px, 17vw, 240px)", owm: "min(32vw, 128px)", ob: "12%", cft: "140px" },
};

/**
 * Первый экран страницы: небо заходит под шапку (шапку ставить выше, в обёртке chrome), объект справа (на телефоне —
 * по центру над текстом), облака снизу. compact — для статьи и урока: ниже, объект только на компьютере.
 */
export function SkyHero({ variant, obj, compact = false, children }: { variant: SkyVariant; obj?: Render; compact?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) el.removeAttribute("data-rest");
      else el.setAttribute("data-rest", "");
    }, { rootMargin: "80px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section ref={ref} className={cx(s.hero, compact && s.compact, !obj && s.noObj)} style={obj ? vars({}, OBJ_STYLE[obj] ?? {}) : undefined}>
      <div className={s.stars} aria-hidden="true" />
      <NightBits v={variant} />
      <DayBits v={variant} />
      <div className={cx(s.cl, s.clB)} aria-hidden="true" />
      {obj && (
        <Art name={obj} priority={!compact} sizes="(max-width: 860px) 48vw, 26vw" className={s.obj}>
          <Spark x={58} y={8} size={46} />
          <Spark x={12} y={48} size={32} d={-2.3} />
          <Spark x={92} y={72} size={28} d={-4.1} />
        </Art>
      )}
      <div className={cx(s.cl, s.clF)} aria-hidden="true" />
      <div className={s.in}>
        <div className={s.copy}>{children}</div>
      </div>
    </section>
  );
}

// Звёзды и метеор: свои места на каждой странице (позиции — в % первого экрана, сверху — с учётом поднятого неба).
const TW: Record<SkyVariant, [number, number, number, number][]> = {
  blog: [[8, 34, 16, 0], [36, 30, 12, -1.6], [52, 46, 20, -3.2], [93, 36, 14, -2.1], [24, 62, 10, -4.4]],
  courses: [[6, 40, 14, -1], [44, 32, 18, -2.6], [58, 56, 12, -0.6], [90, 30, 16, -3.8], [30, 70, 10, -2]],
  team: [[10, 30, 18, -0.4], [40, 40, 12, -2.2], [55, 30, 16, -3.6], [95, 52, 12, -1.4], [22, 70, 10, -4]],
  post: [[6, 50, 12, -1], [48, 42, 16, -2.8], [88, 48, 12, -0.4]],
  lesson: [[8, 46, 12, -2], [52, 40, 14, -0.6], [90, 54, 12, -3]],
};

function NightBits({ v }: { v: SkyVariant }) {
  return (
    <div className={s.night} aria-hidden="true">
      {TW[v].map(([x, y, size, d], i) => (
        <i key={i} className={s.tw} style={vars({ left: `${x}%`, top: `${y}%` }, { s: `${size}px`, d: `${d}s` })} />
      ))}
      <i className={s.meteor} style={vars({ left: "78%", top: "38%" }, { d: v === "team" ? "-6s" : "-2s" })} />
    </div>
  );
}

function Balloon({ c, style, far = false }: { c: "orange" | "blue"; style: V; far?: boolean }) {
  return (
    <div className={cx(s.day, s.balloon, far && s.far)} style={style} aria-hidden="true">
      <Image src={`/landing/balloon-${c}.webp`} quality={90} width={560} height={853} sizes="90px" alt="" />
    </div>
  );
}
const Glint = ({ style }: { style: V }) => <div className={cx(s.day, s.glint)} style={style} aria-hidden="true" />;
const Puff = ({ style }: { style: V }) => <div className={cx(s.day, s.puff)} style={style} aria-hidden="true" />;
function Flight({ style }: { style: V }) {
  return (
    <div className={cx(s.day, s.flight)} style={style} aria-hidden="true">
      <svg viewBox="0 0 300 100" preserveAspectRatio="none"><path className={s.trail} d="M0 92 C 70 90, 120 70, 160 52 S 250 18, 284 8" /></svg>
      <div className={s.plane}><Image src="/landing/plane.webp" quality={90} width={600} height={390} sizes="80px" alt="" /></div>
    </div>
  );
}

/** Утреннее небо: у каждой страницы свой набор (на телефоне — меньше и выше, чтобы не мешать тексту). */
function DayBits({ v }: { v: SkyVariant }) {
  const top = (px: number) => `calc(var(--pull) + ${px}px)`;
  if (v === "blog")
    return (
      <>
        <Flight style={vars({ left: "40%", top: top(14) }, { w: "min(24vw, 300px)" })} />
        <Balloon c="blue" far style={vars({ left: "3%", top: top(150) }, { w: "clamp(30px, 3.6vw, 50px)", t: "10s" })} />
        <Glint style={vars({ right: "8%", top: top(40) }, { w: "36px", d: "-2s" })} />
        <Puff style={vars({ left: "52%", top: top(220) }, { w: "clamp(80px, 9vw, 130px)", dx: "-40px", o: "0.8" })} />
      </>
    );
  if (v === "courses")
    return (
      <>
        <Balloon c="orange" style={vars({ left: "62%", top: top(40) }, { w: "clamp(38px, 4.4vw, 62px)", t: "9s", dx: "14px" })} />
        <Balloon c="blue" far style={vars({ right: "3%", top: top(60) }, { w: "clamp(30px, 3.4vw, 46px)", t: "11s", d: "-3s", dx: "-10px" })} />
        <Glint style={vars({ left: "6%", top: top(30) }, { w: "30px", d: "-1s" })} />
        <Puff style={vars({ left: "-30px", top: top(260) }, { w: "clamp(90px, 10vw, 140px)", dx: "40px", o: "0.85" })} />
      </>
    );
  if (v === "team")
    return (
      <>
        <Balloon c="blue" style={vars({ left: "61%", top: top(56) }, { w: "clamp(40px, 4.6vw, 66px)", t: "9s", dx: "12px" })} />
        <Balloon c="orange" far style={vars({ left: "56%", top: top(300) }, { w: "clamp(26px, 2.8vw, 40px)", t: "10s", d: "-4s" })} />
        <Glint style={vars({ right: "6%", top: top(36) }, { w: "38px", d: "-2.6s" })} />
        <Glint style={vars({ left: "30%", top: top(24) }, { w: "26px", d: "-0.8s" })} />
      </>
    );
  return (
    <>
      <Balloon c={v === "post" ? "orange" : "blue"} far style={vars({ right: "34%", top: top(30) }, { w: "clamp(26px, 3vw, 42px)", t: "10s" })} />
      <Glint style={vars({ left: "44%", top: top(18) }, { w: "28px", d: "-1.4s" })} />
    </>
  );
}
