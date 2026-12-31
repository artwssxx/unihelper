"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { isLocalCode, parseChairInvite, parseDelegationList } from "@/lib/munChair";
import { P5, UN_MEMBERS } from "@/lib/munNations";
import { Btn, Field, Panel, fmtDate, inputCls } from "./ui";
import { createChair, forgetSession, readIndex, rememberSession, type ChairIndexItem } from "./useChairSession";

// /muns/chair: новое заседание (комитет, повестка, делегации), мои заседания (из localStorage) и вход по коду
// или ссылке-приглашению для сочеира. Без входа в аккаунт.

const FEATURES = [
  { icon: I.Users, title: "Перекличка и кворум", text: "Present, present and voting, absent — пульт сам считает кворум, простое большинство и 2/3." },
  { icon: I.Timer, title: "Спикеры и таймер", text: "General Speakers' List, уступка времени, кокусы со своими списками и сигнал в конце времени." },
  { icon: I.Flag, title: "Моушены и голосование", text: "Моушены по порядку рассмотрения, голосование за и против, поимённое голосование по резолюциям." },
  { icon: I.Expand, title: "Экран для проектора", text: "Крупно оратор, таймер, очередь и итог голосования — обновляется сам, читается с последнего ряда." },
  { icon: I.UserPlus, title: "Сочеир на своём устройстве", text: "Одна ссылка — и вы ведёте заседание вдвоём: изменения видны у обоих." },
  { icon: I.Chart, title: "Статистика для наград", text: "Выступления, время, ваши оценки и заметки, итоги текстом и таблица .csv." },
];

export default function ChairHome() {
  const router = useRouter();
  const [list, setList] = useState<ChairIndexItem[]>([]);
  const [committee, setCommittee] = useState("");
  const [agenda, setAgenda] = useState("");
  const [conference, setConference] = useState("");
  const [names, setNames] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);

  useEffect(() => setList(readIndex()), []);

  const count = parseDelegationList(names).length;
  const addSet = (set: string[]) => {
    const have = new Set(parseDelegationList(names).map((x) => x.toLowerCase()));
    const add = set.filter((x) => !have.has(x.toLowerCase()));
    if (add.length) setNames((v) => (v.trim() ? `${v.trim()}\n` : "") + add.join("\n"));
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!committee.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = await createChair({ committee, agenda, conference, delegations: parseDelegationList(names) });
    if (r.ok) router.push(`/muns/chair/${r.code}`);
    else {
      setError(r.message);
      setBusy(false);
    }
  };

  const open = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseChairInvite(invite);
    if (!p) {
      setInviteError("Не похоже на код заседания: 6–8 букв и цифр, например K7MPQ2.");
      return;
    }
    if (p.key) rememberSession({ code: p.code, key: p.key, updatedAt: Date.now() });
    router.push(`/muns/chair/${p.code}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:pt-12">
      <header className="max-w-3xl">
        <div className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: "var(--mun-gold)" }}>Для чеиров</div>
        <h1 className="mt-2 font-[family-name:var(--font-mag)] text-4xl font-semibold leading-[1.05] sm:text-5xl">Инструмент чеира</h1>
        <p className="mt-3 text-lg" style={{ color: "var(--mun-muted)" }}>
          Ведите заседание комитета с телефона или ноутбука, а на проекторе — экран зала. Без регистрации, работает и без интернета.
        </p>
      </header>

      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <Panel title="Новое заседание">
          <form onSubmit={create} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Комитет" hint="Например, UNSC или Human Rights Council">
                <input value={committee} onChange={(e) => setCommittee(e.target.value)} className={inputCls} required maxLength={120} placeholder="UNSC" translate="no" />
              </Field>
              <Field label="Конференция" hint="По желанию">
                <input value={conference} onChange={(e) => setConference(e.target.value)} className={inputCls} maxLength={120} placeholder="TashMUN 2027" translate="no" />
              </Field>
            </div>
            <Field label="Повестка (agenda)">
              <input value={agenda} onChange={(e) => setAgenda(e.target.value)} className={inputCls} maxLength={400} placeholder="The question of…" translate="no" />
            </Field>
            <Field label={`Делегации${count ? ` (${count})` : ""}`} hint="По одной в строке или через запятую. Страны ООН узнаются по названию (USA, UK, Russia…) и получают код. Можно добавить и позже.">
              <textarea
                value={names}
                onChange={(e) => setNames(e.target.value)}
                rows={6}
                className={`${inputCls} py-2 leading-relaxed`}
                placeholder={"France\nChina\nUnited States\n…"}
                translate="no"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" kind="ghost" onClick={() => addSet(UN_MEMBERS.filter((n) => P5.includes(n.iso)).map((n) => n.name))}>
                <I.Plus size={15} /> P5
              </Btn>
              <Btn size="sm" kind="ghost" onClick={() => window.confirm("Добавить все 193 государства — члена ООН?") && addSet(UN_MEMBERS.map((n) => n.name))}>
                <I.Plus size={15} /> Все члены ООН
              </Btn>
              {names && <Btn size="sm" kind="ghost" onClick={() => setNames("")}>Очистить</Btn>}
            </div>
            {error && <p className="text-sm" style={{ color: "var(--mun-red)" }}>{error}</p>}
            <Btn kind="gold" size="lg" type="submit" disabled={!committee.trim() || busy} className="w-full sm:w-auto">
              {busy ? "Создаём…" : "Начать заседание"}
            </Btn>
          </form>
        </Panel>

        <div className="space-y-5">
          <Panel title="Мои заседания" hint={list.length ? "Хранятся в этом браузере." : undefined}>
            {list.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Здесь появятся заседания, которые вы создали или открыли по приглашению.</p>
            ) : (
              <ul className="space-y-2">
                {list.slice(0, 12).map((x) => (
                  <li key={x.code} className="flex items-center gap-2 rounded-md border" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
                    <Link href={`/muns/chair/${x.code}`} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center px-3 py-2">
                      <span className="truncate font-semibold" translate="no">{x.committee || x.code}</span>
                      <span className="truncate text-xs" style={{ color: "var(--mun-muted)" }}>
                        {isLocalCode(x.code) ? "только на этом устройстве" : <span translate="no">{x.code}</span>}
                        {" · "}
                        {fmtDate(x.updatedAt)}
                        {!x.key && !isLocalCode(x.code) ? " · просмотр" : ""}
                      </span>
                    </Link>
                    <button
                      type="button"
                      className="mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md"
                      style={{ color: "var(--mun-faint)" }}
                      aria-label="Убрать из списка"
                      onClick={() => {
                        if (!window.confirm(isLocalCode(x.code) ? "Удалить заседание с этого устройства? Восстановить его будет нельзя." : "Убрать из списка на этом устройстве? Заседание останется доступно по коду.")) return;
                        forgetSession(x.code);
                        setList(readIndex());
                      }}
                    >
                      <I.Close size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Открыть по коду" hint="Для сочеира — вставьте ссылку-приглашение; по одному коду откроется только просмотр.">
            <form onSubmit={open} className="flex gap-2">
              <input
                value={invite}
                onChange={(e) => {
                  setInvite(e.target.value);
                  setInviteError(null);
                }}
                className={`${inputCls} uppercase`}
                placeholder="K7MPQ2 или ссылка"
                aria-label="Код заседания или ссылка-приглашение"
                autoCapitalize="characters"
                translate="no"
              />
              <Btn kind="gold" type="submit" disabled={!invite.trim()}>Открыть</Btn>
            </form>
            {inviteError && <p className="mt-2 text-sm" style={{ color: "var(--mun-red)" }}>{inviteError}</p>}
          </Panel>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="font-[family-name:var(--font-mag)] text-2xl font-semibold">Что умеет пульт</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-lg border p-4" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-surface)" }}>
              <f.icon size={20} color="var(--mun-gold)" />
              <h3 className="mt-2 font-bold">{f.title}</h3>
              <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>{f.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
