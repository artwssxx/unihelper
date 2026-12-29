"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import PartnerForm from "@/components/site/PartnerForm";
import { EVENTS_INFO, type EventsInfoDict } from "@/lib/i18n/eventsInfo";
import { useLang } from "@/lib/i18n/lang";
import s from "@/components/landing/landing.module.css";
import n from "@/components/landing/night.module.css";
import e from "./events.module.css";
import { EV, type EvRender } from "./renders";

// Страница «Ивенты в UniHelper» (/events-info): ученикам и организаторам на одной странице, переключатель — якоря
// #students и #organizers. Стиль главной (ночь/утро над облаками, токены --nt-*, кнопки и заголовки из night.module.css),
// объекты — свои рендеры ивентов (renders.ts). Тексты — lib/i18n/eventsInfo.ts (ru/uz/en), только о том, что уже работает.

const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");
const TG_BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "unihelperapp_bot";
/** /start events — бот сразу открывает ленту ивентов. */
const BOT_EVENTS = `https://t.me/${TG_BOT}?start=events`;
const BOT_CHAT = `https://t.me/${TG_BOT}`;
/** Гость — регистрация и анкета, потом лента ивентов; вошедший — сразу лента. */
const JOIN = `/quiz?next=${encodeURIComponent("/events")}`;
const STAR_COLORS = ["#a9c1ff", "#dfe7ff", "#ffffff", "#fff1d6", "#ffd9a8", "#ffbd80"];

type T = EventsInfoDict;

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => setR(matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return r;
}

/** Анимации секции (облака, парящие объекты) стоят на паузе, пока секция за экраном. */
function useRest<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([x]) => {
      el.classList.toggle(n.rest, !x.isIntersecting);
      el.classList.toggle(e.rest, !x.isIntersecting);
    }, { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/** Звёзды ночного неба — один раз на canvas (и при изменении размера окна); днём скрыты токеном --nt-stars-op. */
function Stars() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      let seed = 11;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio, 2);
      cv.width = w * k;
      cv.height = h * k;
      const g = cv.getContext("2d");
      if (!g) return;
      g.scale(k, k);
      for (let i = 0, cnt = Math.round((w * h) / 2300); i < cnt; i++) {
        g.globalAlpha = 0.3 + r() * 0.7;
        g.fillStyle = STAR_COLORS[(r() * 6) | 0];
        g.beginPath();
        g.arc(r() * w, r() * h, r() ** 3 * 1.5 + 0.35, 0, 7);
        g.fill();
      }
    };
    draw();
    addEventListener("resize", draw);
    return () => removeEventListener("resize", draw);
  }, []);
  return <canvas ref={ref} className={n.stars} aria-hidden="true" />;
}

/** Звёздочка-блик на золоте: позиция в % объекта, размер, задержка. */
function Spark({ x, y, size, d = 0 }: { x: number; y: number; size: number; d?: number }) {
  return <i className={n.spark} style={{ left: `${x}%`, top: `${y}%`, ["--s" as string]: `${size}px`, ["--d" as string]: `${d}s` }} aria-hidden="true" />;
}

/** Рендер ивентов: картинка с прозрачным фоном, парит (CSS), блики по желанию. */
function Obj({ r, alt, sizes, className, priority = false, children }: { r: EvRender; alt: string; sizes: string; className?: string; priority?: boolean; children?: React.ReactNode }) {
  return (
    <div className={cx(e.obj, className)}>
      <div className={e.float}>
        <Image src={r.src} width={r.w} height={r.h} quality={90} sizes={sizes} priority={priority} alt={alt} />
        {children}
      </div>
    </div>
  );
}

/** Заголовок раздела: надзаголовок, h2 с курсивным словом, подводка. */
function Head({ eyebrow, t, lead, center = false, id }: { eyebrow: string; t: { titlePre: string; titleAccent: string; titlePost: string }; lead?: string; center?: boolean; id?: string }) {
  return (
    <div className={cx(e.head, center && e.center, s.reveal)}>
      <span className={n.eyebrow}>{eyebrow}</span>
      <h2 className={n.h2} id={id}>{t.titlePre}<span className={n.serif}>{t.titleAccent}</span>{t.titlePost}</h2>
      {lead && <p className={n.lead}>{lead}</p>}
    </div>
  );
}

/** QR-код для макета билета: настоящие «глазки» по углам, остальное — постоянный узор (не ведёт никуда). */
const QR_N = 25;
const QR_PATH = (() => {
  let d = "";
  for (let r = 0; r < QR_N; r++)
    for (let c = 0; c < QR_N; c++) {
      let on: boolean;
      const eye = ([[0, 0], [0, QR_N - 7], [QR_N - 7, 0]] as const).find(([r0, c0]) => r >= r0 && r < r0 + 7 && c >= c0 && c < c0 + 7);
      if (eye) {
        const y = r - eye[0], x = c - eye[1];
        on = y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4);
      } else if ((r < 8 && (c < 8 || c >= QR_N - 8)) || (r >= QR_N - 8 && c < 8)) on = false;
      else if (r === 6 || c === 6) on = (r + c) % 2 === 0;
      else on = (r * 31 + c * 17 + r * c * 7) % 11 < 5;
      if (on) d += `M${c} ${r}h1v1h-1z`;
    }
  return d;
})();

function Qr({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox={`-2 -2 ${QR_N + 4} ${QR_N + 4}`} aria-hidden="true" shapeRendering="crispEdges">
      <rect x="-2" y="-2" width={QR_N + 4} height={QR_N + 4} rx="2" fill="#fff" />
      <path d={QR_PATH} fill="#0e1a3a" />
    </svg>
  );
}

export default function EventsInfo() {
  const lang = useLang();
  const t = EVENTS_INFO[lang];
  const reduce = useReducedMotion();

  // Появление блоков при прокрутке (как на главной). Перезапуск при смене языка — блоки создаются заново.
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((x) => {
        if (x.isIntersecting) {
          x.target.classList.add(s.in);
          io.unobserve(x.target);
        }
      }),
      { threshold: 0.12 },
    );
    document.querySelectorAll(`.${e.root} .${s.reveal}:not(.${s.in})`).forEach((el, i) => {
      (el as HTMLElement).style.transitionDelay = `${(i % 4) * 80}ms`;
      io.observe(el);
    });
    return () => io.disconnect();
  }, [lang]);

  return (
    <div className={e.root}>
      <Stars />
      <Hero t={t} />
      <div className={e.audiences}>
        <Switch t={t} reduce={reduce} />
        <section id="students" className={e.anchor} aria-labelledby="students-h">
          <h2 id="students-h" className={e.srOnly}>{t.sw.students}</h2>
          <Types t={t} />
          <Signup t={t} />
          <TicketSec t={t} />
          <Match t={t} />
          <Bot t={t} />
          <Apps t={t} />
          <Portfolio t={t} />
          <How t={t} />
        </section>
        <Organizers t={t} />
      </div>
      <Faq t={t} />
      <Final t={t} />
    </div>
  );
}

function Hero({ t }: { t: T }) {
  const h = t.hero;
  const rest = useRest<HTMLElement>();
  return (
    <header className={e.hero} ref={rest}>
      <div className={cx(n.cl, n.clB, e.cloudB)} aria-hidden="true" />
      <div className={e.scene}>
        <i className={e.halo} aria-hidden="true" />
        <Obj r={EV.medal} alt={h.medalAlt} sizes="(max-width: 980px) 30vw, 14vw" className={e.sMedal}>
          <Spark x={46} y={60} size={34} d={-2.2} />
        </Obj>
        <Obj r={EV.ticket} alt={h.ticketAlt} sizes="(max-width: 980px) 74vw, 34vw" className={e.sTicket} priority>
          <Spark x={18} y={22} size={48} />
          <Spark x={84} y={70} size={36} d={-3.6} />
        </Obj>
        <Obj r={EV.calendar} alt={h.calendarAlt} sizes="(max-width: 980px) 30vw, 14vw" className={e.sCal}>
          <Spark x={70} y={18} size={30} d={-1.2} />
        </Obj>
      </div>
      <div className={cx(n.cl, n.clF, e.cloudF)} aria-hidden="true" />
      <div className={cx(n.wrap, e.heroIn)}>
        <div className={e.copy}>
          <span className={cx(n.eyebrow, e.heroEyebrow)}>{h.eyebrow}</span>
          <h1 className={e.h1}>{h.titlePre}<span className={n.serif}>{h.titleAccent}</span>{h.titlePost}</h1>
          <p className={cx(n.lead, e.heroLead)}>{h.sub}</p>
          <div className={e.btns}>
            <Link href={JOIN} className={cx(n.btn, n.pri, "guest-only")}>{h.cta}<I.ArrowRight size={18} /></Link>
            <Link href="/events" className={cx(n.btn, n.pri, "member-only")}>{h.ctaMember}<I.ArrowRight size={18} /></Link>
            <a href={BOT_EVENTS} target="_blank" rel="noopener noreferrer" className={cx(n.btn, n.ghost)}><I.Send size={18} />{h.bot}</a>
          </div>
          <ul className={e.facts}>
            {h.facts.map((f, i) => (
              <li key={f}><span className={e.factIc}>{[<I.Check key="a" size={14} />, <I.QrIcon key="b" size={14} />, <I.Star key="c" size={14} />][i]}</span>{f}</li>
            ))}
          </ul>
        </div>
      </div>
    </header>
  );
}

/** Переключатель «Ученикам / Организаторам»: липнет к верху, подсветка едет к разделу, который сейчас на экране. */
function Switch({ t, reduce }: { t: T; reduce: boolean }) {
  const [org, setOrg] = useState(false);
  useEffect(() => {
    const el = document.getElementById("organizers");
    if (!el) return;
    let raf = 0;
    const upd = () => {
      raf = 0;
      const on = el.getBoundingClientRect().top < innerHeight * 0.45;
      setOrg((p) => (p === on ? p : on));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(upd); };
    upd();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);
  const go = (id: string) => (ev: React.MouseEvent) => {
    const el = document.getElementById(id);
    if (!el) return;
    ev.preventDefault();
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
  };
  return (
    <div className={e.swWrap}>
      <nav className={e.sw} aria-label={t.sw.label} data-org={org}>
        <i className={e.swThumb} aria-hidden="true" />
        <a href="#students" aria-current={!org ? "true" : undefined} onClick={go("students")}><I.User size={17} />{t.sw.students}</a>
        <a href="#organizers" aria-current={org ? "true" : undefined} onClick={go("organizers")}><I.Flag size={17} />{t.sw.organizers}</a>
      </nav>
    </div>
  );
}

const TYPE_ICONS = [I.Award, I.Keyboard, I.Globe, I.Book, I.Play, I.Users, I.Target, I.Timer];

function Types({ t }: { t: T }) {
  const rest = useRest<HTMLDivElement>();
  return (
    <div className={e.sec}>
      <div className={cx(n.wrap, e.typesTop)}>
        <Head eyebrow={t.types.eyebrow} t={t.types} lead={t.types.text} />
        <div className={e.typesObj} ref={rest}>
          <Obj r={EV.medal} alt={t.types.medalAlt} sizes="(max-width: 860px) 40vw, 220px" className={e.objStatic}>
            <Spark x={40} y={58} size={40} d={-1.4} />
          </Obj>
        </div>
      </div>
      <div className={n.wrap}>
        <ul className={cx(e.types, s.reveal)}>
          {t.types.items.map((it, i) => {
            const Icon = TYPE_ICONS[i];
            return (
              <li key={it.title}>
                <span className={n.ic}><Icon size={20} /></span>
                <b>{it.title}</b>
                <p>{it.text}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Запись: макет листа записи — поля и согласие можно понажимать, «Записаться» ведёт к билету ниже. */
function Signup({ t }: { t: T }) {
  const m = t.signup.mock;
  const [on, setOn] = useState<number[]>([0, 2]);
  const [ok, setOk] = useState(true);
  return (
    <div className={e.sec}>
      <div className={cx(n.wrap, e.split)}>
        <div>
          <Head eyebrow={t.signup.eyebrow} t={t.signup} lead={t.signup.text} />
          <ul className={cx(e.points, s.reveal)}>
            {t.signup.points.map((p) => <li key={p}><I.Check size={16} />{p}</li>)}
          </ul>
        </div>
        <div className={cx(n.panel, e.sheet, s.reveal)} aria-hidden="true">
          <div className={e.sheetTop}>
            <small>{m.title}</small>
            <span className={e.ready}><I.Check size={13} />{m.ready}</span>
          </div>
          <b className={e.sheetEvent}>{m.event}</b>
          <span className={e.label}>{m.share}</span>
          <div className={e.chips}>
            {m.fields.map((f, i) => (
              <button key={f} type="button" tabIndex={-1} data-on={on.includes(i)} onClick={() => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i])}>
                {on.includes(i) && <I.Check size={13} />}{f}
              </button>
            ))}
          </div>
          <button type="button" tabIndex={-1} className={e.consent} data-on={ok} onClick={() => setOk(!ok)}>
            <i>{ok && <I.Check size={13} />}</i>{m.consent}
          </button>
          <a href="#ticket" tabIndex={-1} className={cx(n.btn, n.pri, e.sheetBtn, !ok && e.off)}>{m.btn}</a>
        </div>
      </div>
    </div>
  );
}

function TicketSec({ t }: { t: T }) {
  const m = t.ticket.mock;
  const ref = useRef<HTMLDivElement>(null);
  const [stamp, setStamp] = useState(false);
  // Штамп «участие подтверждено» ставится, когда билет показался на экране.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([x]) => { if (x.isIntersecting) { setTimeout(() => setStamp(true), 700); io.disconnect(); } }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div className={cx(e.sec, e.anchor)} id="ticket">
      <div className={cx(n.wrap, e.split, e.flip)}>
        <div className={cx(e.ticketWrap, s.reveal)} ref={ref} aria-hidden="true">
          <div className={e.ticket}>
            <div className={e.tkTop}>
              <small>{m.head}</small>
              <b>{m.event}</b>
              <span>{m.meta}</span>
            </div>
            <div className={e.tkCut} />
            <div className={e.tkQr}>
              <Qr className={e.qr} />
              <p>{m.hint}</p>
            </div>
            <span className={cx(e.stamp, stamp && e.stampOn)}><I.Check size={16} />{m.done}</span>
          </div>
        </div>
        <div>
          <Head eyebrow={t.ticket.eyebrow} t={t.ticket} lead={t.ticket.text} />
          <ol className={cx(e.steps, s.reveal)}>
            {t.ticket.steps.map((st, i) => <li key={st}><span>{i + 1}</span>{st}</li>)}
          </ol>
        </div>
      </div>
    </div>
  );
}

function Match({ t }: { t: T }) {
  const m = t.match.mock;
  return (
    <div className={e.sec}>
      <div className={n.wrap}>
        <Head eyebrow={t.match.eyebrow} t={t.match} lead={t.match.text} />
        <div className={e.duo}>
          <article className={cx(n.panel, e.card, s.reveal)}>
            <span className={e.cardIc}><I.Target size={20} /></span>
            <h3 className={n.h3}>{t.match.feed.title}</h3>
            <p>{t.match.feed.text}</p>
            <div className={e.row} aria-hidden="true">
              <div className={e.date}><b>12</b><small>{m.month}</small></div>
              <div className={e.rowMain}>
                <div className={e.pills}><span>{m.hackathon}</span><span className={e.pillFor}>{m.forYou}</span></div>
                <b>{m.hackTitle}</b>
                <small>{m.hackMeta}</small>
              </div>
            </div>
          </article>
          <article className={cx(n.panel, e.card, s.reveal)}>
            <span className={cx(e.cardIc, e.cardIcAcc)}><I.Globe size={20} /></span>
            <h3 className={n.h3}>{t.match.online.title}</h3>
            <p>{t.match.online.text}</p>
            <div className={e.row} aria-hidden="true">
              <div className={e.rowMain}>
                <div className={e.pills}><span>{m.contest}</span><span translate="no">Codeforces</span></div>
                <b>{m.contestTitle}</b>
                <div className={e.reasons}>{m.reasons.map((r) => <i key={r}>{r}</i>)}</div>
              </div>
              <span className={e.add}><I.Plus size={14} />{m.add}</span>
            </div>
          </article>
        </div>
        <p className={cx(e.planNote, s.reveal)}><I.MapIcon size={18} />{t.match.plan}</p>
      </div>
    </div>
  );
}

function Bot({ t }: { t: T }) {
  const c = t.bot.chat;
  const rest = useRest<HTMLDivElement>();
  return (
    <div className={e.sec}>
      <div className={cx(n.wrap, e.split, e.flip)}>
        <div className={cx(e.chatWrap, s.reveal)} ref={rest}>
          <Obj r={EV.calendar} alt={t.bot.calendarAlt} sizes="(max-width: 860px) 34vw, 180px" className={e.chatCal}>
            <Spark x={64} y={20} size={30} d={-2} />
          </Obj>
          <div className={e.chat} aria-hidden="true">
            <div className={e.chatHead}><span className={e.chatAva}><I.Logo size={22} /></span><b translate="no">{c.name}</b></div>
            <div className={e.bubble}>
              <b>{c.head}</b>
              <p className={e.bTitle}>{c.title}</p>
              <p className={e.bMeta}>{c.meta}</p>
            </div>
            <div className={e.kb}>
              <span className={e.kbWide}>{c.btns[0]}</span>
              <span>{c.btns[1]}</span>
              <span>{c.btns[2]}</span>
            </div>
          </div>
        </div>
        <div>
          <Head eyebrow={t.bot.eyebrow} t={t.bot} lead={t.bot.text} />
          <ul className={cx(e.cmds, s.reveal)}>
            {t.bot.points.map((p) => {
              const m = p.match(/^(\/\w+)\s+—\s+(.*)$/);
              return <li key={p}>{m ? <><code translate="no">{m[1]}</code><span>{m[2]}</span></> : <><I.Check size={16} /><span>{p}</span></>}</li>;
            })}
          </ul>
          <a href={BOT_EVENTS} target="_blank" rel="noopener noreferrer" className={cx(n.btn, n.ghost, e.mt)}><I.Send size={18} />{t.bot.open}</a>
        </div>
      </div>
    </div>
  );
}

function Apps({ t }: { t: T }) {
  const a = t.apps;
  return (
    <div className={e.sec}>
      <div className={cx(n.wrap, e.split)}>
        <div>
          <Head eyebrow={a.eyebrow} t={a} lead={a.text} />
          <ul className={cx(e.points, s.reveal)}>
            {a.points.map((p) => <li key={p}><I.Check size={16} />{p}</li>)}
          </ul>
        </div>
        <div className={cx(n.panel, e.track, s.reveal)} aria-hidden="true">
          <div className={e.doc}><I.FileDoc size={18} /><span>{a.doc}</span><em>PDF</em></div>
          <ol className={e.status}>
            {a.statuses.map((st, i) => (
              <li key={st} className={i === a.statuses.length - 1 ? e.stNow : undefined}><i><I.Check size={13} /></i>{st}</li>
            ))}
          </ol>
          <div className={e.side}>{a.side.map((x) => <span key={x}>{x}</span>)}</div>
          <div className={e.reply}><small>{a.replyLabel}</small><p>{a.reply}</p></div>
        </div>
      </div>
    </div>
  );
}

function Portfolio({ t }: { t: T }) {
  const p = t.portfolio;
  const rest = useRest<HTMLDivElement>();
  return (
    <div className={e.sec}>
      <div className={n.wrap}>
        <div className={cx(n.panel, e.pf, s.reveal)} ref={rest}>
          <Obj r={EV.portfolio} alt={p.alt} sizes="(max-width: 860px) 56vw, 300px" className={e.pfObj}>
            <Spark x={52} y={36} size={44} d={-1.8} />
          </Obj>
          <div className={e.pfText}>
            <span className={n.eyebrow}>{p.eyebrow}</span>
            <h2 className={n.h2}>{p.titlePre}<span className={n.serif}>{p.titleAccent}</span>{p.titlePost}</h2>
            <p className={n.lead}>{p.text}</p>
            <div className={e.browser} aria-hidden="true">
              <div className={e.url} translate="no">unihelper.net/p/…</div>
              <div className={e.pfLine}>
                <span className={e.pfIc}><I.Award size={18} /></span>
                <div><b>{p.line}</b><small><I.Check size={13} />{p.lineTag}</small></div>
              </div>
            </div>
            <p className={n.note}>{p.note}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function How({ t }: { t: T }) {
  return (
    <div className={e.sec}>
      <div className={n.wrap}>
        <Head eyebrow={t.how.eyebrow} t={t.how} center />
        <ol className={cx(e.how, s.reveal)}>
          {t.how.steps.map((st, i) => (
            <li key={st.title}>
              <span className={cx(e.howNo, i === 3 && e.howGoal)}>{i + 1}</span>
              <b>{st.title}</b>
              <p>{st.text}</p>
            </li>
          ))}
        </ol>
        <div className={cx(e.howCta, s.reveal)}>
          <Link href={JOIN} className={cx(n.btn, n.pri, "guest-only")}>{t.hero.cta}<I.ArrowRight size={18} /></Link>
          <Link href="/events" className={cx(n.btn, n.pri, "member-only")}>{t.hero.ctaMember}<I.ArrowRight size={18} /></Link>
        </div>
      </div>
    </div>
  );
}

function Organizers({ t }: { t: T }) {
  const o = t.org, c = o.cards;
  const rest = useRest<HTMLElement>();
  return (
    <section id="organizers" className={cx(e.org, e.anchor)} aria-labelledby="organizers-h" ref={rest}>
      <div className={cx(n.wrap, e.orgTop)}>
        <div className={s.reveal}>
          <span className={n.eyebrow}>{o.eyebrow}</span>
          <h2 className={n.h2} id="organizers-h">{o.titlePre}<span className={n.serif}>{o.titleAccent}</span>{o.titlePost}</h2>
          <p className={n.lead}>{o.text}</p>
          <div className={e.btns}>
            <a href="#org-form" className={cx(n.btn, n.pri)}>{o.cta}<I.ArrowRight size={18} /></a>
            <a href={BOT_CHAT} target="_blank" rel="noopener noreferrer" className={cx(n.btn, n.ghost)}><I.Send size={18} />{o.bot}</a>
          </div>
        </div>
        <div className={e.orgScene}>
          <i className={e.halo} aria-hidden="true" />
          <Obj r={EV.megaphone} alt={o.megaphoneAlt} sizes="(max-width: 980px) 64vw, 30vw" className={e.sMega}>
            <Spark x={30} y={30} size={44} d={-0.8} />
            <Spark x={78} y={62} size={30} d={-3.2} />
          </Obj>
        </div>
      </div>

      <div className={cx(n.wrap, e.bento)}>
        <article className={cx(n.panel, e.w2, s.reveal)}>
          <span className={e.cardIc}><I.Send size={20} /></span>
          <h3 className={n.h3}>{c.publish.title}</h3>
          <p>{c.publish.text}</p>
          <ol className={e.wizard}>{c.publish.steps.map((x, i) => <li key={x}><span>{i + 1}</span>{x}</li>)}</ol>
          <p className={e.team}><I.Users size={16} />{c.publish.team}</p>
        </article>
        <article className={cx(n.panel, s.reveal)}>
          <span className={cx(e.cardIc, e.cardIcAcc)}><I.Chat size={20} /></span>
          <h3 className={n.h3}>{c.decide.title}</h3>
          <p>{c.decide.text}</p>
          <div className={cx(e.kb, e.kbOrg)} aria-hidden="true">
            {c.decide.btns.map((b, i) => <span key={b} className={cx(i === 0 && e.kbOk, i === 4 && e.kbWide)}>{b}</span>)}
          </div>
        </article>
        <article className={cx(n.panel, e.checkin, s.reveal)}>
          <Obj r={EV.badge} alt={o.badgeAlt} sizes="(max-width: 860px) 40vw, 180px" className={e.badgeObj}>
            <Spark x={50} y={62} size={30} d={-2.6} />
          </Obj>
          <h3 className={n.h3}>{c.checkin.title}</h3>
          <p>{c.checkin.text}</p>
        </article>
        <article className={cx(n.panel, e.w2, s.reveal)}>
          <span className={e.cardIc}><I.ListIcon size={20} /></span>
          <h3 className={n.h3}>{c.form.title}</h3>
          <p>{c.form.text}</p>
          <ul className={e.fields}>{c.form.fields.map((f) => <li key={f}>{f}</li>)}</ul>
        </article>
        <article className={cx(n.panel, s.reveal)}>
          <span className={e.cardIc}><I.FileDoc size={20} /></span>
          <h3 className={n.h3}>{c.docs.title}</h3>
          <p>{c.docs.text}</p>
        </article>
        <article className={cx(n.panel, s.reveal)}>
          <span className={cx(e.cardIc, e.cardIcAcc)}><I.Card size={20} /></span>
          <h3 className={n.h3}>{c.pay.title}</h3>
          <p>{c.pay.text}</p>
        </article>
        <article className={cx(n.panel, s.reveal)}>
          <span className={e.cardIc}><I.Star size={20} /></span>
          <h3 className={n.h3}>{c.portfolio.title}</h3>
          <p>{c.portfolio.text}</p>
        </article>
        <article className={cx(n.panel, e.w3, e.announce, s.reveal)}>
          <div>
            <span className={cx(e.cardIc, e.cardIcAcc)}><I.Bell size={20} /></span>
            <h3 className={n.h3}>{c.announce.title}</h3>
            <p>{c.announce.text}</p>
          </div>
          <div className={e.links} aria-hidden="true">
            {c.announce.links.map((l, i) => <code key={l} translate="no">{i === 0 ? <I.Globe size={16} /> : <I.Send size={16} />}{l}</code>)}
          </div>
        </article>
      </div>

      <div className={cx(n.wrap, e.orgJoin)}>
        <ol className={cx(e.orgSteps, s.reveal)}>
          {o.steps.map((st, i) => (
            <li key={st.title}>
              <span className={cx(e.howNo, i === 3 && e.howGoal)}>{i + 1}</span>
              <div><b>{st.title}</b><p>{st.text}</p></div>
            </li>
          ))}
        </ol>
        <div id="org-form" className={cx(n.panel, e.form, e.anchor, s.reveal)}>
          <h3 className={n.h3}>{o.formTitle}</h3>
          <p className={e.formText}>{o.formText}</p>
          <p className={e.formHint}><I.Spark size={15} />{o.formHint}</p>
          <div className={e.formBody}><PartnerForm /></div>
        </div>
      </div>
    </section>
  );
}

function Faq({ t }: { t: T }) {
  const f = t.faq;
  const group = (title: string, items: { q: string; a: string }[], first: boolean) => (
    <div className={e.faqGroup}>
      <h3>{title}</h3>
      {items.map((x, i) => (
        <details key={x.q} open={first && i === 0}>
          <summary>{x.q}<span className={n.plus} aria-hidden="true"><I.Plus size={16} /></span></summary>
          <p>{x.a}</p>
        </details>
      ))}
    </div>
  );
  return (
    <section id="faq" className={cx(e.sec, e.anchor)}>
      <div className={cx(n.wrap, n.faq)}>
        <div className={s.reveal}>
          <span className={n.eyebrow}>{f.eyebrow}</span>
          <h2 className={n.h2}>{f.title}</h2>
          <a className={cx(n.btn, n.ghost)} href={BOT_CHAT} target="_blank" rel="noopener noreferrer"><I.Send size={18} />{f.write}</a>
        </div>
        <div className={s.reveal}>
          {group(f.students, f.s, true)}
          {group(f.organizers, f.o, false)}
        </div>
      </div>
    </section>
  );
}

function Final({ t }: { t: T }) {
  const f = t.final;
  const rest = useRest<HTMLElement>();
  return (
    <section className={e.final} ref={rest}>
      <div className={e.finalScene}>
        <div className={cx(n.cl, n.clB, e.cloudB2)} aria-hidden="true" />
        <Obj r={EV.ticket} alt="" sizes="(max-width: 860px) 60vw, 300px" className={e.finalObj}>
          <Spark x={24} y={26} size={36} d={-1} />
        </Obj>
        <div className={cx(n.cl, n.clF, e.cloudF2)} aria-hidden="true" />
      </div>
      <div className={cx(n.wrap, e.finalIn)}>
        <h2 className={n.h2}>{f.titlePre}<span className={n.serif}>{f.titleAccent}</span>{f.titlePost}</h2>
        <div className={e.btnsC}>
          <Link href={JOIN} className={cx(n.btn, n.pri, "guest-only")}>{f.cta}<I.ArrowRight size={18} /></Link>
          <Link href="/events" className={cx(n.btn, n.pri, "member-only")}>{f.ctaMember}<I.ArrowRight size={18} /></Link>
          <a href="#organizers" className={cx(n.btn, n.ghost)}>{f.org}</a>
        </div>
        <p className={n.note}>{f.note}</p>
      </div>
    </section>
  );
}
