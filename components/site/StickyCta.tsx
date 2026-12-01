"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";

/**
 * Закреплённая снизу кнопка «Оценить профиль» на телефоне (блог, курсы). Появляется после прокрутки первого экрана
 * и прячется, когда виден призыв ProfileCta или подвал (элементы с data-sticky-stop) — не закрывает конец страницы.
 * Вошедшим не нужна (guest-only).
 */
export default function StickyCta() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let past = false;
    const visible = new Set<Element>();
    const update = () => setShow(past && visible.size === 0);
    const onScroll = () => {
      past = window.scrollY > window.innerHeight * 0.7;
      update();
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) visible.add(e.target);
        else visible.delete(e.target);
      }
      update();
    });
    document.querySelectorAll("[data-sticky-stop]").forEach((el) => io.observe(el));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);

  return (
    <div
      aria-hidden={!show}
      className={`guest-only fixed inset-x-0 bottom-0 z-30 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 transition-transform duration-300 sm:hidden ${show ? "translate-y-0" : "pointer-events-none translate-y-[130%]"}`}
    >
      <Link href="/quiz" tabIndex={show ? undefined : -1} className="btn-primary w-full">
        Оценить профиль
        <I.ArrowRight />
      </Link>
    </div>
  );
}
