"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SEASON, type Season } from "@/lib/season";

// Админка → «Оформление»: зимний слой поверх обычного стиля сайта. Доходит до всех посетителей примерно за минуту.

const PARTS: { key: keyof Omit<Season, "winter">; title: string; text: string }[] = [
  { key: "snow", title: "Снегопад", text: "Падающий снег поверх страниц. На главной гуще, в кабинете реже. Нет на мок-экзамене и у тех, кто отключил анимации." },
  { key: "garland", title: "Гирлянда", text: "Мигающая гирлянда под меню главной и по верхнему краю кабинета." },
  { key: "decor", title: "Ёлочные игрушки и подарки", text: "Шары на нитях на первом экране и в карточках кабинета, лис со снегом на шапочке, письмо о зачислении, перевязанное лентой, как подарок." },
  { key: "caps", title: "Снежные шапки", text: "Снег на карточках главной (оценки, тарифы, «Попробуй») и на карточках «Сила профиля» и «Баланс»." },
  { key: "greeting", title: "Поздравление", text: "На первом экране главной: в декабре — «С наступающим Новым годом!», с 1 по 14 января — «С Новым годом!». В другие дни не показывается." },
];

export default function SeasonAdmin() {
  const [s, setS] = useState<Season | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    fetch("/api/admin/season", { cache: "no-store" }).then((r) => (r.ok ? r.json() : DEFAULT_SEASON)).then(setS).catch(() => setS(DEFAULT_SEASON));
  }, []);
  async function save(next: Season) {
    setS(next);
    setSaving(true);
    setMsg(null);
    const r = await fetch("/api/admin/season", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }).catch(() => null);
    setSaving(false);
    if (r?.ok) {
      // своему браузеру — сразу, остальным — в течение минуты
      try { localStorage.setItem("uh-season", JSON.stringify(next)); } catch {}
      setMsg({ ok: true, text: next.winter ? "Зимнее оформление включено. У посетителей появится в течение минуты." : "Зимнее оформление выключено. У посетителей пропадёт в течение минуты." });
    } else setMsg({ ok: false, text: r?.status === 503 ? "Нет подключения к базе — сохранить нельзя." : "Не получилось сохранить." });
  }
  if (!s) return <p className="text-muted">Загрузка…</p>;
  return (
    <div className="max-w-[720px] space-y-6">
      <div>
        <div className="eyebrow">ОФОРМЛЕНИЕ</div>
        <h1 className="mt-2 text-[34px] font-extrabold tracking-tight">Зимнее оформление</h1>
        <p className="mt-2 text-body">Дополнительный слой поверх обычного стиля: цвета, тексты и раскладка не меняются, только украшения.</p>
      </div>
      <label className="card flex cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="block text-lg font-extrabold">Включить зиму</span>
          <span className="block text-sm text-body">{s.winter ? "Сейчас включено" : "Сейчас выключено"}</span>
        </span>
        <input type="checkbox" className="h-6 w-6 accent-[var(--pri)]" checked={s.winter} disabled={saving} onChange={(e) => save({ ...s, winter: e.target.checked })} />
      </label>
      <div className={`card space-y-4 ${s.winter ? "" : "opacity-60"}`}>
        <div className="text-sm font-bold text-muted">Что показывать</div>
        {PARTS.map((p) => (
          <label key={p.key} className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 flex-none accent-[var(--pri)]" checked={s[p.key]} disabled={saving} onChange={(e) => save({ ...s, [p.key]: e.target.checked })} />
            <span>
              <span className="block font-bold">{p.title}</span>
              <span className="block text-sm text-body">{p.text}</span>
            </span>
          </label>
        ))}
      </div>
      {msg && <p className={`rounded-xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-green-soft text-green" : "bg-red-soft text-red"}`}>{msg.text}</p>}
      <p className="text-sm text-body">Проверить: <a className="font-bold text-primary-ink underline" href="/" target="_blank" rel="noreferrer">главная</a> и <a className="font-bold text-primary-ink underline" href="/dashboard" target="_blank" rel="noreferrer">кабинет</a>.</p>
    </div>
  );
}
