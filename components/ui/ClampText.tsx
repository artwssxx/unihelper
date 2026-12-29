"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Описание страницы на телефоне: две строки и «Подробнее», если не влезло (раньше обрывалось «…» без способа дочитать).
 *  С sm — целиком, без кнопки. */
export default function ClampText({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOver(el.scrollHeight > el.clientHeight + 2);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <span className="block">
      <span ref={ref} className={open ? "block" : "line-clamp-2 sm:line-clamp-none"}>{children}</span>
      {over && !open && (
        <button type="button" onClick={() => setOpen(true)} className="mt-1 min-h-9 text-sm font-bold text-primary sm:hidden">
          Подробнее
        </button>
      )}
    </span>
  );
}
