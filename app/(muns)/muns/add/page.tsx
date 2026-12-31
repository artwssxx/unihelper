import type { Metadata } from "next";
import AddMunForm from "@/components/muns/AddMunForm";
import * as I from "@/components/icons";
import { MUN_CONTACT_TG } from "@/lib/muns";

export const metadata: Metadata = { title: "Добавить свой MUN", description: "Расскажи о своём Model UN — добавим его на uniMUNs: даты, комитеты, чеиры, регистрация через аккаунт UniHelper." };

const serif = "font-[family-name:var(--font-mag)]";

export default function AddMunPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--mun-gold)" }}>Организаторам и делегатам</p>
      <h1 className={`${serif} mt-2 text-4xl font-semibold sm:text-5xl`}>Добавить свой MUN</h1>
      <p className="mt-3 max-w-2xl" style={{ color: "var(--mun-muted)" }}>
        Расскажи о MUN — добавим его на uniMUNs: страница с комитетами, повестками и чеирами, напоминания делегатам в Telegram, а если хочешь — заявки прямо через UniHelper (форма с ранжированием комитетов и стран; заявки приходят тебе в Telegram-бот).
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <a href="#form" className="group border p-6 transition-colors hover:border-[var(--mun-gold)]" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
          <I.FileDoc size={26} color="var(--mun-gold)" />
          <h2 className={`${serif} mt-3 text-2xl font-semibold`}>Заявка на сайте</h2>
          <p className="mt-2 text-sm" style={{ color: "var(--mun-muted)" }}>Заполни форму ниже — команда проверит данные и опубликует MUN. Обычно за 1–2 дня.</p>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold" style={{ color: "var(--mun-gold-2)" }}>К форме <I.ChevronDown size={16} /></span>
        </a>
        <a href={`https://t.me/${MUN_CONTACT_TG}`} target="_blank" rel="noopener noreferrer" className="group border p-6 transition-colors hover:border-[var(--mun-gold)]" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
          <I.Send size={26} color="var(--mun-gold)" />
          <h2 className={`${serif} mt-3 text-2xl font-semibold`}>Написать в Telegram</h2>
          <p className="mt-2 text-sm" style={{ color: "var(--mun-muted)" }}>Пришли ссылку на MUN или пост о нём — заполним страницу сами и уточним детали в переписке.</p>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold" style={{ color: "var(--mun-gold-2)" }} translate="no">@{MUN_CONTACT_TG} <I.External size={14} /></span>
        </a>
      </div>

      <section id="form" className="mt-10 scroll-mt-20 border p-5 sm:p-8" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
        <h2 className={`${serif} text-2xl font-semibold`}>Расскажи о MUN</h2>
        <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>Обязательно только название и контакт — остальное можно прислать позже.</p>
        <AddMunForm />
      </section>
    </div>
  );
}
