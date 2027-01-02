"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ContentManager from "@/components/admin/ContentManager";
import { personRoles, type MunItem } from "@/lib/muns";

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** База чеиров uniMUNs: один человек на все MUNы; в MUN его добавляют кнопкой «Из базы». */
export default function AdminMunPeople() {
  const [muns, setMuns] = useState<MunItem[]>([]);
  useEffect(() => {
    fetch("/api/admin/content?kind=muns", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { items: { data: MunItem | null; source: string }[] } | null) => setMuns((j?.items ?? []).filter((i) => i.source !== "deleted" && i.data).map((i) => i.data as MunItem)))
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-4">
      <Link href="/admin/muns" className="text-sm font-bold text-primary">← uniMUNs</Link>
      <ContentManager
        kind="munPeople"
        title="База чеиров"
        subtitle="Председатели и секретариат переходят из MUN в MUN — здесь каждый один раз. В MUN человека добавляют кнопкой «Из базы» в списке чеиров или секретариата: роль задаётся там, а фото и «о человеке» берутся отсюда, если у MUN нет своего фото с постера. Фото — только из материалов организатора и с согласия; удалить по просьбе человека. Telegram — служебное поле, на сайте не показывается."
        columns={[
          {
            label: "Человек",
            render: (d) => (
              <div className="flex items-center gap-2.5">
                {d.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={String(d.photo)} alt="" className="h-10 w-10 flex-none rounded-full bg-primary-soft object-cover" />
                ) : (
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-ink">{initials(String(d.name))}</span>
                )}
                <div className="min-w-0">
                  <div className="font-bold" translate="no">{String(d.name)}</div>
                  {(d.aliases as string[] | undefined)?.length ? <div className="text-xs text-muted" translate="no">{(d.aliases as string[]).join(" · ")}</div> : null}
                </div>
              </div>
            ),
          },
          {
            label: "Где",
            render: (d) => {
              const roles = personRoles(muns, String(d.id));
              if (!roles.length) return <span className="text-muted">пока нигде</span>;
              return (
                <ul className="space-y-0.5 text-xs">
                  {roles.map((r, i) => <li key={i} translate="no"><b>{r.munName}</b> · {r.place}{r.role ? ` · ${r.role}` : ""}</li>)}
                </ul>
              );
            },
          },
          { label: "Telegram", render: (d) => <span translate="no">{d.telegram ? String(d.telegram) : "—"}</span> },
        ]}
        labels={{
          id: "ID (латиница, например eldor-sultonov)",
          name: "Имя и фамилия (как обычно пишут на постерах)",
          aliases: "Другие написания (по строке): фамилией вперёд, другая транслитерация, короткое имя — чтобы поиск находил и не заводили второго",
          photo: "Фото (портрет с постера организатора, с согласия)",
          bio: "Коротко о человеке (если в MUN не написано своё)",
          telegram: "Telegram (служебное — на сайте не показывается)",
        }}
        template={() => ({ id: "new-person", name: "", aliases: [], photo: null, bio: "", telegram: null })}
      />
    </div>
  );
}
