"use client";

import { useEffect, useState } from "react";
import MunMark from "@/components/muns/MunMark";
import { getLang } from "@/lib/i18n/lang";

// Новогоднее поздравление MUN-сообществу на uniMUNs: резолюция Генеральной Ассамблеи uniMUNs.
// Молоток бьёт три раза — «Сессия 2027 объявляется открытой», преамбула и постановляющие пункты,
// последний — «этот сайт — наш подарок», печать «Принято единогласно», затем сайт открывается.
// До полуночи (Ташкент) — отсчёт до открытия сессии. Один раз на человека (localStorage), до 8 января.

const NY = Date.UTC(2026, 11, 31, 19, 0, 0);
const UNTIL = NY + 7 * 86400000;
const KEY = "uh-ny-2027-mun";

type Clause = [string, string];
const TEXT: Record<"ru" | "uz" | "en", { hny: string; code: string; soon: string; open: string; body: string; pre: Clause[]; ops: Clause[]; adopted: string; draft: string; btn: string; from: string }> = {
  ru: {
    hny: "С Новым годом!",
    code: "UMUN/GA/2027/RES/1",
    soon: "До открытия сессии 2027",
    open: "Сессия 2027 объявляется открытой",
    body: "Генеральная Ассамблея uniMUNs,",
    pre: [["Признавая,", "что делегаты, чеиры и секретариаты MUN Узбекистана провели этот год в речах, кокусах и резолюциях,"], ["отмечая с глубоким удовлетворением", "каждую поправку, каждый point of order и каждую ночь над study guide,"]],
    ops: [["Поздравляет", "MUN-сообщество Узбекистана с Новым 2027 годом;"], ["желает", "сильных позиций, единогласных голосований и наград Best Delegate;"], ["объявляет,", "что этот сайт — uniMUNs — наш подарок вам от команды UniHelper."]],
    adopted: "Принято единогласно",
    draft: "Проект резолюции",
    btn: "Открыть uniMUNs",
    from: "Команда UniHelper",
  },
  uz: {
    hny: "Yangi yil muborak!",
    code: "UMUN/GA/2027/RES/1",
    soon: "2027-sessiya ochilishigacha",
    open: "2027-sessiya ochiq deb e’lon qilinadi",
    body: "uniMUNs Bosh Assambleyasi,",
    pre: [["Tan olib,", "O‘zbekiston MUN delegatlari, chairlari va kotibiyatlari bu yilni nutqlar, kokuslar va rezolyutsiyalar bilan o‘tkazganini,"], ["chuqur mamnuniyat bilan qayd etib,", "har bir tuzatish, har bir point of order va study guide ustidagi har bir tunni,"]],
    ops: [["Tabriklaydi", "O‘zbekiston MUN hamjamiyatini Yangi 2027-yil bilan;"], ["tilaydi", "kuchli pozitsiyalar, bir ovozdan ovoz berishlar va Best Delegate mukofotlarini;"], ["e’lon qiladi:", "ushbu sayt — uniMUNs — UniHelper jamoasidan sizga sovg‘amiz."]],
    adopted: "Bir ovozdan qabul qilindi",
    draft: "Rezolyutsiya loyihasi",
    btn: "uniMUNs’ni ochish",
    from: "UniHelper jamoasi",
  },
  en: {
    hny: "Happy New Year!",
    code: "UMUN/GA/2027/RES/1",
    soon: "Until the 2027 session opens",
    open: "The 2027 session is hereby declared open",
    body: "The General Assembly of uniMUNs,",
    pre: [["Recognising", "that the delegates, chairs and secretariats of Uzbekistan’s MUNs spent this year in speeches, caucuses and resolutions,"], ["Noting with deep satisfaction", "every amendment, every point of order and every night spent over a study guide,"]],
    ops: [["Congratulates", "the MUN community of Uzbekistan on the New Year 2027;"], ["Wishes", "strong positions, unanimous votes and Best Delegate awards;"], ["Declares", "that this website — uniMUNs — is our gift to you from the UniHelper team."]],
    adopted: "Adopted unanimously",
    draft: "Draft resolution",
    btn: "Open uniMUNs",
    from: "The UniHelper team",
  },
};

const pad = (n: number) => String(n).padStart(2, "0");

export default function MunNewYear() {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [now, setNow] = useState(0);
  const [lang, setLang] = useState<"ru" | "uz" | "en">("ru");

  useEffect(() => {
    const t = Date.now();
    // Не мешаем заседанию: на пульте чеира и экране проектора поздравления нет.
    if (t > UNTIL || /\/chair\/[^/]+/.test(window.location.pathname)) return;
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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function close() {
    try {
      localStorage.setItem(KEY, "1");
      localStorage.setItem("uh-ny-2027", "1");
    } catch {
      /* ничего */
    }
    setLeaving(true);
    setTimeout(() => setOpen(false), 600);
  }

  if (!open) return null;
  const t = TEXT[lang];
  const after = now >= NY;
  const left = Math.max(0, Math.ceil((NY - now) / 1000));
  return (
    <div role="dialog" aria-modal="true" aria-label={after ? t.open : t.soon} className={`mun-dark mny-root app-chrome ${leaving ? "mny-leave" : ""}`} translate="no">
      {after && (
        <div className="mny-stage" aria-hidden>
          <div className="mny-flash" />
          <svg className="mny-biggavel" viewBox="0 0 240 240">
            <g className="mny-bighammer">
              <rect x="112" y="40" width="18" height="140" rx="8" />
              <rect x="62" y="14" width="118" height="52" rx="12" />
            </g>
            <rect x="40" y="206" width="164" height="18" rx="5" className="mny-block" />
            <circle cx="121" cy="206" r="10" className="mny-bigring" />
            <circle cx="121" cy="206" r="10" className="mny-bigring mny-bigring-2" />
          </svg>
          <p className="mny-hny">{t.hny}</p>
          <p className="mny-hny-year">2027</p>
        </div>
      )}
      <div className={`relative mx-auto flex min-h-full max-w-2xl flex-col justify-center px-5 py-10 ${after ? "mny-after" : ""}`}>
        <div className="flex items-center gap-4">
          <div className={after ? "mny-gavel-wrap" : ""}>
            <MunMark size={72} />
          </div>
          <div>
            <p className="mun-code" style={{ color: "var(--mun-faint)" }}>{t.code}</p>
            <p className="mun-code mt-1" style={{ color: "var(--mun-gold)" }}>{after ? t.from : t.draft}</p>
          </div>
        </div>

        {after ? (
          <div className="relative mt-6">
            <svg className="mny-gavel" viewBox="0 0 120 120" aria-hidden>
              <g className="mny-hammer">
                <rect x="58" y="20" width="10" height="70" rx="4" />
                <rect x="34" y="8" width="58" height="26" rx="6" />
              </g>
              <rect x="20" y="104" width="86" height="10" rx="3" className="mny-block" />
              <circle cx="63" cy="104" r="6" className="mny-ring" />
            </svg>
            <h2 className="mny-title font-[family-name:var(--font-mag)]">{t.open}</h2>
          </div>
        ) : (
          <div className="mt-6">
            <p className="mun-code" style={{ color: "var(--mun-muted)" }}>{t.soon}</p>
            <p className="mt-2 font-[family-name:var(--font-mag)] text-5xl font-semibold tabular-nums sm:text-6xl" style={{ color: "var(--mun-ink)" }}>
              {pad(Math.floor(left / 3600))}:{pad(Math.floor((left % 3600) / 60))}:{pad(left % 60)}
            </p>
          </div>
        )}

        <div className="mny-doc mt-7 border-t pt-5" style={{ borderColor: "var(--mun-line)" }}>
          <p className="font-[family-name:var(--font-mag)] text-lg font-semibold">{t.body}</p>
          {t.pre.map(([w, rest], i) => (
            <p key={i} className="mny-line mt-3 text-[15px] leading-relaxed" style={{ color: "var(--mun-muted)", animationDelay: `${(after ? 4.6 : 0.2) + i * 0.5}s` }}>
              <i style={{ color: "var(--mun-ink)" }}>{w}</i> {rest}
            </p>
          ))}
          <ol className="mt-4 space-y-2.5">
            {t.ops.map(([w, rest], i) => (
              <li key={i} className={`mny-line grid grid-cols-[24px_1fr] text-[15px] leading-relaxed ${i === t.ops.length - 1 ? "mny-gift" : ""}`} style={{ animationDelay: `${(after ? 5.6 : 1.2) + i * 0.55}s` }}>
                <span className="mun-code pt-1" style={{ color: "var(--mun-gold)" }}>{i + 1}.</span>
                <span><b style={{ color: "var(--mun-ink)" }}><u className="decoration-1 underline-offset-4">{w}</u></b> <span style={{ color: i === t.ops.length - 1 ? "var(--mun-ink)" : "var(--mun-muted)" }}>{rest}</span></span>
              </li>
            ))}
          </ol>
          {after && <div className="mny-stamp mun-stamp mt-7" style={{ color: "var(--mun-red)" }}>{t.adopted} · 01.01.2027</div>}
        </div>

        <button type="button" onClick={close} className="mun-btn mun-btn-pri mny-btn mt-8 self-start" autoFocus>{t.btn}</button>
      </div>
    </div>
  );
}
