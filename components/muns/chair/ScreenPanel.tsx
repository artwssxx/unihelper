"use client";

import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { displayStage, type ChairActionBody, type ChairSession, type StageKind } from "@/lib/munChair";
import { canUseScreens, openDisplay, type OpenResult } from "./screenTools";
import { Btn, Modal, Panel, Seg, Toggle, inputCls, soft } from "./ui";

// Экран зала в пульте: что сейчас на проекторе, затемнение, объявление, и окно «Экран для проектора» —
// три способа показа (отдельное окно на втором мониторе, показ на этом экране, другое устройство по ссылке
// или QR-коду) и вид экрана (тема, размер текста, поля от края, язык).

type D = (a: ChairActionBody) => void;

export const STAGE_LABEL: Record<StageKind, string> = {
  blackout: "Экран затемнён",
  announcement: "Объявление во весь экран",
  roll: "Перекличка",
  vote: "Голосование",
  motions: "Моушены",
  reply: "Right of reply",
  speech: "Выступления",
  caucus: "Кокус",
  suspended: "Перерыв",
  adjourned: "Заседание закрыто",
  voting: "Voting procedure",
  welcome: "Заставка: комитет и повестка",
};

const OPEN_TEXT: Record<string, string> = {
  external: "Открыто на втором экране. Если окно не во весь экран — нажмите на нём F.",
  unsupported: "Окно открыто. Перетащите его на проектор и нажмите F.",
  single: "Второй экран не найден. Подключите проектор в режиме «Расширить» или перетащите окно на проектор и нажмите F.",
  denied: "Доступ к экранам не разрешён — перетащите окно на проектор и нажмите F.",
  blocked: "Браузер заблокировал окно. Разрешите всплывающие окна для сайта или откройте ссылку ниже.",
};

export function displayUrl(code: string, fs = false) {
  return `${window.location.origin}/muns/chair/${code}/display${fs ? "?fs=1" : ""}`;
}

function Announce({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [text, setText] = useState(s.screen.announce?.text ?? "");
  const [full, setFull] = useState(s.screen.announce?.full ?? false);
  const a = s.screen.announce;
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        dispatch({ t: "announce", text, full });
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={280}
        placeholder="Объявление на экран: Lunch until 13:00"
        aria-label="Объявление на экран"
        className={`${inputCls} py-2`}
        translate="no"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Seg size="sm" label="Как показать" value={full ? "full" : "bar"} onChange={(v) => setFull(v === "full")} options={[{ value: "bar", label: "Полосой" }, { value: "full", label: "Во весь экран" }]} />
        <Btn size="sm" kind="gold" type="submit" disabled={!text.trim()}>{a ? "Обновить" : "Показать"}</Btn>
        {a && <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "announceClear" })}>Убрать</Btn>}
      </div>
    </form>
  );
}

/** Компактная панель в левой колонке пульта. */
export function ScreenPanel({ s, now, dispatch, onPresent, onOpen }: { s: ChairSession; now: number; dispatch: D; onPresent: () => void; onOpen: () => void }) {
  const stage = displayStage(s, now);
  return (
    <Panel
      title="Экран зала"
      hint={<span className="inline-flex items-center gap-1.5">Сейчас на экране: <b style={{ color: "var(--mun-ink)" }}>{STAGE_LABEL[stage.kind]}</b>{stage.banner ? " + объявление" : ""}</span>}
    >
      <div className="grid grid-cols-3 gap-2">
        <Btn size="sm" kind="gold" onClick={onPresent} title="Показ на этом экране (ноутбук повторяется на проекторе)">
          <I.Expand size={16} /> Показ
        </Btn>
        <Btn size="sm" kind={s.screen.blackout ? "gold" : "soft"} onClick={() => dispatch({ t: "screen", patch: { blackout: !s.screen.blackout } })} aria-pressed={s.screen.blackout} aria-keyshortcuts="B">
          {s.screen.blackout ? "Вернуть" : "Затемнить"}
        </Btn>
        <Btn size="sm" onClick={onOpen}>Настроить</Btn>
      </div>
      <div className="mt-3">
        <Announce s={s} dispatch={dispatch} />
      </div>
    </Panel>
  );
}

/** Окно «Экран для проектора»: способы показа и вид экрана. */
export function ScreenModal({ s, code, local, open, onClose, dispatch, onPresent }: { s: ChairSession; code: string; local: boolean; open: boolean; onClose: () => void; dispatch: D; onPresent: () => void }) {
  const [status, setStatus] = useState<OpenResult | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? displayUrl(code) : "";
  const set = (patch: Partial<ChairSession["screen"]>) => dispatch({ t: "screen", patch });

  useEffect(() => {
    if (!open || local || qr) return;
    let alive = true;
    void import("qrcode").then((m) => m.default.toDataURL(url, { margin: 1, width: 320, errorCorrectionLevel: "M" })).then((d) => alive && setQr(d)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, local, qr, url]);

  const key = status ? (status.kind === "window" ? status.reason : status.kind) : null;
  return (
    <Modal open={open} onClose={onClose} title="Экран для проектора" wide>
      <div className="grid gap-3 md:grid-cols-3">
        <section className="flex flex-col rounded-lg border p-3" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
          <h3 className="font-extrabold">На втором экране</h3>
          <p className="mt-1 flex-1 text-sm" style={{ color: "var(--mun-muted)" }}>
            Отдельное окно на проекторе, пульт остаётся у вас.{canUseScreens() ? " Chrome и Edge спросят доступ к экранам и откроют окно сразу на проекторе." : " Откроется новое окно — перетащите его на проектор и нажмите F."}
          </p>
          <Btn
            kind="gold"
            className="mt-3"
            onClick={async () => {
              setStatus(await openDisplay(displayUrl(code, true)));
            }}
          >
            <I.External size={16} /> Открыть окно
          </Btn>
          {key && <p className="mt-2 text-xs" style={{ color: key === "external" ? "var(--mun-green)" : "var(--mun-amber)" }} role="status">{OPEN_TEXT[key]}</p>}
        </section>
        <section className="flex flex-col rounded-lg border p-3" style={{ borderColor: "var(--mun-gold)", background: soft("gold", 6) }}>
          <h3 className="font-extrabold">На этом экране</h3>
          <p className="mt-1 flex-1 text-sm" style={{ color: "var(--mun-muted)" }}>
            Один ноутбук, экран повторяется на проекторе. Пульт становится экраном зала, панель управления — у нижнего края. Esc — назад к пульту.
          </p>
          <Btn kind="gold" className="mt-3" onClick={onPresent}><I.Expand size={16} /> Начать показ</Btn>
        </section>
        <section className="flex flex-col rounded-lg border p-3" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
          <h3 className="font-extrabold">На другом устройстве</h3>
          {local ? (
            <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>Заседание пока только на этом устройстве — получите код, чтобы открыть экран с другого.</p>
          ) : (
            <>
              <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>Ноутбук у проектора, телевизор, планшет. На экране нет оценок, заметок и ключа пульта.</p>
              <div className="mt-2 flex items-center gap-3">
                {qr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr} alt="QR-код экрана зала" width={112} height={112} className="h-28 w-28 shrink-0 rounded-md" />
                ) : (
                  <span className="h-28 w-28 shrink-0 animate-pulse rounded-md" style={{ background: "var(--mun-surface-2)" }} />
                )}
                <span className="mun-code min-w-0 break-all !text-[11px]" translate="no">{url.replace(/^https?:\/\//, "")}</span>
              </div>
              <Btn
                size="sm"
                className="mt-2"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {}
                }}
              >
                {copied ? <><I.Check size={16} /> Скопировано</> : <><I.Copy size={16} /> Скопировать ссылку</>}
              </Btn>
            </>
          )}
        </section>
      </div>

      <section className="mt-5 space-y-3">
        <h3 className="text-[13px] font-bold uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>Вид экрана</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">Тема</span>
            <Seg size="sm" label="Тема экрана" value={s.screen.theme} onChange={(v) => set({ theme: v })} options={[{ value: "dark", label: "Тёмная" }, { value: "light", label: "Светлая" }]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">Размер текста</span>
            <Seg size="sm" label="Размер текста" value={s.screen.scale} onChange={(v) => set({ scale: v })} options={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">Язык экрана</span>
            <Seg size="sm" label="Язык экрана" value={s.settings.screenLang} onChange={(v) => dispatch({ t: "settings", patch: { screenLang: v } })} options={[{ value: "en", label: "English" }, { value: "ru", label: "Русский" }]} />
          </div>
          <Toggle checked={s.screen.safe} onChange={(v) => set({ safe: v })} label="Поля от края" hint="Если проектор обрезает края картинки" />
        </div>
        <p className="text-xs" style={{ color: "var(--mun-muted)" }}>
          Светлая тема читается лучше в светлом зале и на слабых проекторах. Настройки сохраняются в заседании — отдельный экран применит их сам.
        </p>
      </section>
      <section className="mt-5">
        <h3 className="mb-2 text-[13px] font-bold uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>Объявление и затемнение</h3>
        <Announce s={s} dispatch={dispatch} />
        <div className="mt-3">
          <Toggle checked={s.screen.blackout} onChange={(v) => set({ blackout: v })} label="Затемнить экран (B)" hint="Чёрный экран, пока не вернёте" />
        </div>
      </section>
    </Modal>
  );
}
