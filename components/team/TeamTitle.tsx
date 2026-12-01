"use client";

import { useLang } from "@/lib/i18n/lang";

// Заголовок /team: в узбекском название идёт первым («UniHelper ortidagi odamlar») — словарь так не переставит,
// поэтому три варианта здесь, а сам заголовок словарём не переводится.
const TITLE = {
  ru: (b: React.ReactNode) => <>Люди, которые стоят за {b}</>,
  uz: (b: React.ReactNode) => <>{b} ortidagi odamlar</>,
  en: (b: React.ReactNode) => <>The people behind {b}</>,
};

export default function TeamTitle() {
  const lang = useLang();
  return (
    <h1 translate="no" className="mt-3 text-balance text-[36px] font-extrabold leading-[1.05] tracking-tight sm:text-[52px]">
      {TITLE[lang](<span className="serif-accent text-primary">UniHelper</span>)}
    </h1>
  );
}
