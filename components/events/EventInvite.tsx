"use client";

import { FORMAT_LABEL, eventFormat, typeName, whenText } from "@/lib/content/events";
import { useLang } from "@/lib/i18n/lang";
import { useContent } from "@/lib/useContent";
import { Calendar } from "@/components/icons";
import { coverSrc, isOurCover } from "@/lib/coverLayout";

// Ивент, на который человек пришёл по ссылке записи: на экране входа и в анкете — чтобы было видно,
// ради чего регистрация и что после неё сразу откроется запись.
export default function EventInvite({ id, stage }: { id: string; stage: "login" | "quiz" }) {
  const { events } = useContent();
  const lang = useLang();
  const e = events.find((x) => x.id === id);
  if (!e) return null;
  const f = eventFormat(e);
  const how = e.registrationMode === "application" ? "подать заявку" : e.registrationMode === "external" ? "перейти к регистрации у организатора" : "записаться";
  return (
    <section className="flex gap-4 rounded-2xl border border-line bg-primary-soft p-4" aria-label="Ивент по ссылке">
      {e.cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- обложка из ленты ивентов
        <img src={coverSrc(e.cover, process.env.NEXT_PUBLIC_SUPABASE_URL, 640) ?? e.cover} alt="" className={`hidden aspect-[16/9] w-36 flex-none rounded-xl bg-line-3 sm:block ${isOurCover(e.cover, process.env.NEXT_PUBLIC_SUPABASE_URL) ? "object-cover" : "object-contain"}`} />
      ) : null}
      <div className="min-w-0">
        <div className="text-xs font-bold uppercase tracking-wide text-primary-ink">{stage === "login" ? "Запись на ивент" : "После анкеты — запись на ивент"}</div>
        <div className="mt-1 text-lg font-extrabold leading-snug" translate="no">{e.title}</div>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-body">
          <Calendar size={14} className="flex-none text-muted" />
          <span translate="no">{whenText(e, lang)}</span>
          <span aria-hidden>·</span>
          <span>{typeName(e)}</span>
          <span aria-hidden>·</span>
          <span>{FORMAT_LABEL[f]}</span>
          {f !== "online" && <><span aria-hidden>·</span><span translate="no">{e.location}</span></>}
        </p>
        <p className="mt-2 text-sm text-body">
          {stage === "login"
            ? `Чтобы ${how}, войди или зарегистрируйся: вход через Telegram, Google или почту, потом короткая анкета — и сразу откроется этот ивент.`
            : `Заполни анкету — после неё сразу откроется этот ивент, чтобы ${how}.`}
        </p>
      </div>
    </section>
  );
}
