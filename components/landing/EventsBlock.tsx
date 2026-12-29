"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import * as I from "@/components/icons";
import { EV } from "@/components/events-info/renders";
import type { LandingDict } from "@/lib/i18n/landing";
import s from "./landing.module.css";
import n from "./night.module.css";
import ev from "./events.module.css";

// Блок «Ивенты» на главной: тёмно-синяя эмалевая полоса (в обеих темах, как «Твой путь»), из неё «выходит» билет —
// свой рендер ивентов (public/landing/events). Ведёт на /events-info: ученикам и организаторам (#organizers).

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
const ICONS = [I.Check, I.QrIcon, I.Bell, I.Star];

function Spark({ x, y, size, d = 0 }: { x: number; y: number; size: number; d?: number }) {
  return <i className={n.spark} style={{ left: `${x}%`, top: `${y}%`, ["--s" as string]: `${size}px`, ["--d" as string]: `${d}s` }} aria-hidden="true" />;
}

export default function EventsBlock({ t }: { t: LandingDict }) {
  const e = t.events;
  const ref = useRef<HTMLElement>(null);
  // Вне экрана парящие объекты и блики стоят.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([x]) => el.classList.toggle(ev.rest, !x.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section id="events" className={n.sec} ref={ref}>
      <div className={n.wrap}>
        <div className={cx(ev.band, s.reveal)}>
          <div className={ev.scene}>
            <i className={ev.glow} aria-hidden="true" />
            <div className={cx(ev.obj, ev.medal)}><div className={ev.float}>
              <Image src={EV.medal.src} width={EV.medal.w} height={EV.medal.h} quality={90} sizes="(max-width: 860px) 26vw, 150px" alt="" />
            </div></div>
            <div className={cx(ev.obj, ev.ticket)}><div className={ev.float}>
              <Image src={EV.ticket.src} width={EV.ticket.w} height={EV.ticket.h} quality={90} sizes="(max-width: 860px) 70vw, 420px" alt={e.ticketAlt} />
              <Spark x={20} y={24} size={46} /><Spark x={82} y={66} size={32} d={-3.4} />
            </div></div>
            <div className={cx(ev.obj, ev.cal)}><div className={ev.float}>
              <Image src={EV.calendar.src} width={EV.calendar.w} height={EV.calendar.h} quality={90} sizes="(max-width: 860px) 26vw, 150px" alt="" />
            </div></div>
          </div>
          <div className={ev.text}>
            <span className={cx(n.eyebrow, ev.eyebrow)}>{e.eyebrow}</span>
            <h2 className={n.h2}>{e.titlePre}<span className={cx(n.serif, ev.serif)}>{e.titleAccent}</span>{e.titlePost}</h2>
            <p className={ev.lead}>{e.text}</p>
            <ul className={ev.points}>
              {e.points.map((p, i) => {
                const Icon = ICONS[i];
                return <li key={p}><span><Icon size={16} /></span>{p}</li>;
              })}
            </ul>
            <div className={ev.btns}>
              <Link href="/events-info" className={cx(n.btn, n.pri, ev.cta)}>{e.more}<I.ArrowRight size={18} /></Link>
              <Link href="/events-info#organizers" className={cx(n.btn, ev.ghost)}>{e.org}</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
