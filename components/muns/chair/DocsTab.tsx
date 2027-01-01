"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import {
  AMEND_STAGE_LABEL, RES_STAGE_LABEL, activeVoteOf, delName, delegationById, nextCode, resLabel, resolutionCheck, signaturesNeeded,
  type Amendment, type ChairActionBody, type ChairSession, type Resolution, type ResStage,
} from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { Btn, DelegationGrid, Field, Flag, Panel, Seg, Tag, inputCls, soft, type Tone } from "./ui";

// Документы комитета: рабочие документы (working papers) → проекты резолюций (draft resolutions, номер «DR 1.1»)
// с авторами (2–3) и подписавшими — пульт проверяет порог подписей (по умолчанию четверть комитета) → внесён
// на обсуждение → голосование → принят / не принят. Поправки к проекту: дружественная (все авторы согласны) —
// принимается сразу; недружественная — моушен, обсуждение и голосование по существу (вкладка «Голосование»).

type D = (a: ChairActionBody) => void;

const STAGE_TONE: Record<ResStage, Tone> = { wp: "muted", draft: "blue", introduced: "gold", voting: "amber", passed: "green", failed: "red" };
const AMEND_TONE: Record<Amendment["stage"], Tone> = { pending: "amber", accepted: "green", debate: "gold", voting: "amber", passed: "green", failed: "red", withdrawn: "muted" };
const FLOW: ResStage[] = ["wp", "draft", "introduced", "voting", "passed"];

function Stepline({ stage }: { stage: ResStage }) {
  const at = stage === "failed" ? 4 : FLOW.indexOf(stage);
  return (
    <ol className="flex flex-wrap items-center gap-1 text-[11px] font-bold uppercase tracking-wide" aria-label="Этап документа">
      {FLOW.map((st, i) => (
        <li key={st} className="flex items-center gap-1">
          <span className="rounded px-1.5 py-0.5" style={i === at ? { background: stage === "failed" ? "var(--mun-red)" : "var(--mun-gold)", color: "var(--mun-on-gold)" } : { color: i < at ? "var(--mun-ink)" : "var(--mun-faint)" }}>
            {i === 4 && stage === "failed" ? RES_STAGE_LABEL.failed : RES_STAGE_LABEL[st]}
          </span>
          {i < FLOW.length - 1 && <span style={{ color: "var(--mun-faint)" }}>·</span>}
        </li>
      ))}
    </ol>
  );
}

function People({ s, r }: { s: ChairSession; r: Resolution }) {
  const row = (ids: string[], label: string) =>
    ids.length ? (
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="w-24 shrink-0 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>{label}</span>
        {ids.map((id) => {
          const d = delegationById(s, id);
          return (
            <span key={id} className="inline-flex min-h-8 items-center gap-1.5 rounded-md border px-1.5" style={{ borderColor: "var(--mun-line-2)" }}>
              <Flag iso={d?.iso ?? null} name={d?.name} size="xs" /> <span className="font-semibold" translate="no">{d?.name ?? "—"}</span>
            </span>
          );
        })}
      </div>
    ) : null;
  return (
    <div className="space-y-1.5">
      {row(r.sponsors, "Авторы")}
      {row(r.signatories, "Подписали")}
      {!r.sponsors.length && !r.signatories.length && <p className="text-sm" style={{ color: "var(--mun-faint)" }}>Авторов и подписавших пока нет.</p>}
      {r.note && <p className="text-sm" style={{ color: "var(--mun-muted)" }} translate="no">{r.note}</p>}
    </div>
  );
}

function AmendForm({ s, r, dispatch, onDone }: { s: ChairSession; r: Resolution; dispatch: D; onDone: () => void }) {
  const [text, setText] = useState("");
  const [proposer, setProposer] = useState("");
  const [friendly, setFriendly] = useState(false);
  return (
    <form
      className="space-y-3 rounded-md border p-3"
      style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        dispatch({ t: "amendAdd", id: chairUid(8), resId: r.id, text, proposer: proposer || null, friendly });
        onDone();
      }}
    >
      <Field label="Текст поправки" hint="Что добавить, изменить или вычеркнуть: «Strike operative clause 3», «Add after clause 5: …»">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1500} className={`${inputCls} py-2`} translate="no" />
      </Field>
      <Field label="Кто вносит">
        <select value={proposer} onChange={(e) => setProposer(e.target.value)} className={inputCls}>
          <option value="">Не указано</option>
          {s.delegations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </Field>
      <div>
        <div className="mb-1 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Авторы проекта согласны?</div>
        <Seg
          size="sm"
          label="Вид поправки"
          value={friendly ? "yes" : "no"}
          onChange={(v) => setFriendly(v === "yes")}
          options={[{ value: "yes", label: "Все согласны — дружественная" }, { value: "no", label: "Нет — недружественная" }]}
        />
        <p className="mt-1 text-xs" style={{ color: "var(--mun-muted)" }}>
          {friendly ? "Принимается сразу, без голосования." : "Нужен моушен Introduce amendment, обсуждение и голосование по существу."}
          {r.sponsors.length > 0 && <> Авторы: <span translate="no">{r.sponsors.map((id) => delName(s, id)).join(", ")}</span>.</>}
        </p>
      </div>
      <div className="flex gap-2">
        <Btn kind="gold" type="submit" disabled={!text.trim()}><I.Plus size={16} /> Внести поправку</Btn>
        <Btn kind="ghost" onClick={onDone}>Отмена</Btn>
      </div>
    </form>
  );
}

function AmendRow({ s, a, dispatch }: { s: ChairSession; a: Amendment; dispatch: D }) {
  const voteOpen = Boolean(activeVoteOf(s));
  return (
    <li className="rounded-md border p-3" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="mun-code !text-[13px]">{a.code}</b>
        {a.stage !== "voting" && (
          <button type="button" className="order-last ml-auto inline-flex h-10 w-10 items-center justify-center rounded-md" style={{ color: "var(--mun-faint)" }} onClick={() => window.confirm(`Удалить поправку ${a.code}?`) && dispatch({ t: "amendRemove", id: a.id })} aria-label="Удалить поправку">
            <I.Trash size={15} />
          </button>
        )}
        <Tag tone={AMEND_TONE[a.stage]}>{AMEND_STAGE_LABEL[a.stage]}</Tag>
        <Tag>{a.friendly ? "дружественная" : "недружественная"}</Tag>
        {a.proposer && (
          <span className="inline-flex items-center gap-1.5 text-sm" style={{ color: "var(--mun-muted)" }}>
            <Flag iso={delegationById(s, a.proposer)?.iso ?? null} name={delName(s, a.proposer)} size="xs" /> <span translate="no">{delName(s, a.proposer)}</span>
          </span>
        )}
      </div>
      <p className="mt-1.5 whitespace-pre-line break-words text-sm" translate="no">{a.text}</p>
      <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
        {a.stage === "pending" && (
          <>
            <Btn size="sm" onClick={() => dispatch({ t: "amendStage", id: a.id, stage: "debate" })} title="Без моушена — решением председателя">На обсуждение</Btn>
            <span className="self-center text-xs" style={{ color: "var(--mun-muted)" }}>или моушен Introduce amendment во вкладке «Моушены»</span>
          </>
        )}
        {(a.stage === "pending" || a.stage === "debate") && (
          <>
            <Btn size="sm" kind="gold" disabled={voteOpen} onClick={() => dispatch({ t: "voteOpen", id: chairUid(8), subject: "amendment", refId: a.id })}>Голосовать</Btn>
            <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "amendStage", id: a.id, stage: "withdrawn" })}>Отозвана</Btn>
          </>
        )}
      </div>
    </li>
  );
}

function DocCard({ s, r, dispatch }: { s: ChairSession; r: Resolution; dispatch: D }) {
  const [signing, setSigning] = useState(false);
  const [editing, setEditing] = useState(false);
  const [amending, setAmending] = useState(false);
  const chk = resolutionCheck(s, r);
  const amends = s.amendments.filter((a) => a.resId === r.id);
  const locked = r.stage === "voting" || r.stage === "passed" || r.stage === "failed";
  const vote = r.voteId ? s.votes.find((v) => v.id === r.voteId) : null;
  const voteOpen = Boolean(activeVoteOf(s));
  const roleOf = (id: string) => (r.sponsors.includes(id) ? "sponsor" : r.signatories.includes(id) ? "signatory" : null);

  return (
    <Panel
      title={<span className="flex flex-wrap items-center gap-2"><span translate="no">{resLabel(r)}</span> <Tag tone={STAGE_TONE[r.stage]}>{RES_STAGE_LABEL[r.stage]}</Tag></span>}
      actions={
        <>
          {!locked && <Btn size="sm" kind={editing ? "gold" : "ghost"} onClick={() => setEditing((x) => !x)} aria-label="Изменить номер и название"><I.Pen size={15} /></Btn>}
          {r.stage !== "voting" && <Btn size="sm" kind="ghost" onClick={() => window.confirm(`Удалить ${resLabel(r)} вместе с поправками?`) && dispatch({ t: "resRemove", id: r.id })} aria-label="Удалить документ"><I.Trash size={15} /></Btn>}
        </>
      }
    >
      <Stepline stage={r.stage} />

      {editing && (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[8rem_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            dispatch({ t: "resEdit", id: r.id, code: String(f.get("code") ?? ""), title: String(f.get("title") ?? "") });
            setEditing(false);
          }}
        >
          <Field label="Номер"><input name="code" defaultValue={r.code} className={inputCls} maxLength={24} translate="no" /></Field>
          <Field label="Название"><input name="title" defaultValue={r.title} className={inputCls} maxLength={160} translate="no" /></Field>
          <Btn kind="gold" type="submit">Сохранить</Btn>
        </form>
      )}

      <div className="mt-3"><People s={s} r={r} /></div>

      {!locked && (
        <div className="mt-3">
          <Btn size="sm" kind={signing ? "gold" : "soft"} onClick={() => setSigning((x) => !x)} aria-expanded={signing}>
            <I.Users size={16} /> Авторы и подписи
          </Btn>
          {signing && (
            <div className="mt-2 rounded-md border p-3" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
              <p className="mb-2 text-xs" style={{ color: "var(--mun-muted)" }}>Нажимайте по кругу: первое нажатие — <b>автор</b>, второе — <b>подписал</b>, третье — убрать.</p>
              <DelegationGrid
                delegations={s.delegations}
                isOn={(d) => Boolean(roleOf(d.id))}
                dimAbsent={false}
                note={(d) => {
                  const role = roleOf(d.id);
                  return role ? <span className="text-[10px] font-extrabold uppercase" style={{ color: role === "sponsor" ? "var(--mun-gold)" : "var(--mun-muted)" }}>{role === "sponsor" ? "автор" : "подпись"}</span> : null;
                }}
                onPick={(d) => {
                  const role = roleOf(d.id);
                  dispatch({ t: "resSign", id: r.id, delegationId: d.id, role: role === null ? "sponsor" : role === "sponsor" ? "signatory" : null });
                }}
              />
            </div>
          )}
        </div>
      )}

      {(r.stage === "wp" || r.stage === "draft") && (
        <div className="mt-3 rounded-md border px-3 py-2.5 text-sm" style={{ borderColor: chk.ok ? soft("green", 50) : soft("amber", 50), background: chk.ok ? soft("green", 8) : soft("amber", 8) }}>
          <div className="font-semibold">
            Авторов {chk.sponsors} (нужно {s.settings.sponsorsMin}–{s.settings.sponsorsMax}) · авторов и подписавших {chk.signed} из {chk.needed}
          </div>
          {chk.problems.length > 0 && <ul className="mt-1 list-disc pl-5 text-[13px]" style={{ color: "var(--mun-muted)" }}>{chk.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {r.stage === "wp" && (
          <>
            <Btn size="sm" kind="gold" disabled={!chk.ok} onClick={() => dispatch({ t: "resStage", id: r.id, stage: "draft" })}>Принять как проект</Btn>
            {!chk.ok && <Btn size="sm" kind="ghost" onClick={() => window.confirm("Принять как проект резолюции без нужных подписей?") && dispatch({ t: "resStage", id: r.id, stage: "draft", force: true })}>Принять без порога</Btn>}
          </>
        )}
        {r.stage === "draft" && (
          <>
            <Btn size="sm" kind="gold" onClick={() => dispatch({ t: "resStage", id: r.id, stage: "introduced" })} title="Решением председателя; по правилам — моушен Introduce draft resolution">Внести на обсуждение</Btn>
            <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "resStage", id: r.id, stage: "wp" })}>Вернуть в рабочие</Btn>
          </>
        )}
        {(r.stage === "introduced" || r.stage === "draft") && (
          <>
            <Btn size="sm" kind={amending ? "gold" : "soft"} onClick={() => setAmending((x) => !x)} aria-expanded={amending}><I.Plus size={16} /> Поправка</Btn>
            <Btn size="sm" kind={r.stage === "introduced" ? "gold" : "soft"} disabled={voteOpen} onClick={() => {
              const waiting = amends.filter((a) => a.stage === "pending" || a.stage === "debate").length;
              if (waiting && !window.confirm(`Поправок без голосования: ${waiting}. По правилам сначала голосуют поправки. Начать голосование по проекту?`)) return;
              dispatch({ t: "voteOpen", id: chairUid(8), subject: "resolution", refId: r.id });
            }}>Голосовать по проекту</Btn>
          </>
        )}
      </div>

      {!locked && (
        <div className="mt-2">
          <Btn size="sm" kind={s.screen.doc === r.id ? "gold" : "ghost"} onClick={() => dispatch({ t: "screen", patch: { doc: s.screen.doc === r.id ? null : r.id } })} aria-pressed={s.screen.doc === r.id}>
            <I.Expand size={15} /> {s.screen.doc === r.id ? "На экране зала — убрать" : "Показать на экране зала"}
          </Btn>
        </div>
      )}

      {vote?.result && (r.stage === "passed" || r.stage === "failed") && (
        <p className="mt-3 text-sm font-semibold" style={{ color: r.stage === "passed" ? "var(--mun-green)" : "var(--mun-red)" }}>
          {r.stage === "passed" ? "Принят" : "Не принят"}: за {vote.result.yes}, против {vote.result.no}, воздержались {vote.result.abstain}; нужно {vote.result.needed}{vote.result.veto ? " · вето" : ""}.
        </p>
      )}

      {amending && <div className="mt-3"><AmendForm s={s} r={r} dispatch={dispatch} onDone={() => setAmending(false)} /></div>}

      {amends.length > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Поправки · {amends.length}</div>
          <ul className="space-y-2">{amends.map((a) => <AmendRow key={a.id} s={s} a={a} dispatch={dispatch} />)}</ul>
        </div>
      )}
    </Panel>
  );
}

export default function DocsTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [stage, setStage] = useState<"wp" | "draft">("wp");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const docs = s.resolutions.slice().reverse();
  return (
    <div className="space-y-4">
      <Panel
        title="Новый документ"
        hint={`Порог: ${s.settings.sponsorsMin}–${s.settings.sponsorsMax} автора, авторов и подписавших вместе — ${signaturesNeeded(s)} (${s.settings.signPct}% комитета). Меняется в настройках.`}
      >
        <form
          className="grid gap-3 sm:grid-cols-[auto_8rem_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            dispatch({ t: "resAdd", id: chairUid(8), stage, code, title });
            setCode("");
            setTitle("");
          }}
        >
          <Seg size="sm" label="Вид" value={stage} onChange={setStage} options={[{ value: "wp", label: "Рабочий" }, { value: "draft", label: "Проект" }]} />
          <Field label="Номер"><input value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} placeholder={nextCode(s, stage)} maxLength={24} translate="no" /></Field>
          <Field label="Название (по желанию)"><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Water security in the Sahel" maxLength={160} translate="no" /></Field>
          <Btn kind="gold" type="submit"><I.Plus size={16} /> Добавить</Btn>
        </form>
      </Panel>
      {docs.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm" style={{ borderColor: "var(--mun-line)", color: "var(--mun-muted)" }}>
          Документов пока нет. Добавьте рабочий документ, отметьте авторов и подписавших — пульт проверит порог и переведёт его в проект резолюции.
        </p>
      ) : (
        docs.map((r) => <DocCard key={r.id} s={s} r={r} dispatch={dispatch} />)
      )}
    </div>
  );
}
