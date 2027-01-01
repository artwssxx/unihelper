"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getLang } from "@/lib/i18n/lang";
import { seasonAllowed } from "@/lib/season";

// Новогоднее поздравление 2027 при входе на сайт: табло вылетов «Рейс UH2027 Ташкент → 2027».
// До полуночи (по Ташкенту) — обратный отсчёт перекидными цифрами; в полночь — взлёт бумажного самолётика,
// табло перекидывается на «2027», поздравление — и сайт открывается сам. Один раз на человека (localStorage), до 2 января.

const NY = Date.UTC(2026, 11, 31, 19, 0, 0); // 1 января 2027, 00:00 Ташкент
const UNTIL = NY + 2 * 86400000;
const KEY = "uh-ny-2027";

const TEXT = {
  ru: { rows: [["GR26", "Гранты", "По плану"], ["IE80", "IELTS 8.0", "По плану"], ["AD27", "Зачисление", "Задержек нет"]], flight: "Рейс", from: "Ташкент", status: "Статус", boarding: "Идёт посадка", departed: "Вылетел", left: "До вылета в 2027", title: "С Новым годом!", wish: "Пусть 2027-й станет годом твоего зачисления: сильных баллов, смелых заявок и писем, которые начинаются со слова «Поздравляем».", team: "Команда UniHelper", open: "Открыть сайт", h: "ч", m: "мин", s: "сек" },
  uz: { rows: [["GR26", "Grantlar", "Reja bo‘yicha"], ["IE80", "IELTS 8.0", "Reja bo‘yicha"], ["AD27", "Qabul", "Kechikishsiz"]], flight: "Reys", from: "Toshkent", status: "Holat", boarding: "Chiqish davom etmoqda", departed: "Uchib ketdi", left: "2027-ga uchishgacha", title: "Yangi yilingiz bilan!", wish: "2027-yil sizning qabul yilingiz bo‘lsin: yuqori ballar, dadil arizalar va «Tabriklaymiz» so‘zi bilan boshlanadigan xatlar.", team: "UniHelper jamoasi", open: "Saytni ochish", h: "soat", m: "daq", s: "son" },
  en: { rows: [["GR26", "Scholarships", "On time"], ["IE80", "IELTS 8.0", "On time"], ["AD27", "Admission", "No delays"]], flight: "Flight", from: "Tashkent", status: "Status", boarding: "Now boarding", departed: "Departed", left: "Departure to 2027 in", title: "Happy New Year!", wish: "May 2027 be the year you get in: strong scores, bold applications and letters that begin with “Congratulations”.", team: "The UniHelper team", open: "Open the site", h: "h", m: "min", s: "sec" },
};

const pad = (n: number) => String(n).padStart(2, "0");

function Flaps({ text, big = false, delay = 0 }: { text: string; big?: boolean; delay?: number }) {
  return (
    <span className="inline-flex gap-[3px]" aria-hidden>
      {text.split("").map((ch, i) => (
        <span key={`${i}-${ch}`} className={`ny-flap ${big ? "ny-flap-big" : ""}`} style={delay ? { animationDelay: `${delay + i * 70}ms` } : undefined}>{ch}</span>
      ))}
    </span>
  );
}

/** Искры, падающие сверху (позиции фиксированные — без случайности при отрисовке). */
const SPARKS = [6, 14, 23, 31, 38, 47, 55, 62, 70, 77, 85, 93].map((left, i) => ({ left, delay: (i * 0.73) % 5, dur: 5 + ((i * 1.7) % 4), size: i % 3 === 0 ? 4 : 2.5 }));

/** Взлётная полоса: огни бегут к горизонту, бумажный самолётик ждёт и покачивается. */
function Runway() {
  return (
    <svg className="ny-runway" viewBox="0 0 400 90" aria-hidden>
      <path d="M0,80 L400,80" className="ny-strip" />
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={20 + i * 32} cy={80} r={3} className="ny-light" style={{ animationDelay: `${i * 0.12}s` }} />
      ))}
      <g className="ny-wait">
        <path d="M60,62 L104,72 L60,80 L70,72 Z" className="ny-plane-fill" />
        <path d="M70,72 L104,72" className="ny-plane-fold" />
      </g>
    </svg>
  );
}

export default function NewYearIntro() {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  const [lang, setLang] = useState<keyof typeof TEXT>("ru");
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const t = Date.now();
    // На uniMUNs — своё поздравление (MunNewYear), общее не показываем.
    if (t > UNTIL || !seasonAllowed(path) || path.startsWith("/mocks/") || path.startsWith("/muns") || window.location.hostname.startsWith("mun.")) return;
    try {
      // Один раз на человека: отметка в localStorage ставится сразу при показе (перезагрузка не повторяет).
      if (localStorage.getItem(KEY) || sessionStorage.getItem(KEY)) return;
      localStorage.setItem(KEY, "1");
    } catch {
      /* без хранилища — показываем */
    }
    const l = getLang();
    setLang(l === "uz" || l === "en" ? l : "ru");
    setNow(t);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [open]);

  const after = now >= NY;
  useEffect(() => {
    if (!open || !after) return;
    const id = setTimeout(() => close(), 9000);
    return () => clearTimeout(id);
  }, [open, after]);

  function close() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ничего */
    }
    setLeaving(true);
    setTimeout(() => setOpen(false), 700);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const t = TEXT[lang];
  const left = Math.max(0, Math.ceil((NY - now) / 1000));
  const hh = Math.floor(left / 3600), mm = Math.floor((left % 3600) / 60), ss = left % 60;

  return (
    <div role="dialog" aria-modal="true" aria-label={t.title} className={`ny-root app-chrome ${leaving ? "ny-leave" : ""}`} translate="no">
      <div className="ny-stars" aria-hidden />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {SPARKS.map((p, i) => (
          <span key={i} className="ny-spark" style={{ left: `${p.left}%`, width: p.size, height: p.size, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }} />
        ))}
      </div>
      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center gap-7 px-4 py-10 text-center">
        <div className="ny-board w-full">
          <div className="ny-row ny-head">
            <span>{t.flight}</span><span className="text-right sm:text-left">{t.status}</span>
          </div>
          <div className="ny-row">
            <span className="flex flex-wrap items-center gap-2">
              <Flaps text="UH2027" />
              <span className="ny-route">{t.from} → 2027</span>
            </span>
            <span className={`ny-status ${after ? "ny-status-go" : ""}`}>{after ? t.departed : t.boarding}</span>
          </div>
          {t.rows.map(([code, to, st], i) => (
            <div key={code} className="ny-row ny-row-dim">
              <span className="flex flex-wrap items-center gap-2">
                <Flaps text={code} delay={400 + i * 450} />
                <span className="ny-route">{to}</span>
              </span>
              <span className="ny-status-ok">{after ? t.departed : st}</span>
            </div>
          ))}
        </div>

        {!after ? (
          <div className="space-y-3">
            <p className="ny-label">{t.left}</p>
            <div className={`flex items-end justify-center gap-3 sm:gap-5 ${left <= 10 ? "ny-final" : ""}`} aria-live="off">
              {[[pad(hh), t.h], [pad(mm), t.m], [pad(ss), t.s]].map(([v, l]) => (
                <div key={l} className="flex flex-col items-center gap-1.5">
                  <Flaps text={v} big />
                  <span className="ny-label">{l}</span>
                </div>
              ))}
            </div>
            <span className="sr-only">{`${hh} ${t.h} ${mm} ${t.m} ${ss} ${t.s}`}</span>
            <Runway />
          </div>
        ) : (
          <div className="space-y-5">
            <svg className="ny-plane" viewBox="0 0 400 160" aria-hidden>
              <path className="ny-trail" d="M10,150 C120,140 200,90 300,40" />
              <g className="ny-plane-body">
                <path d="M0,0 L36,12 L0,22 L8,12 Z" />
                <path d="M8,12 L36,12" className="ny-plane-fold" />
              </g>
            </svg>
            <div className="flex justify-center"><Flaps text="2027" big /></div>
            <h2 className="ny-title">{t.title}</h2>
            <p className="ny-wish mx-auto max-w-xl">{t.wish}</p>
            <p className="ny-label">{t.team}</p>
          </div>
        )}

        <button type="button" onClick={close} className="ny-btn" autoFocus>
          {t.open}
        </button>
      </div>
    </div>
  );
}
