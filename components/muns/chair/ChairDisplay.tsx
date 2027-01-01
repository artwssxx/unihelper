"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { activeClocks, clockRunning } from "@/lib/munChair";
import ProjectorView, { useProjectorTheme } from "./Projector";
import { useFullscreen, useWakeLock } from "./screenTools";
import { beep, unlockSound, useEndSignal } from "./sound";
import { useChairView, useNow } from "./useChairSession";

// Отдельный экран зала (/muns/chair/<код>/display): для проектора на втором мониторе или другом устройстве.
// Открыт без ключа — только публичное (без оценок, заметок и наград). Сам обновляется (опрос раз в 1,5 с
// и копия пульта с этого же компьютера), сам переподключается; ноутбук у проектора не засыпает (Wake Lock).
// F — во весь экран, B — затемнить только этот экран; курсор и кнопки прячутся через 3 секунды покоя.

const STALE_MS = 8000;

export default function ChairDisplay({ code }: { code: string }) {
  const { state: s, load, lastOk, local } = useChairView(code);
  const clocks = s ? activeClocks(s) : null;
  const running = Boolean(clocks && (clockRunning(clocks.main) || clockRunning(clocks.total) || clockRunning(clocks.list?.aux)));
  const now = useNow(true, running ? 200 : 500);
  const [sound, setSound] = useState(false);
  const [idle, setIdle] = useState(false);
  const [black, setBlack] = useState(false);
  const [askFs, setAskFs] = useState(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [fs, toggleFs] = useFullscreen();
  useEndSignal(clocks?.main ?? null, now, sound);
  useWakeLock(true);
  useProjectorTheme(s?.screen.theme ?? "dark", Boolean(s));
  const stale = Boolean(s) && !local && Date.now() - lastOk > STALE_MS;

  useEffect(() => {
    setAskFs(new URLSearchParams(window.location.search).get("fs") === "1");
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const wake = () => {
      setIdle(false);
      clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => setIdle(true), 3000);
    };
    const onKey = (e: KeyboardEvent) => {
      wake();
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "f" || k === "а") {
        e.preventDefault();
        setAskFs(false);
        toggleFs();
      } else if (k === "b" || k === "и") {
        e.preventDefault();
        setBlack((x) => !x);
      }
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      clearTimeout(idleTimer.current);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      window.removeEventListener("keydown", onKey);
    };
  }, [toggleFs]);

  const btn = "inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold";
  const controls = (
    <>
      {stale && (
        <div className="absolute bottom-3 left-3 z-40 inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold" style={{ background: "var(--mun-surface-2)", color: "var(--mun-amber)", boxShadow: "inset 0 0 0 1px var(--mun-line)" }} role="status">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--mun-amber)" }} />
          {s?.settings.screenLang === "ru" ? "Нет связи — показываю последние данные" : "No connection — showing the last update"}
        </div>
      )}
      <div className="absolute bottom-3 right-3 z-40 flex gap-2 transition-opacity duration-500" style={{ opacity: idle ? 0 : 1, pointerEvents: idle ? "none" : undefined }}>
        <span className="mun-code hidden items-center px-2 sm:inline-flex" style={{ color: "var(--mun-faint)" }} translate="no">{code}</span>
        <button
          type="button"
          onClick={() => {
            unlockSound();
            if (!sound) beep(1);
            setSound(!sound);
          }}
          className={btn}
          style={{ borderColor: "var(--mun-line-2)", color: sound ? "var(--mun-ink)" : "var(--mun-muted)", background: "var(--mun-surface)" }}
          aria-pressed={sound}
        >
          <I.Volume size={16} /> {s?.settings.screenLang === "ru" ? "Звук" : "Sound"}
        </button>
        <button type="button" onClick={() => { setAskFs(false); toggleFs(); }} className={btn} style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-ink)", background: "var(--mun-surface)" }} aria-keyshortcuts="F">
          <I.Expand size={16} /> {fs ? (s?.settings.screenLang === "ru" ? "Выйти" : "Exit") : s?.settings.screenLang === "ru" ? "Во весь экран" : "Full screen"} <kbd className="mun-code opacity-70">F</kbd>
        </button>
      </div>
      {askFs && !fs && (
        <button
          type="button"
          onClick={() => {
            setAskFs(false);
            toggleFs();
          }}
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 text-center"
          style={{ background: "color-mix(in srgb, var(--mun-bg) 80%, transparent)", color: "var(--mun-ink)" }}
        >
          <I.Expand size={40} color="var(--mun-gold)" />
          <span className="text-3xl font-extrabold">{s?.settings.screenLang === "ru" ? "Нажмите, чтобы открыть во весь экран" : "Click to go full screen"}</span>
          <span className="text-lg" style={{ color: "var(--mun-muted)" }}>{s?.settings.screenLang === "ru" ? "или клавиша F на этом экране" : "or press F on this screen"}</span>
        </button>
      )}
    </>
  );

  return (
    <div className={`${!s || s.screen.theme === "dark" ? "mun-dark" : ""} fixed inset-0 z-[80] overflow-hidden`} style={{ background: "var(--mun-bg)", color: "var(--mun-ink)", cursor: idle ? "none" : undefined }}>
      {!s ? (
        <div className="flex h-full items-center justify-center p-6 text-center text-2xl" style={{ color: "var(--mun-muted)" }}>
          {load === "missing" ? "Session not found · Заседание не найдено" : load === "error" ? "No connection · Нет связи" : "Connecting…"}
        </div>
      ) : (
        <ProjectorView s={s} now={now} localBlackout={black} footer={controls} />
      )}
    </div>
  );
}
