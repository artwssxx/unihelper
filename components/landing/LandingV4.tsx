"use client";

import ConsentLink from "@/components/ConsentLink";
import Image from "next/image";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import Garland from "@/components/winter/Garland";
import SnowCap from "@/components/winter/SnowCap";
import { useWinter } from "@/lib/useSeason";
import { greetingKind } from "@/lib/season";
import { SOCIAL_LINKS } from "@/lib/site";
import { DayDecor, HeroDecor } from "./Decor";
import EventsBlock from "./EventsBlock";
import { useEffect, useMemo, useRef, useState } from "react";
import * as I from "@/components/icons";
import LogoMark from "@/components/brand/LogoMark";
import { LANDING, LANGS, type Lang } from "@/lib/i18n/landing";
import { setLang, useLang } from "@/lib/i18n/lang";
import s from "./landing.module.css";
import n from "./night.module.css";
import { SKY, SKY_COLORS } from "./vulpeculaSky";

// Главная в новом стиле «ночь над облаками»: объекты — рендеры Blender из public/landing (исходники — brand/render),
// облака плывут двумя слоями, на золоте вспыхивают звёздочки. Блок «Твой путь» — карта неба (vulpeculaSky.ts), стили — landing.module.css.

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
/** Десятичные: в русском и узбекском — запятая («6,5»), в английском — точка. */
const dec = (x: number, lang: Lang) => (lang === "en" ? x.toFixed(1) : x.toFixed(1).replace(".", ","));
const TG_BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "unihelperapp_bot";

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => setR(matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return r;
}

/** Облака секции не плывут, пока секция за экраном. */
/** Карусель на телефоне: какая карточка сейчас видна (по прокрутке) и переход к карточке по точке. */
function useSwipe<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [st, setSt] = useState({ i: 0, n: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const upd = () => {
      const max = el.scrollWidth - el.clientWidth;
      const k = max > 4 ? el.children.length : 0;
      const i = k ? Math.round((el.scrollLeft / max) * (k - 1)) : 0;
      setSt((p) => (p.i === i && p.n === k ? p : { i, n: k }));
    };
    upd();
    el.addEventListener("scroll", upd, { passive: true });
    addEventListener("resize", upd);
    return () => { el.removeEventListener("scroll", upd); removeEventListener("resize", upd); };
  }, []);
  const go = (i: number) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: ((el.scrollWidth - el.clientWidth) * i) / Math.max(1, st.n - 1), behavior: "smooth" });
  };
  return { ref, ...st, go };
}

function Dots({ c }: { c: { i: number; n: number; go: (i: number) => void } }) {
  if (c.n < 2) return null;
  return (
    <div className={n.dots}>
      {Array.from({ length: c.n }, (_, k) => (
        <button key={k} type="button" aria-label={`${k + 1} / ${c.n}`} aria-current={k === c.i} className={k === c.i ? n.dotOn : undefined} onClick={() => c.go(k)} />
      ))}
    </div>
  );
}

function useRest<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.classList.toggle(n.rest, !e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/** Звёздочка-блик: позиция в % объекта, размер, задержка. */
function Spark({ x, y, size, d = 0 }: { x: number; y: number; size: number; d?: number }) {
  return <i className={n.spark} style={{ left: `${x}%`, top: `${y}%`, ["--s" as string]: `${size}px`, ["--d" as string]: `${d}s` }} aria-hidden="true" />;
}

export default function LandingV4() {
  // Язык общий для всего сайта (lib/i18n/lang.ts); лендинг рисует свои тексты сам, без словаря.
  const lang = useLang();
  const t = LANDING[lang];
  const reduce = useReducedMotion();
  const chooseLang = (l: Lang) => setLang(l);

  // Появление блоков при прокрутке. Перезапускается при смене языка: блоки, созданные заново, тоже должны появиться.
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add(s.in);
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.12 },
    );
    document.querySelectorAll(`.${s.reveal}:not(.${s.in})`).forEach((el, i) => {
      (el as HTMLElement).style.transitionDelay = `${(i % 4) * 80}ms`;
      io.observe(el);
    });
    return () => io.disconnect();
  }, [lang]);

  return (
    <div className={cx(s.root, n.root)}>
      <Stars />
      <Nav t={t} lang={lang} chooseLang={chooseLang} />
      <Hero t={t} reduce={reduce} />
      <Playground t={t} lang={lang} />
      <Fit t={t} />
      <Path t={t} reduce={reduce} />
      <Features t={t} reduce={reduce} />
      <Daily t={t} />
      <EventsBlock t={t} />
      <Coins t={t} />
      <Pricing t={t} />
      <Faq t={t} />
      <Cta t={t} />
      <Footer t={t} />
      <MobileCta t={t} />
    </div>
  );
}

type T = (typeof LANDING)["ru"];

/** Телефон: «Оценить профиль» внизу экрана — после первого экрана и до финала (там своя кнопка). */
/** Кнопки на наш Telegram-канал и Instagram (меню, лист меню на телефоне, подвал). */
function Socials({ t, labels = false, className }: { t: T; labels?: boolean; className?: string }) {
  return (
    <div className={cx(n.soc, className)}>
      <a href={SOCIAL_LINKS.telegram} target="_blank" rel="noopener noreferrer" aria-label={t.nav.tg}><I.Send size={18} />{labels && <span>Telegram</span>}</a>
      <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" aria-label={t.nav.ig}><I.Instagram size={18} />{labels && <span>Instagram</span>}</a>
    </div>
  );
}

function MobileCta({ t }: { t: T }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const hero = document.getElementById("top"), fin = document.getElementById("cta");
    if (!hero || !fin) return;
    let heroIn = true, finIn = false;
    const io = new IntersectionObserver((es) => {
      for (const e of es) { if (e.target === hero) heroIn = e.isIntersecting; else finIn = e.isIntersecting; }
      setOn(!heroIn && !finIn);
    });
    io.observe(hero); io.observe(fin);
    return () => io.disconnect();
  }, []);
  return (
    <div className={cx(n.mcta, on && n.mctaOn, "guest-only")} aria-hidden={!on}>
      <Link href="/quiz" className={cx(n.btn, n.pri)} tabIndex={on ? 0 : -1}>{t.hero.cta}<I.ArrowRight size={18} /></Link>
    </div>
  );
}

/** Звёзды на всю страницу — один раз на canvas (и при изменении размера окна). */
function Stars() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      let seed = 7;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio, 2);
      cv.width = w * k; cv.height = h * k;
      const g = cv.getContext("2d");
      if (!g) return;
      g.scale(k, k);
      for (let i = 0, cnt = Math.round((w * h) / 2300); i < cnt; i++) {
        g.globalAlpha = 0.3 + r() * 0.7;
        g.fillStyle = SKY_COLORS[(r() * 5) | 0];
        g.beginPath(); g.arc(r() * w, r() * h, r() ** 3 * 1.5 + 0.35, 0, 7); g.fill();
      }
    };
    draw();
    addEventListener("resize", draw);
    return () => removeEventListener("resize", draw);
  }, []);
  return <canvas ref={ref} className={n.stars} aria-hidden="true" />;
}

function Nav({ t, lang, chooseLang }: { t: T; lang: Lang; chooseLang: (l: Lang) => void }) {
  // Прячется при прокрутке вниз, возвращается при прокрутке вверх.
  const [hide, setHide] = useState(false);
  const [open, setOpen] = useState(false);
  const winter = useWinter();
  // Открытое меню: страница под ним не прокручивается, Escape закрывает.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", key);
    return () => { document.body.style.overflow = prev; removeEventListener("keydown", key); };
  }, [open]);
  const close = () => setOpen(false);
  const langs = (
    <div className={n.lang} role="group" aria-label="Язык / Til / Language" translate="no">
      {LANGS.map((l) => (
        <button key={l.id} aria-pressed={lang === l.id} onClick={() => chooseLang(l.id)}>{l.label}</button>
      ))}
    </div>
  );
  useEffect(() => {
    let last = scrollY;
    const on = () => {
      const y = scrollY;
      if (Math.abs(y - last) < 6) return;
      setHide(y > last && y > 200);
      last = y;
    };
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return (
    <>
    <nav className={cx(n.nav, hide && n.navHide)} aria-label="Главное меню">
      <a href="#top" className={n.brand} aria-label="UniHelper">
        <LogoMark size={32} />
        <span translate="no"><span className="wm-uni">uni</span>Helper</span>
      </a>
      {/* Тот же набор, что в шапке остальных публичных страниц (SiteHeader), и «Демо» для инвесторов. */}
      <div className={n.links}>
        <a href="#features">{t.nav.features}</a>
        <Link href="/events-info">{t.nav.events}</Link>
        <a href="#pricing">{t.nav.pricing}</a>
        <Link href="/courses">{t.nav.courses}</Link>
        <Link href="/blog">{t.nav.blog}</Link>
        <Link href="/team">{t.nav.team}</Link>
        <Link href="/demo">{t.nav.demo}</Link>
      </div>
      <div className={n.navAct}>
        <Socials t={t} className={n.socNav} />
        {langs}
        <span className={n.theme}><ThemeToggle /></span>
        {/* Вошедшему вместо «Войти» и «Начать» — «Кабинет». */}
        <Link href="/login" className={cx(n.btn, n.ghost, n.login, "guest-only")}>{t.nav.login}</Link>
        <Link href="/quiz" className={cx(n.btn, n.pri, "guest-only")}>{t.nav.start}</Link>
        <Link href="/dashboard" className={cx(n.btn, n.pri, "member-only")}>{t.nav.cabinet}</Link>
        <button type="button" className={n.burger} aria-label={t.nav.menu} aria-expanded={open} onClick={() => setOpen(true)}><I.Menu size={20} /></button>
      </div>
      {winter.garland && <Garland className={n.garland} />}
    </nav>
      {/* Лист меню — вне <nav>: у панели есть размытие и сдвиг, внутри неё fixed считался бы от панели, а не от экрана. */}
      {open && (
        <div className={n.sheet} role="dialog" aria-modal="true" aria-label={t.nav.menu}>
          <div className={n.sheetTop}>
            <a href="#top" className={n.brand} onClick={close}><LogoMark size={30} /><span translate="no"><span className="wm-uni">uni</span>Helper</span></a>
            <button type="button" className={n.burger} aria-label={t.nav.close} onClick={close}><I.Close size={20} /></button>
          </div>
          <div className={n.sheetLinks}>
            <a href="#features" onClick={close}>{t.nav.features}<I.ChevronRight size={20} /></a>
            <Link href="/events-info" onClick={close}>{t.nav.events}<I.ChevronRight size={20} /></Link>
            <a href="#pricing" onClick={close}>{t.nav.pricing}<I.ChevronRight size={20} /></a>
            <Link href="/courses" onClick={close}>{t.nav.courses}<I.ChevronRight size={20} /></Link>
            <Link href="/blog" onClick={close}>{t.nav.blog}<I.ChevronRight size={20} /></Link>
            <Link href="/team" onClick={close}>{t.nav.team}<I.ChevronRight size={20} /></Link>
            <Link href="/demo" onClick={close}>{t.nav.demo}<I.ChevronRight size={20} /></Link>
          </div>
          <Socials t={t} labels className={n.socSheet} />
          <div className={n.sheetFoot}>
            <div className={n.sheetRow}>{langs}<span className={n.theme}><ThemeToggle /></span></div>
            <Link href="/login" className={cx(n.btn, n.ghost, "guest-only")} onClick={close}>{t.nav.login}</Link>
            <Link href="/quiz" className={cx(n.btn, n.pri, "guest-only")} onClick={close}>{t.nav.start}</Link>
            <Link href="/dashboard" className={cx(n.btn, n.pri, "member-only")} onClick={close}>{t.nav.cabinet}</Link>
          </div>
        </div>
      )}
    </>
  );
}

function Hero({ t, reduce }: { t: T; reduce: boolean }) {
  const [wi, setWi] = useState(0);
  const fox = useRef<HTMLDivElement>(null);
  const rest = useRest<HTMLElement>();
  const winter = useWinter();
  const greet = winter.greeting ? greetingKind(new Date()) : null;
  useEffect(() => setWi(0), [t]);
  useEffect(() => {
    if (reduce) return;
    // Пока идёт смена дня и ночи (data-dn), слово не меняем: иначе строки сдвигаются и текст на миг двоится.
    const id = setInterval(() => { if (!document.documentElement.dataset.dn) setWi((w) => (w + 1) % t.hero.rot.length); }, 2600);
    return () => clearInterval(id);
  }, [reduce, t]);
  // Лис чуть следит за курсором (без перерисовки React — через CSS-переменные).
  useEffect(() => {
    if (reduce) return;
    const on = (e: PointerEvent) => {
      const el = fox.current;
      if (!el) return;
      const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
      el.style.setProperty("--mx", `${x * 16}px`);
      el.style.setProperty("--my", `${y * 10}px`);
      el.style.setProperty("--mr", `${x * 3}deg`);
    };
    addEventListener("pointermove", on, { passive: true });
    return () => removeEventListener("pointermove", on);
  }, [reduce]);
  return (
    <>
      <header id="top" className={n.hero} ref={rest}>
        <div className={cx(n.cl, n.clB)} aria-hidden="true" />
        <HeroDecor />
        <div className={cx(n.obj, n.fox)} ref={fox}>
          <i className={n.halo} aria-hidden="true" />
          <Image src={winter.decor ? "/landing/fox-winter.webp" : "/landing/fox.webp"} quality={90} width={1476} height={1714} priority sizes="(max-width: 980px) 60vw, 36vw" alt={winter.decor ? t.hero.foxWinterAlt : t.hero.foxAlt} />
          <Spark x={56} y={4} size={54} />
          <Spark x={12} y={42} size={40} d={-2.3} />
          <Spark x={95} y={71} size={34} d={-4.1} />
        </div>
        <div className={cx(n.cl, n.clF)} aria-hidden="true" />
        <div className={cx(n.wrap, n.heroIn)}>
          <div className={n.copy}>
            {/* Строка над заголовком — только зимой, с поздравлением (включается в админке). Золотая звёздочка — мотив блёсток на объектах. */}
            {greet && (
              <p className={n.kicker}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5-.6-5.6-4.9-9.9-10.5-10.5C7.1 11.4 11.4 7.1 12 1.5Z" fill="currentColor" /></svg>
                <span><b>{greet.year}</b> · {greet.kind === "soon" ? t.hero.nySoon : t.hero.nyHappy}</span>
              </p>
            )}
            <h1 className={n.h1}>
              {t.hero.pre}
              {/* Слово страны — своей строкой фиксированной высоты: при смене слова остальные строки не перестраиваются. */}
              <span key={`${wi}-${t.hero.rot[wi]}`} className={n.rot}><span className={n.rotWord}>{t.hero.rot[wi]}</span></span>
              {t.hero.post}
              {t.hero.post && <br />}
              {t.hero.l2pre}
              <span className={n.serif}>{t.hero.accent}</span>
              {t.hero.l2post}
            </h1>
            <p className={n.lead}>{t.hero.sub}</p>
            <div className={n.btns}>
              <Link href="/quiz" className={cx(n.btn, n.pri)}>{t.hero.cta}<I.ArrowRight size={18} /></Link>
              <a href="#path" className={cx(n.btn, n.ghost)}>{t.hero.how}</a>
            </div>
            <Socials t={t} labels className={n.socHero} />
          </div>
        </div>
      </header>
      <div className={n.marquee} aria-hidden="true">
        <div>{[...t.marquee, ...t.marquee, ...t.marquee, ...t.marquee].map((m, i) => <span key={i}>{m}</span>)}</div>
      </div>
    </>
  );
}

function Playground({ t, lang }: { t: T; lang: Lang }) {
  const winter = useWinter();
  const [g, setG] = useState(4.6);
  const [ie, setIe] = useState(6.5);
  const [sa, setSa] = useState(1250);
  const [ac, setAc] = useState(3);
  const [es, setEs] = useState(false);
  const p = t.play;
  const sc = ((g - 3) / 2) * 30 + ((ie - 4) / 5) * 25 + ((sa - 800) / 800) * 20 + (ac / 8) * 15 + (es ? 10 : 0);
  const lvl = sc < 40 ? 0 : sc < 60 ? 1 : sc < 80 ? 2 : 3;
  const arc = (Math.max(4, Math.min(100, sc)) / 100) * 389.6;
  const tip = ie < 6 ? p.tips.ielts : ac < 3 ? p.tips.act : !es ? p.tips.essay : sa < 1300 ? p.tips.sat : p.tips.ok;
  const KIND = { no: n.pNo, real: n.pReal, amb: n.pAmb, high: n.pHigh } as const;
  const P = ({ k }: { k: keyof typeof KIND }) => <span className={cx(n.pill, KIND[k])}>{p.pills[k]}</span>;
  const p1 = ie < 5.5 ? "no" : es && sc >= 60 ? "high" : "real";
  const p2 = ie < 6 ? "no" : sc >= 60 ? "real" : "amb";
  const p3 = ie < 6.5 ? "no" : es && sc >= 75 ? "real" : "amb";
  return (
    <section id="play" className={n.sec}>
      <div className={n.wrap}>
        <div className={cx(n.head, s.reveal)}>
          <span className={n.eyebrow}>{p.eyebrow}</span>
          <h2 className={n.h2}>{p.titlePre}<span className={n.serif}>{p.titleAccent}</span>{p.titlePost}</h2>
        </div>
        <div className={cx(n.panel, n.play, s.reveal)}>
          {winter.caps && <SnowCap seed={1} />}
          <div className={n.sl}>
            <Range id="gpa" label={p.gpa} v={g} set={setG} min={3} max={5} step={0.1} fmt={(x) => dec(x, lang)} />
            <Range id="ielts" label={p.ielts} v={ie} set={setIe} min={4} max={9} step={0.5} fmt={(x) => dec(x, lang)} />
            <Range id="sat" label={p.sat} v={sa} set={setSa} min={800} max={1600} step={10} fmt={(x) => String(x)} />
            <Range id="act" label={p.act} v={ac} set={setAc} min={0} max={8} step={1} fmt={(x) => String(x)} />
            <label className={n.chk}><input type="checkbox" checked={es} onChange={(e) => setEs(e.target.checked)} />{p.essay}</label>
            <p className={n.note}>{p.note}</p>
          </div>
          <div className={n.sum}>
            <div className={n.res}>
              <svg width="136" height="136" viewBox="0 0 150 150" aria-hidden="true">
                <defs><linearGradient id="nt-ring" x1="0" x2="1"><stop offset="0" stopColor="var(--nt-blue)" /><stop offset="1" stopColor="var(--nt-acc)" /></linearGradient></defs>
                <circle cx="75" cy="75" r="62" fill="none" stroke="var(--nt-fill-2)" strokeWidth="12" />
                <circle cx="75" cy="75" r="62" fill="none" stroke="url(#nt-ring)" strokeWidth="12" strokeLinecap="round" transform="rotate(-90 75 75)" strokeDasharray={`${arc} 390`} style={{ transition: "stroke-dasharray .4s" }} />
                <text x="75" y="70" textAnchor="middle" fill="var(--nt-muted)" fontSize="12" fontWeight="700">{p.strength}</text>
                <text x="75" y="92" textAnchor="middle" fill="var(--nt-ink)" fontSize="15" fontWeight="800">{p.levels[lvl]}</text>
              </svg>
              <div className={n.tip}><b>{p.improve}</b><p aria-live="polite">{tip}</p></div>
            </div>
          </div>
          <div className={n.pg}>
            <div className={n.progs}>
              <div className={n.prog}><div><b>{p.p1}</b><small>{p.p1s}</small></div><div className={n.pills}><P k={p1} /><span className={cx(n.pill, n.pBack)}>{p.pills.backup}</span></div></div>
              <div className={n.prog}><div><b>{p.p2}</b><small>{p.p2s}</small></div><div className={n.pills}><P k={p2} /></div></div>
              <div className={n.prog}><div><b>{p.p3}</b><small>{p.p3s}</small></div><div className={n.pills}><P k={p3} /></div></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Range(props: { id: string; label: string; v: number; set: (x: number) => void; min: number; max: number; step: number; fmt: (x: number) => string }) {
  return (
    <label htmlFor={props.id} className={n.rng}>
      <span><span>{props.label}</span><output>{props.fmt(props.v)}</output></span>
      <input id={props.id} type="range" min={props.min} max={props.max} step={props.step} value={props.v} onChange={(e) => props.set(Number(e.target.value))} />
    </label>
  );
}

function Fit({ t }: { t: T }) {
  const { caps } = useWinter();
  const swF = useSwipe<HTMLDivElement>();
  return (
    <section className={n.sec}>
      <DayDecor v="fit" />
      <div className={n.wrap}>
        <div className={s.reveal}>
          <span className={n.eyebrow}>{t.fit.eyebrow}</span>
          <h2 className={n.h2}>{t.fit.titlePre}<span className={n.serif}>{t.fit.titleAccent}</span>{t.fit.titlePost}</h2>
          <p className={n.lead}>{t.fit.text}</p>
        </div>
        {/* Три карточки в ряд: всё читается сразу, при наведении карточка приподнимается на месте. */}
        <div ref={swF.ref} className={cx(n.cards, s.reveal)}>
          {t.fit.cards.map((c, i) => (
            <article key={c.title} className={n.card}>{caps && <SnowCap seed={i} />}<small>0{i + 1}</small><h3>{c.title}</h3><p>{c.text}</p></article>
          ))}
        </div>
        <Dots c={swF} />
      </div>
    </section>
  );
}

/** Номер шага у звезды — с той стороны, где нет линий (сдвиг x, y в координатах карты). */
const NUM_AT: [number, number][] = [[20, -14], [-20, -14], [20, -14], [-20, -14], [-14, 38]];
/** Подпись шага у звезды (компьютер) — со стороны, куда не уходят линии: под звездой, справа выше центра, слева ниже центра. */
const PIN: ("below" | "right" | "left")[] = ["below", "right", "left", "right", "below"];
/** Доля пути по линии фигуры, на которой линия доходит до каждой звезды. */
const STAR_AT = (() => {
  const m = SKY.main;
  const seg = m.slice(1).map(([x, y], i) => Math.hypot(x - m[i][0], y - m[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  let acc = 0;
  return [0, ...seg.map((l) => (acc += l) / total)];
})();
/** Метеоры: место старта (% секции), задержка и длительность цикла — пролетают изредка и в разное время. */
const METEORS = [
  { left: "78%", top: "12%", delay: "2s", dur: "11s" },
  { left: "40%", top: "6%", delay: "7.5s", dur: "14s" },
  { left: "92%", top: "38%", delay: "12s", dur: "17s" },
];

function Path({ t, reduce }: { t: T; reduce: boolean }) {
  const road = useRef<SVGPathElement>(null);
  const sec = useRef<HTMLElement>(null);
  const field = useRef<SVGGElement>(null);
  const stars = useRef<(SVGGElement | null)[]>([]);
  const pins = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const r = road.current, w = sec.current;
    if (!r || !w) return;
    const L = r.getTotalLength();
    r.style.strokeDasharray = String(L);
    let raf = 0;
    const draw = () => {
      raf = 0;
      const b = w.getBoundingClientRect();
      // Линия рисуется, пока секция проходит экран; звёзды Лисички загораются, когда линия до них доходит.
      const p = reduce ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.8 - b.top) / (b.height * 0.75)));
      r.style.strokeDashoffset = String(L * (1 - p));
      stars.current.forEach((g, i) => g?.classList.toggle(s.lit, p >= STAR_AT[i] - 0.001));
      pins.current.forEach((el, i) => el?.classList.toggle(s.lit, p >= STAR_AT[i] - 0.001));
      // Лёгкий параллакс: дальние звёзды чуть отстают от прокрутки.
      if (field.current && !reduce) field.current.style.transform = `translateY(${Math.round((b.top / innerHeight) * 24)}px)`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(draw); };
    draw();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, [reduce]);
  const d = "M" + SKY.main.map(([x, y]) => `${x} ${y}`).join(" L");
  const nm = t.path.names;
  return (
    <section id="path" className={s.skySec} ref={sec}>
      {/* Небо всей секции: настоящие звёзды вокруг Лисички (components/landing/vulpeculaSky.ts, d3-celestial). */}
      <svg className={s.skySvg} viewBox={`0 0 ${SKY.W} ${SKY.H}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
        <defs>
          <radialGradient id="skyGlow">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="0.25" stopColor="#cfdcff" stopOpacity="0.45" />
            <stop offset="1" stopColor="#cfdcff" stopOpacity="0" />
          </radialGradient>
          <filter id="skyMw" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="26" /></filter>
        </defs>
        <g filter="url(#skyMw)" fill="#b9c8ff">
          {SKY.milky.map((p, i) => (p ? <path key={i} d={p} opacity={0.06 + i * 0.035} /> : null))}
        </g>
        <g ref={field} className={s.skyField}>
          <g className={s.skyGrid}>
            {SKY.grid.map(([, , p], i) => <path key={i} d={p} />)}
            {SKY.grid.map(([k, label, , lx, ly], i) => (k === "dec" ? <text key={`l${i}`} x={lx - 6} y={ly} textAnchor="end">{label}</text> : null))}
          </g>
          <g className={s.skyNeighbor}>
            {[...SKY.neighbors.Sge, ...SKY.neighbors.Cyg].map((p, i) => <path key={i} d={p} />)}
            <text x={960} y={445} textAnchor="end">{nm.cyg}</text>
          </g>
          {SKY.bg.map(([x, y, r, c], i) => {
            const tw = r > 1.3 && i % 3 === 0;
            return <circle key={i} cx={x} cy={y} r={r} fill={SKY_COLORS[c]} className={tw ? s.tw : undefined} style={tw ? { animationDelay: `${(i * 0.37) % 6}s`, animationDuration: `${3.5 + (i % 5)}s` } : undefined} />;
          })}
          <text className={s.skyStarName} x={SKY.albireo[0] + 14} y={SKY.albireo[1] + 5}>{nm.albireo}</text>
        </g>
        <g className={s.skyFigLayer}>
          <path d={d} fill="none" className={s.skyFigFaint} />
          <path ref={road} d={d} fill="none" className={s.skyFig} />
          {SKY.main.map(([x, y, r, c], i) => (
            <g key={i} ref={(el) => { stars.current[i] = el; }} className={s.skyStar} style={{ transformOrigin: `${x}px ${y}px` }}>
              <circle cx={x} cy={y} r={r * 11} fill="url(#skyGlow)" className={s.skyHalo} />
              <circle cx={x} cy={y} r={r * 2.3} fill={SKY_COLORS[c]} />
            </g>
          ))}
          <text className={s.skyConst} x={SKY.main[0][0] - 60} y={SKY.main[0][1] - 90}>{nm.fox}</text>
        </g>
      </svg>
      {/* Компьютер: шаги — короткими подписями прямо у звёзд (координаты холста → доля ширины секции). */}
      {t.path.steps.map((st, i) => {
        const [x, y] = SKY.main[i];
        return (
          <div
            key={st.title}
            ref={(el) => { pins.current[i] = el; }}
            className={cx(s.skyPin, s[`pin_${PIN[i]}`])}
            style={{ left: `calc(${x / 16}cqw)`, top: `calc(${y / 16}cqw)` }}
          >
            <span className={cx(s.stepNo, i === 4 && s.stepGoal)}>{i + 1}</span>
            <div>
              <b>{st.title}</b>
              <span>{st.short}</span>
              <i>{nm.stars[i]}</i>
            </div>
          </div>
        );
      })}
      {METEORS.map((m, i) => <span key={i} className={s.meteor} style={{ left: m.left, top: m.top, animationDelay: m.delay, animationDuration: m.dur }} />)}

      <div className={cx(s.wrap, s.skyHead)}>
        <div className={s.reveal} style={{ textAlign: "center", maxWidth: 760, margin: "0 auto" }}>
          <div className={cx(n.eyebrow, n.skyEyebrow)}>{t.path.eyebrow}</div>
          <h2 className={n.h2}>{t.path.titlePre}<span className={cx(n.serif, n.skySerif)}>{t.path.titleAccent}</span>.</h2>
        </div>
      </div>

      {/* Телефон: фигура Лисички отдельной картинкой между заголовком и шагами. */}
      <svg className={s.skyMini} viewBox="220 450 1150 620" aria-hidden="true">
        <path d={d} fill="none" className={s.skyFig} />
        {SKY.main.map(([x, y, r, c], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={r * 13} fill="url(#skyGlow)" />
            <circle cx={x} cy={y} r={r * 3.2} fill={SKY_COLORS[c]} />
            <text className={s.skyMiniNum} x={x + NUM_AT[i][0] * 1.8} y={y + NUM_AT[i][1] * 1.7} textAnchor={NUM_AT[i][0] < 0 ? "end" : "start"}>{i + 1}</text>
          </g>
        ))}
      </svg>

      <div className={cx(s.wrap, s.skyFoot)}>
        <ol className={s.skyLegend}>
          {t.path.steps.map((st, i) => (
            <li key={st.title}>
              <span className={cx(s.stepNo, i === 4 && s.stepGoal)}>{i + 1}</span>
              <div>
                <h4>{st.title}</h4>
                <p>{st.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className={s.skyNote}>{t.path.sky}</p>
      </div>
    </section>
  );
}

const QR_CELLS = Array.from({ length: 49 }, (_, i) => {
  const r = Math.floor(i / 7), c = i % 7;
  const fixed = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
  return fixed || (i * 7 + 3) % 5 < 3;
});

function Features({ t, reduce }: { t: T; reduce: boolean }) {
  const f = t.features;
  const swB = useSwipe<HTMLDivElement>();
  const [hard, setHard] = useState(false);
  const [time, setTime] = useState(18 * 60 + 42);
  const [typed, setTyped] = useState(0);
  const [checked, setChecked] = useState(0);
  const typingRef = useRef<HTMLDivElement>(null);
  const [typingOn, setTypingOn] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setTime((x) => (x > 0 ? x - 1 : 18 * 60 + 42)), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const id = setInterval(() => setChecked((c) => (c >= 4 ? 0 : c + 1)), 1300);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const el = typingRef.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setTypingOn(true); io.disconnect(); } });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => setTyped(0), [f.advisor.a]);
  useEffect(() => {
    if (!typingOn) return;
    if (reduce) return setTyped(f.advisor.a.length);
    const done = typed >= f.advisor.a.length;
    const id = setTimeout(() => setTyped(done ? 0 : typed + 1), done ? 4000 : 35);
    return () => clearTimeout(id);
  }, [typingOn, typed, reduce, f.advisor.a]);

  const mm = `${String(Math.floor(time / 60)).padStart(2, "0")}:${String(time % 60).padStart(2, "0")}`;

  return (
    <section id="features" className={n.sec}>
      <DayDecor v="features" />
      <div className={n.wrap}>
        <div className={cx(n.head, s.reveal)}>
          <span className={n.eyebrow}>{f.eyebrow}</span>
          <h2 className={n.h2}>{f.titlePre}<span className={n.serif}>{f.titleAccent}</span>{f.titlePost}</h2>
        </div>
        {/* Разделы кабинета гостю закрыты (экран входа), поэтому карточки ведут на анкету; ивенты — на открытую страницу /events-info. */}
        <div ref={swB.ref} className={n.bento}>
          <div className={cx(n.panel, n.w2, n.mock, s.reveal)}>
            <div>
              <h3 className={n.h3}>{f.mocks.title}</h3>
              <p>{f.mocks.text}</p>
              <div className={n.tog} role="group" aria-label={f.mocks.title}>
                <button aria-pressed={!hard} onClick={() => setHard(false)}>{f.mocks.light}</button>
                <button aria-pressed={hard} onClick={() => setHard(true)}>{f.mocks.hard}</button>
              </div>
              <div><Link href="/quiz" className={n.more}>{f.mocks.cta}<I.ArrowRight size={16} /></Link></div>
            </div>
            <div className={cx(n.screen, hard && n.screenHard)}>
              <div className={n.screenTop}><span className={n.tag}>{hard ? f.mocks.hardTag : f.mocks.lightTag}</span><span className={n.timer}>{mm}</span></div>
              <small>{f.mocks.progress}</small>
              <div className={n.bar}><i /></div>
              <small>{hard ? f.mocks.hardNote : f.mocks.lightNote}</small>
            </div>
          </div>

          <Link href="/quiz" className={cx(n.panel, s.reveal)}>
            <h3 className={n.h3}>{f.advisor.title}</h3>
            <p>{f.advisor.text}</p>
            <div className={cx(n.bubble, n.me)}>{f.advisor.q}</div>
            <div className={n.bubble} ref={typingRef}>{f.advisor.a.slice(0, typed)}{typed < f.advisor.a.length ? "▍" : ""}</div>
          </Link>

          <Link href="/quiz" className={cx(n.panel, s.reveal)}>
            <h3 className={n.h3}>{f.roadmap.title}</h3>
            <p>{f.roadmap.text}</p>
            <ul className={n.checks}>
              {f.roadmap.checks.map((c, i) => (
                <li key={c} className={cx(i < checked && n.done)}><i>{i < checked && <I.Check size={13} />}</i>{c}</li>
              ))}
            </ul>
          </Link>

          <Link href="/events-info" className={cx(n.panel, s.reveal)}>
            <h3 className={n.h3}>{f.events.title}</h3>
            <p>{f.events.text}</p>
            <div className={n.ticket}>
              <div className={n.qr} aria-hidden="true">{QR_CELLS.map((on, i) => <i key={i} className={on ? undefined : n.o} />)}</div>
              <div><b>{f.events.event}</b><small>{f.events.ticket}</small></div>
            </div>
          </Link>

          <Link href="/quiz" className={cx(n.panel, s.reveal)}>
            <h3 className={n.h3}>{f.portfolio.title}</h3>
            <p>{f.portfolio.text}</p>
            <div className={n.browser}>
              <div className={n.url} translate="no">unihelper.uz/p/aziz</div>
              <div className={n.bbody}>
                <div className={n.who}><span className={n.ava} /><div><b translate="no">Азиз К.</b><small>{f.portfolio.bio}</small></div></div>
                <div className={n.blocks}><i /><i /><i /></div>
              </div>
            </div>
          </Link>
        </div>
        <Dots c={swB} />
      </div>
    </section>
  );
}

/** «Готовься каждый день»: разделы кабинета, которых нет в сетке выше, — плотным списком. Гостю они закрыты — ведём на анкету. */
function Daily({ t }: { t: T }) {
  const m = t.more, f = t.features;
  const items = [
    { k: "speaking", Icon: I.Mic, it: m.speaking, href: "/quiz" },
    { k: "diary", Icon: I.Book, it: m.diary, href: "/quiz" },
    { k: "flash", Icon: I.Cards, it: m.flash, href: "/quiz" },
    { k: "lessons", Icon: I.Play, it: f.lessons, href: "/courses" },
    { k: "community", Icon: I.Users, it: m.community, href: "/quiz" },
    { k: "parents", Icon: I.Shield, it: m.parents, href: "/quiz" },
    { k: "local", Icon: I.Globe, it: f.local, href: "/quiz?country=UZ" },
    { k: "review", Icon: I.Star, it: m.review, href: "/quiz" },
  ];
  const half = Math.ceil(items.length / 2);
  const col = (list: typeof items) => (
    <ul>
      {list.map(({ k, Icon, it, href }) => (
        <li key={k}><Link href={href}><span className={n.ic}><Icon size={20} /></span><div><b>{it.title}</b><p>{it.text}</p></div></Link></li>
      ))}
    </ul>
  );
  return (
    <section id="more" className={n.sec}>
      <DayDecor v="daily" />
      <div className={n.wrap}>
        <div className={cx(n.head, s.reveal)}>
          <span className={n.eyebrow}>{m.eyebrow}</span>
          <h2 className={n.h2}>{m.titlePre}<span className={n.serif}>{m.titleAccent}</span>{m.titlePost}</h2>
        </div>
        <div className={cx(n.daily, s.reveal)}>{col(items.slice(0, half))}{col(items.slice(half))}</div>
      </div>
    </section>
  );
}

/** UniCoins и награды: монета стоит в облаках, при прокрутке ко второму абзацу её сменяет кубок. */
function Coins({ t }: { t: T }) {
  const c = t.coins;
  const rest = useRest<HTMLElement>();
  const b1 = useRef<HTMLElement>(null), b2 = useRef<HTMLElement>(null);
  // Монета → ключ идёт за прокруткой (--sw от 0 до 1), а не переключается по порогу: плавно в обе стороны, без рывков.
  useEffect(() => {
    const el = b2.current, sec = el?.closest("section") as HTMLElement | null;
    if (!el || !sec) return;
    let raf = 0, on = false;
    const upd = () => {
      raf = 0;
      const vh = innerHeight, top = el.getBoundingClientRect().top;
      const p = Math.min(1, Math.max(0, (vh * 0.8 - top) / (vh * 0.5)));
      sec.style.setProperty("--sw", (p * p * (3 - 2 * p)).toFixed(3));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(upd); };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !on) { on = true; addEventListener("scroll", onScroll, { passive: true }); upd(); }
      else if (!e.isIntersecting && on) { on = false; removeEventListener("scroll", onScroll); }
    });
    io.observe(sec);
    return () => { io.disconnect(); removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);
  return (
    <section id="coins" className={n.coins} ref={rest}>
      <div className={n.stage}>
        <div className={cx(n.cl, n.clB)} aria-hidden="true" />
        <div className={cx(n.obj, n.item, n.coin)}>
          <div className={n.floaty}>
            <Image src="/landing/coin.webp" quality={90} width={1242} height={1370} sizes="30vw" alt={c.coinAlt} />
            <Spark x={24} y={13} size={52} /><Spark x={80} y={62} size={34} d={-3} />
          </div>
        </div>
        <div className={cx(n.obj, n.item, n.cup)}>
          <div className={n.floaty}>
            <Image src="/landing/key.webp" quality={90} width={1130} height={1388} sizes="30vw" alt={c.keyAlt} />
            <Spark x={15} y={8} size={48} d={-1} /><Spark x={89} y={30} size={30} d={-4} />
          </div>
        </div>
        <div className={cx(n.cl, n.clF)} aria-hidden="true" />
      </div>
      <div className={cx(n.wrap, n.texts)}>
        <article ref={b1}>
          {/* на телефоне — без липкой сцены и смены по прокрутке: картинка прямо над текстом */}
          <div className={n.mobObj} aria-hidden="true"><Image src="/landing/coin.webp" quality={90} width={1242} height={1370} sizes="60vw" alt="" /></div>
          <span className={n.chip}>{c.chip1}</span>
          <h2 className={n.h2}>{c.title1Pre}<span className={n.serif}>{c.title1Accent}</span>.</h2>
          <p>{t.more.coins.text}</p>
          <div className={n.stats}><div><b>{c.stat1}</b><span>{c.stat1s}</span></div><div><b>{c.stat2}</b><span>{c.stat2s}</span></div></div>
        </article>
        <article ref={b2}>
          <div className={n.mobObj} aria-hidden="true"><Image src="/landing/key.webp" quality={90} width={1130} height={1388} sizes="60vw" alt="" /></div>
          <span className={n.chip}>{c.chip2}</span>
          <h2 className={n.h2}>{c.title2Pre}<span className={n.serif}>{c.title2Accent}</span>.</h2>
          <p>{c.text2}</p>
        </article>
      </div>
    </section>
  );
}

// Куда ведут кнопки тарифов: Free — анкета, Pro — регистрация (3 дня Pro бесплатно) и тарифы, Школам — заявка партнёра.
const PLAN_HREF = ["/quiz", "/quiz?next=/pricing", "/demo#partners"];

function Pricing({ t }: { t: T }) {
  const { caps } = useWinter();
  const swP = useSwipe<HTMLDivElement>();
  return (
    <section id="pricing" className={n.sec}>
      <DayDecor v="pricing" />
      <div className={n.wrap}>
        <div className={cx(n.head, s.reveal)}>
          <span className={n.eyebrow}>{t.pricing.eyebrow}</span>
          <h2 className={n.h2}>{t.pricing.titlePre}<span className={n.serif}>{t.pricing.titleAccent}</span>.</h2>
        </div>
        <div ref={swP.ref} className={n.plans}>
          {t.pricing.plans.map((p, i) => (
            <div key={i} className={cx(n.panel, n.plan, i === 1 && n.pop, s.reveal)}>
              {caps && <SnowCap seed={i + 1} />}
              {i === 1 && <span className={n.popl}>{t.pricing.popular}</span>}
              <h3>{p.name}</h3>
              <div className={n.amt}>{p.amt}</div>
              {p.per && <div className={n.per}>{p.per}</div>}
              {p.promo && <p className={n.promo}>{p.promo}</p>}
              <ul>{p.items.map((x) => <li key={x}>{x}</li>)}</ul>
              {i === 1 && <div className={n.orcoins}><Image src="/landing/coin.webp" quality={90} width={34} height={38} alt="" />{t.pricing.orCoins}</div>}
              <Link href={PLAN_HREF[i]} className={cx(n.btn, i === 1 ? n.pri : n.ghost)}>{p.cta}</Link>
            </div>
          ))}
        </div>
        <Dots c={swP} />
      </div>
    </section>
  );
}

function Faq({ t }: { t: T }) {
  return (
    <section id="faq" className={n.sec}>
      <div className={cx(n.wrap, n.faq)}>
        <div className={s.reveal}>
          <span className={n.eyebrow}>{t.faq.eyebrow}</span>
          <h2 className={n.h2}>{t.faq.title}</h2>
          <a className={cx(n.btn, n.ghost)} href={`https://t.me/${TG_BOT}`} target="_blank" rel="noreferrer"><I.Send size={18} />{t.faq.write}</a>
        </div>
        <div className={s.reveal}>
          {t.faq.items.map((f, i) => (
            <details key={i} open={i === 0}>
              <summary>{f.q}<span className={n.plus} aria-hidden="true"><I.Plus size={16} /></span></summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Cta({ t }: { t: T }) {
  const [c, setC] = useState<string | null>(null);
  const winter = useWinter();
  const label = useMemo(() => t.cta.countries.find((x) => x.id === c)?.label, [c, t]);
  const rest = useRest<HTMLElement>();
  return (
    <section id="cta" className={n.final} ref={rest}>
      <DayDecor v="final" />
      <div className={n.scene}>
        <div className={cx(n.cl, n.clB)} aria-hidden="true" />
        <div className={cx(n.obj, n.letter)}>
          <div className={n.floaty}>
            <Image src={winter.decor ? "/landing/letter-gift.webp" : "/landing/letter.webp"} quality={90} width={1245} height={1095} sizes="(max-width: 860px) 70vw, 26vw" alt={t.cta.letterAlt} />
            <Spark x={47} y={58} size={40} /><Spark x={88} y={16} size={28} d={-3} />
          </div>
        </div>
        <div className={cx(n.cl, n.clF)} aria-hidden="true" />
      </div>
      <div className={cx(n.wrap, n.finalIn)}>
        <h2 className={n.h2}>{t.cta.titlePre}<span className={n.serif}>{t.cta.titleAccent}</span>{t.cta.titlePost}</h2>
        <div className={n.countries} role="group">
          {t.cta.countries.map((x) => (
            <button key={x.id} aria-pressed={c === x.id} onClick={() => setC(c === x.id ? null : x.id)}>{x.label}</button>
          ))}
        </div>
        <Link href={c ? `/quiz?country=${c}` : "/quiz"} className={cx(n.btn, n.pri)}>
          {label ? t.cta.goFor.replace("{c}", label) : t.cta.go}
          <I.ArrowRight size={18} />
        </Link>
        <p className={n.note}>{t.cta.note}</p>
      </div>
    </section>
  );
}

function Footer({ t }: { t: T }) {
  return (
    <footer className={n.foot}>
      <div className={cx(n.wrap, n.fgrid)}>
        <div>
          <div className={n.brand}><LogoMark size={30} /><span translate="no"><span className="wm-uni">uni</span>Helper</span></div>
          <p>{t.footer.tagline}</p>
          <Socials t={t} className={n.socFoot} />
        </div>
        {/* Колонки — как в SiteFooter остальных публичных страниц. Разделы кабинета гостю закрыты — туда не ведём. */}
        <div>
          <h4>{t.footer.product}</h4>
          <a href="#features">{t.nav.features}</a>
          <a href="#pricing">{t.nav.pricing}</a>
          <a href="#faq">{t.nav.faq}</a>
          <Link href="/events-info">{t.nav.events}</Link>
          <Link href="/courses">{t.nav.courses}</Link>
          <Link href="/blog">{t.nav.blog}</Link>
          <Link href="/login" className="guest-only">{t.nav.login}</Link>
          <ConsentLink />
        </div>
        <div>
          <h4>{t.footer.partners}</h4>
          <Link href="/demo#partners">{t.footer.schools}</Link>
          <Link href="/demo#partners">{t.footer.unis}</Link>
          <Link href="/events-info#organizers">{t.footer.organizers}</Link>
          <Link href="/demo">{t.footer.investors}</Link>
        </div>
        <div>
          <h4>{t.footer.company}</h4>
          <Link href="/team">{t.footer.team}</Link>
          <Link href="/privacy">{t.footer.privacy}</Link>
          <Link href="/demo#partners">{t.footer.contacts}</Link>
        </div>
      </div>
      <div className={n.giant} aria-hidden="true" translate="no"><span>uni</span>Helper</div>
      <p className={n.copyr}>© 2026 UniHelper</p>
    </footer>
  );
}
