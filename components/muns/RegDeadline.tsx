"use client";

import { useLang } from "@/lib/i18n/lang";
import { regState, shortDate, type MunItem, type MunLang } from "@/lib/muns";

// Дедлайн регистрации с днями до него (считается в браузере — дата не застывает в кеше страницы).
export function RegDeadline({ m }: { m: MunItem }) {
  const lang = useLang() as MunLang;
  const r = regState(m);
  const date = shortDate(m.regDeadline, lang);
  if (r.kind === "open" && r.daysLeft !== null) return <span>{date} · <span style={{ color: r.daysLeft <= 3 ? "var(--mun-amber)" : "var(--mun-green)" }}>{r.daysLeft === 0 ? "сегодня" : `осталось ${r.daysLeft} дн.`}</span></span>;
  if (r.kind === "closed") return <span>{date} · <span style={{ color: "var(--mun-muted)" }}>прошёл</span></span>;
  return <span>{date}</span>;
}
