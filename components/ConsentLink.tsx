"use client";

import { openConsent } from "@/lib/analytics";

/** «Настройки аналитики» — снова показать плашку согласия (своя аналитика работает и без GA). */
export default function ConsentLink({ className = "" }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={openConsent}>
      Настройки аналитики
    </button>
  );
}
