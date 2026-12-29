"use client";

import { useLang } from "@/lib/i18n/lang";

// Заголовок /team: в узбекском название идёт первым («UniHelper ortidagi odamlar») — словарь так не переставит,
// поэтому три варианта здесь, а сам заголовок словарём не переводится. Вид задаёт страница (className, accentClassName).
const TITLE = {
  ru: (b: React.ReactNode) => <>Люди, которые стоят за {b}</>,
  uz: (b: React.ReactNode) => <>{b} ortidagi odamlar</>,
  en: (b: React.ReactNode) => <>The people behind {b}</>,
};

export default function TeamTitle({ className = "", accentClassName = "" }: { className?: string; accentClassName?: string }) {
  const lang = useLang();
  return (
    <h1 translate="no" className={className}>
      {TITLE[lang](<span className={accentClassName}>UniHelper</span>)}
    </h1>
  );
}
