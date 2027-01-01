"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { DEFAULT_SPEECH_SEC, isLocalCode, parseChairInvite } from "@/lib/munChair";
import { P5, presetNations, type PresetId } from "@/lib/munNations";
import DelegationPicker, { type NewDelegation } from "./DelegationPicker";
import { Btn, Field, Panel, Seg, Toggle, fmtDate, inputCls, quickLabel, soft } from "./ui";
import { createChair, deleteChair, readIndex, rememberSession, type ChairIndexItem } from "./useChairSession";

// /muns/chair: новое заседание как в MUN Command — комитет, повестка, набор делегаций в одно нажатие (СБ, ГА, ЕС,
// НАТО, АС), сетка флагов, свои делегации; мои заседания (из localStorage) и вход по коду или ссылке-приглашению.
// Без входа в аккаунт.

const FEATURES = [
  { icon: I.Users, title: "Перекличка и кворум", text: "Present, Present and voting, Absent — кворум, простое большинство и 2/3 считаются сами." },
  { icon: I.Timer, title: "Спикеры и таймер", text: "GSL с перетаскиванием, уступка времени, вопросы (POI), сигнал за 10 секунд и в конце, автопереход." },
  { icon: I.Flag, title: "Моушены по порядку", text: "Moderated, unmoderated, consultation of the whole, закрытие дебатов — по старшинству, с нужным большинством." },
  { icon: I.FileDoc, title: "Резолюции и поправки", text: "Рабочие документы, авторы и подписавшие с проверкой порога, дружественные и недружественные поправки." },
  { icon: I.Check, title: "Голосование", text: "Быстрый подсчёт или поимённо по алфавиту с «pass», вето в Совете Безопасности, история голосований." },
  { icon: I.Expand, title: "Экран для проектора", text: "Крупно оратор с флагом, таймер, очередь, моушен и живой подсчёт голосов — читается с последнего ряда." },
  { icon: I.UserPlus, title: "Сочеир на своём устройстве", text: "Одна ссылка — и вы ведёте заседание вдвоём: изменения видны у обоих." },
  { icon: I.Award, title: "Статистика для наград", text: "Выступления, время, вопросы, моушены, поправки, заметки о делегациях, отчёт для печати и .csv." },
];

const SPEECH_OPTIONS = [45, 60, 90, 120];

export default function ChairHome() {
  const router = useRouter();
  const [list, setList] = useState<ChairIndexItem[]>([]);
  const [committee, setCommittee] = useState("");
  const [agenda, setAgenda] = useState("");
  const [conference, setConference] = useState("");
  const [items, setItems] = useState<NewDelegation[]>([]);
  const [preset, setPreset] = useState<PresetId | null>(null);
  const [council, setCouncil] = useState(false);
  const [speechSec, setSpeechSec] = useState(DEFAULT_SPEECH_SEC);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);

  useEffect(() => setList(readIndex()), []);

  const elected = items.filter((x) => !x.iso || !P5.includes(x.iso)).length;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!committee.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = await createChair({ committee, agenda, conference, delegations: items, speechSec, council });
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
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:pt-12">
      <header className="max-w-3xl">
        <div className="mun-code" style={{ color: "var(--mun-gold)" }}>Для чеиров · бесплатно · без регистрации</div>
        <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Пульт чеира</h1>
        <p className="mt-3 text-lg" style={{ color: "var(--mun-muted)" }}>
          Ведите заседание комитета Model UN с ноутбука, планшета или телефона, а на проекторе — экран зала. Работает и без интернета.
        </p>
      </header>

      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] lg:items-start">
        <Panel title="Новое заседание">
          <form onSubmit={create} className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Комитет" hint="Например, Security Council или Human Rights Council">
                <input value={committee} onChange={(e) => setCommittee(e.target.value)} className={inputCls} required maxLength={120} placeholder="Security Council" translate="no" />
              </Field>
              <Field label="Конференция" hint="По желанию">
                <input value={conference} onChange={(e) => setConference(e.target.value)} className={inputCls} maxLength={120} placeholder="TashMUN 2027" translate="no" />
              </Field>
              <Field label="Повестка (agenda)" className="sm:col-span-2">
                <input value={agenda} onChange={(e) => setAgenda(e.target.value)} className={inputCls} maxLength={400} placeholder="The question of…" translate="no" />
              </Field>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold">
                Делегации{items.length ? ` · ${items.length}` : ""} <span className="font-normal" style={{ color: "var(--mun-muted)" }}>— можно добавить и позже</span>
              </p>
              <DelegationPicker
                selected={items}
                activePreset={preset}
                onPreset={(p) => {
                  if (items.length && preset !== p.id && !window.confirm(`Заменить выбранные делегации набором «${p.label}»?`)) return;
                  setItems(presetNations(p.id).map((n) => ({ name: n.name, iso: n.iso, observer: false })));
                  setPreset(p.id);
                  setCouncil(Boolean(p.council));
                  if (!committee.trim()) setCommittee(p.committee);
                }}
                onToggle={(n, on) => {
                  const k = n.name.toLowerCase();
                  if (on) setItems((xs) => (xs.some((x) => x.name.toLowerCase() === k) ? xs : [...xs, { name: n.name, iso: n.iso, observer: Boolean(n.observer) }]));
                  else setItems((xs) => xs.filter((x) => x.name.toLowerCase() !== k));
                }}
                onAddCustom={(it) => setItems((xs) => (xs.some((x) => x.name.toLowerCase() === it.name.toLowerCase()) ? xs : [...xs, it]))}
                banner={
                  preset === "unsc" ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm" style={{ borderColor: elected === 10 ? soft("green", 50) : soft("gold", 45), background: elected === 10 ? soft("green", 10) : soft("gold", 8) }}>
                      <b>Непостоянные члены: {elected} из 10.</b>
                      <span style={{ color: "var(--mun-muted)" }}>{elected === 10 ? "Состав Совета полный — 15 членов." : "P5 уже в списке — отметьте 10 избранных членов в сетке ниже."}</span>
                    </div>
                  ) : null
                }
              />
              {items.length > 0 && (
                <button type="button" className="mt-2 min-h-10 text-sm underline underline-offset-2" style={{ color: "var(--mun-muted)" }} onClick={() => { setItems([]); setPreset(null); }}>
                  Очистить список
                </button>
              )}
            </div>

            <div className="grid gap-4 rounded-md border p-3 sm:grid-cols-2" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
              <div>
                <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Время выступления в GSL</div>
                <Seg size="sm" label="Время выступления" value={String(speechSec)} onChange={(v) => setSpeechSec(Number(v))} options={SPEECH_OPTIONS.map((v) => ({ value: String(v), label: quickLabel(v) }))} />
              </div>
              <Toggle checked={council} onChange={setCouncil} label="Правила Совета Безопасности" hint="9 голосов «за» из 15 и вето постоянных членов при голосовании по существу" />
            </div>

            {error && <p className="text-sm" style={{ color: "var(--mun-red)" }}>{error}</p>}
            <Btn kind="gold" size="lg" type="submit" disabled={!committee.trim() || busy} className="w-full sm:w-auto">
              {busy ? "Создаём…" : "Начать заседание"} <I.ArrowRight size={18} />
            </Btn>
          </form>
        </Panel>

        <div className="space-y-5 lg:sticky lg:top-28">
          <Panel title="Мои заседания" hint={list.length ? "Хранятся в этом браузере." : undefined}>
            {list.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Здесь появятся заседания, которые вы создали или открыли по приглашению.</p>
            ) : (
              <ul className="space-y-2">
                {list.slice(0, 12).map((x) => (
                  <li key={x.code} className="flex items-center gap-1 rounded-md border" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
                    <Link href={`/muns/chair/${x.code}`} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center px-3 py-2">
                      <span className="truncate font-semibold" translate="no">{x.committee || x.code}</span>
                      <span className="truncate text-xs" style={{ color: "var(--mun-muted)" }}>
                        {isLocalCode(x.code) ? "только на этом устройстве" : <span className="mun-code" translate="no">{x.code}</span>}
                        {" · "}
                        {fmtDate(x.updatedAt)}
                        {!x.key && !isLocalCode(x.code) ? " · просмотр" : ""}
                      </span>
                    </Link>
                    <button
                      type="button"
                      className="mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md"
                      style={{ color: "var(--mun-faint)" }}
                      aria-label={x.key || isLocalCode(x.code) ? "Удалить заседание" : "Убрать из списка"}
                      title={x.key || isLocalCode(x.code) ? "Удалить заседание" : "Убрать из списка"}
                      onClick={async () => {
                        const owner = Boolean(x.key) || isLocalCode(x.code);
                        if (!window.confirm(owner ? "Удалить заседание насовсем? Экран проектора и ссылка сочеира перестанут работать." : "Убрать из списка на этом устройстве? Заседание останется доступно по коду.")) return;
                        const ok = await deleteChair(x.code);
                        if (!ok) window.alert("Не удалось удалить: нет связи с сервером. Попробуйте позже.");
                        setList(readIndex());
                      }}
                    >
                      <I.Trash size={16} />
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
        <h2 className="text-2xl font-extrabold tracking-tight">Что умеет пульт</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
