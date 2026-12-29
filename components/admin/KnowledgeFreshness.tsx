"use client";

import { useEffect, useState } from "react";
import type { FactFlag, FreshnessReport } from "@/lib/knowledgeFreshness";

// Админка → ИИ: «Свежесть базы знаний». Устаревшие факты (прошлый цикл, прошедшие сроки — в промпте Юни помечены сами),
// давно не сверенные, не найденные при сверке цитаты, дата сверки и команда для повторной.
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" });

function FlagList({ title, hint, items }: { title: string; hint: string; items: FactFlag[] }) {
  if (!items.length) return null;
  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-bold">{title}: {items.length}</summary>
      <p className="mt-1 text-xs text-muted">{hint}</p>
      <ul className="mt-2 space-y-1.5 text-sm">
        {items.map((f) => (
          <li key={f.id} className="border-t border-line-3 pt-1.5">
            <div className="font-semibold">{f.title}</div>
            <div className="text-xs text-muted">
              {f.id} · {f.asOf} · {f.reason} ·{" "}
              <a className="font-semibold text-primary-ink underline" href={f.url} target="_blank" rel="noreferrer">источник</a>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function KnowledgeFreshness() {
  const [r, setR] = useState<FreshnessReport | null | "error">(null);
  useEffect(() => {
    fetch("/api/admin/ai/knowledge", { cache: "no-store" }).then((x) => (x.ok ? x.json() : Promise.reject())).then(setR).catch(() => setR("error"));
  }, []);
  if (r === "error") return <p className="text-sm text-red">Не удалось загрузить свежесть базы знаний.</p>;
  if (!r) return <p className="text-sm text-muted">Загружаем свежесть базы знаний…</p>;
  const tiles: [string, number, string][] = [
    ["Фактов в базе", r.total, `исследование ${r.research}, каталог ${r.catalog}`],
    ["Устарело", r.outdated.length, "прошлый цикл или прошли сроки"],
    ["Не сверялось давно", r.stale.length, "или ни разу"],
    ["Цитата не найдена", r.missing.length, "сверить вручную"],
    ["Страница не открылась", r.unreachable.length, "при последней сверке"],
  ];
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-xl font-extrabold">Свежесть базы знаний</h2>
        <p className="mt-1 max-w-[760px] text-sm text-body">
          Факты Юни с официальных страниц (<code>data/knowledge</code>, стипендии и факты стран каталога). Факт прошлого цикла приёма
          (сейчас подают на {r.intake} год) или стипендия, у которой прошли все сроки, идёт в промпт с пометкой «прошлый цикл — новые даты
          не опубликованы или уточнить». Сверять цитаты — раз в сезон.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {tiles.map(([label, n, note]) => (
          <div key={label} className="card p-4">
            <div className="text-xs font-semibold text-muted">{label}</div>
            <div className="text-2xl font-extrabold">{n}</div>
            <div className="text-xs text-muted">{note}</div>
          </div>
        ))}
      </div>
      <div className="card space-y-1 p-4 text-sm">
        <p>
          <b>Последняя сверка цитат:</b>{" "}
          {r.verify.checkedAt ? `${fmtDate(r.verify.checkedAt)} (${r.verify.ageDays} дн. назад)` : "ещё не было"}
          {r.verify.summary ? ` · проверено ${r.verify.summary.total ?? 0}: найдено ${r.verify.summary.ok ?? 0}, частично ${r.verify.summary.partial ?? 0}, не найдено ${r.verify.summary.missing ?? 0}, не открылось ${r.verify.summary.unreachable ?? 0}` : ""}
        </p>
        <p className="text-muted">Повторная сверка (из корня репозитория, страницы на скриптах — через Playwright, если он установлен), затем закоммитить отчёт:</p>
        <code className="block overflow-x-auto whitespace-pre rounded-lg bg-soft p-2 text-xs">{r.verify.command}</code>
      </div>
      <FlagList title="Устаревшие факты" hint="Юни получает их с пометкой и предлагает следить за новым набором. Обновить факт — когда выйдут новые даты." items={r.outdated} />
      <FlagList title="Цитата не найдена на странице" hint="Страница открылась, но цитаты нет: текст поменялся, страница рисуется скриптом или закрыта от роботов. Открыть и сверить вручную." items={r.missing} />
      <FlagList title="Страница не открылась" hint="Блокировка роботов, PDF или сеть. Сверить вручную." items={r.unreachable} />
      <FlagList title="Давно не сверялись" hint="Нет в последней сверке или проверка старше сезона." items={r.stale} />
      <FlagList title="Источник старше двух лет" hint="Проверить, нет ли новой редакции (решения KMK и законы бывают старыми и действующими)." items={r.oldSource} />
    </section>
  );
}
