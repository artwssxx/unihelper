"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { apiFetch } from "@/lib/auth";
import { KIND_HINT, KIND_LABEL, PLATFORM_LABEL, SHOT_MAX, shotType, SUPPORT_KINDS, supportError, TEXT_MAX, type SupportKind, type SupportPlatform, type SupportTicket } from "@/lib/support";

// Форма «Сообщить о проблеме»: тип, текст, скриншот по желанию. Вместе с текстом уходят страница, с которой пришли
// (AppShell запоминает её в sessionStorage uh-prev-path), платформа (сайт, Telegram, приложение) и язык — это видно в форме.

/** Где открыт кабинет: приложение для телефона (сайт внутри него), мини-приложение Telegram или браузер. */
export function supportPlatform(): SupportPlatform {
  try {
    if (document.documentElement.dataset.app === "1" || sessionStorage.getItem("uh-app") === "1") return "app";
    if (document.documentElement.dataset.tg === "1" || sessionStorage.getItem("uh-tg") === "1") return "tg";
  } catch {}
  return "web";
}

/** Страница, с которой пришли в поддержку: ?from=… или последняя страница кабинета до /support. */
function fromPath(): string {
  try {
    const q = new URLSearchParams(location.search).get("from");
    if (q?.startsWith("/") && !q.startsWith("//")) return q;
    return sessionStorage.getItem("uh-prev-path") || "/support";
  } catch {
    return "/support";
  }
}

export default function SupportForm({ onSent }: { onSent: (t: SupportTicket) => void }) {
  const [kind, setKind] = useState<SupportKind>("bug");
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ctx, setCtx] = useState<{ path: string; platform: SupportPlatform } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setCtx({ path: fromPath(), platform: supportPlatform() }), []);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const pick = async (f: File | undefined) => {
    setFileError("");
    if (!f) return;
    // Тип — по первым байтам, размер — целиком (так же проверит сервер).
    if (!shotType(new Uint8Array(await f.slice(0, 16).arrayBuffer()))) return setFileError("Нужна картинка: JPG, PNG или WEBP.");
    if (f.size > SHOT_MAX) return setFileError("Скриншот больше 4 МБ — сделай его поменьше или обрежь.");
    setFile({ file: f, url: URL.createObjectURL(f) });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (text.trim().length < 5) return setError("Опиши подробнее — хотя бы пару слов.");
    setBusy(true);
    setError("");
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("text", text.trim());
    fd.set("path", ctx?.path ?? "/support");
    fd.set("platform", ctx?.platform ?? "web");
    if (file) fd.set("file", file.file, file.file.name);
    try {
      const r = await apiFetch("/api/support", { method: "POST", body: fd });
      const j = (await r.json().catch(() => null)) as { ticket?: SupportTicket; error?: string } | null;
      if (!r.ok || !j?.ticket) throw new Error(j?.error ?? "network");
      setText("");
      setFile(null);
      if (input.current) input.current.value = "";
      onSent(j.ticket);
    } catch (err) {
      setError(supportError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4" aria-label="Сообщить о проблеме">
      <div>
        <h2 className="m-0 text-xl font-extrabold">Сообщить о проблеме</h2>
        <p className="mt-1 text-sm text-body">Ответ команды придёт сюда, в уведомления и в Telegram-бот, если он подключён.</p>
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:gap-2" role="radiogroup" aria-label="Тип обращения">
        {SUPPORT_KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} data-on={kind === k} onClick={() => setKind(k)} className="chip min-h-10 justify-center whitespace-nowrap px-1.5 text-sm sm:px-4">
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">Текст обращения</span>
        <textarea
          className="input min-h-36 resize-y"
          value={text}
          maxLength={TEXT_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder={KIND_HINT[kind]}
        />
        <span className={`mt-1 block text-right text-xs tabular-nums ${text.length > TEXT_MAX - 100 ? "text-orange-ink" : "text-muted"}`}>{`${text.length} / ${TEXT_MAX}`}</span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id="support-shot" onChange={(e) => void pick(e.target.files?.[0])} />
        {file ? (
          <div className="flex items-center gap-3 rounded-2xl border border-line p-2 pr-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- превью локального файла, next/image не нужен */}
            <img src={file.url} alt="Скриншот" className="h-14 w-14 rounded-xl object-cover" />
            <span className="max-w-[180px] truncate text-sm" translate="no">{file.file.name}</span>
            <button type="button" className="flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-line-3" aria-label="Убрать скриншот" onClick={() => { setFile(null); if (input.current) input.current.value = ""; }}>
              <I.Close size={16} />
            </button>
          </div>
        ) : (
          <label htmlFor="support-shot" className="btn-secondary cursor-pointer py-2.5 text-sm">
            <I.Plus size={18} /> Прикрепить скриншот
          </label>
        )}
        <span className="text-xs text-muted">JPG, PNG или WEBP до 4 МБ — по желанию</span>
      </div>
      {fileError && <p className="text-sm font-semibold text-red" role="alert">{fileError}</p>}

      {ctx && (
        <p className="rounded-xl bg-line-3 px-3 py-2 text-xs leading-relaxed text-muted">
          Вместе с сообщением отправим: страницу <span translate="no">{ctx.path}</span>, где открыт UniHelper ({PLATFORM_LABEL[ctx.platform]}) и язык интерфейса. Номер карты и пароли не пиши.
        </p>
      )}
      {error && <p className="text-sm font-semibold text-red" role="alert">{error}</p>}
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy}>{busy ? "Отправляем…" : "Отправить"}</button>
    </form>
  );
}
