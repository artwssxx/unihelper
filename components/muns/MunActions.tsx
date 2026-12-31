"use client";

import Link from "next/link";
import { useState } from "react";
import * as I from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { igLink, munApplyPath, regState, tgLink, type MunItem } from "@/lib/muns";
import { munBotLink } from "@/lib/telegram/muns";

// Действия на странице MUN: заявка через аккаунт UniHelper (форма заполняется из анкеты) или у организатора,
// напоминание в Telegram, календарь, поделиться. На телефоне главное действие ещё и в нижней панели.

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;

function useMain(m: MunItem) {
  const { user } = useAuth();
  const r = regState(m);
  const open = r.kind === "open" || r.kind === "unknown";
  const apply = m.eventId && open ? (user ? munApplyPath(m.eventId) : `/login?next=${encodeURIComponent(munApplyPath(m.eventId))}`) : null;
  const ext = m.regUrl && open ? m.regUrl : null;
  return { user, r, apply, ext };
}

/** Нижняя панель на телефоне: главное действие + напоминание. */
export function MunMobileBar({ m }: { m: MunItem }) {
  const { apply, ext, r } = useMain(m);
  if (!apply && !ext && !(BOT && r.kind !== "past")) return null;
  return (
    <div className="app-chrome fixed inset-x-0 bottom-0 z-30 border-t px-4 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5 lg:hidden" style={{ background: "var(--mun-bg)", borderColor: "var(--mun-line)" }}>
      <div className="mx-auto flex max-w-xl gap-2">
        {apply ? (
          <Link href={apply} className="mun-btn mun-btn-pri flex-1">Подать заявку</Link>
        ) : ext ? (
          <a href={ext} target="_blank" rel="noopener noreferrer" className="mun-btn mun-btn-pri flex-1">Регистрация <I.External size={15} /></a>
        ) : null}
        {BOT && r.kind !== "past" && (
          <a href={munBotLink(BOT, m.id)} target="_blank" rel="noopener noreferrer" className={`mun-btn mun-btn-sec ${apply || ext ? "!px-3" : "flex-1"}`} aria-label="Напоминание в Telegram">
            <I.Bell size={18} /> {apply || ext ? "" : "Напоминание в Telegram"}
          </a>
        )}
      </div>
    </div>
  );
}

export default function MunActions({ m, hasCalendar }: { m: MunItem; hasCalendar: boolean }) {
  const { user, r, apply, ext } = useMain(m);
  const [copied, setCopied] = useState(false);
  const tg = tgLink(m.telegram);
  const ig = igLink(m.instagram);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: m.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* отменили */
    }
  }
  return (
    <div className="space-y-2.5 border p-5" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
      <p className="mun-code" style={{ color: "var(--mun-faint)" }}>Регистрация</p>
      {r.kind === "closed" && <p className="text-sm font-semibold" style={{ color: "var(--mun-muted)" }}>Регистрация закрыта.</p>}
      {r.kind === "past" && <p className="text-sm font-semibold" style={{ color: "var(--mun-muted)" }}>Этот MUN уже прошёл.</p>}
      {apply && (
        <div className="space-y-1.5">
          <Link href={apply} className="mun-btn mun-btn-pri w-full">Подать заявку через UniHelper</Link>
          <p className="text-center text-xs" style={{ color: "var(--mun-muted)" }}>{user ? "Форма заполнится из твоей анкеты" : "Войди — форма заполнится из анкеты"}</p>
        </div>
      )}
      {ext && (
        <a href={ext} target="_blank" rel="noopener noreferrer" className={`mun-btn w-full ${apply ? "mun-btn-sec" : "mun-btn-pri"}`}>
          Регистрация у организатора <I.External size={15} />
        </a>
      )}
      {!apply && !ext && r.kind === "unknown" && <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Ссылки на регистрацию пока нет — включи напоминание, чтобы не пропустить.</p>}
      {m.website && m.website !== ext && (
        <a href={m.website} target="_blank" rel="noopener noreferrer" className="mun-btn mun-btn-sec w-full">
          Сайт организатора <I.External size={15} />
        </a>
      )}
      {BOT && r.kind !== "past" && (
        <a href={munBotLink(BOT, m.id)} target="_blank" rel="noopener noreferrer" className="mun-btn mun-btn-sec w-full">
          <I.Bell size={16} /> Напоминание в Telegram
        </a>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        {hasCalendar && (
          <a href={`/muns/${m.id}/calendar`} className="mun-btn mun-btn-sec !px-2 text-sm">
            <I.Calendar size={16} /> В календарь
          </a>
        )}
        <button type="button" onClick={share} className={`mun-btn mun-btn-sec !px-2 text-sm ${hasCalendar ? "" : "col-span-2"}`}>
          <I.Share size={16} /> {copied ? "Скопировано" : "Поделиться"}
        </button>
      </div>
      {(tg || ig) && (
        <div className="flex flex-wrap gap-4 pt-1 text-sm" style={{ color: "var(--mun-muted)" }}>
          {tg && <a href={tg} target="_blank" rel="noopener noreferrer" className="mun-link inline-flex items-center gap-1"><I.Send size={14} /> Telegram</a>}
          {ig && <a href={ig} target="_blank" rel="noopener noreferrer" className="mun-link inline-flex items-center gap-1"><I.Instagram size={14} /> Instagram</a>}
        </div>
      )}
    </div>
  );
}
