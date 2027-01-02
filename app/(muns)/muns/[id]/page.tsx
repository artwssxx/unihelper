import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as I from "@/components/icons";
import MunActions, { MunMobileBar } from "@/components/muns/MunActions";
import { RegStamp } from "@/components/muns/MunAgenda";
import MunDescription from "@/components/muns/MunDescription";
import MunLogo from "@/components/muns/MunLogo";
import { RegDeadline } from "@/components/muns/RegDeadline";
import { COMMITTEE_LEVEL_LABEL, FORMAT_LABEL, isTbaPerson, LEVEL_LABEL, munDates, priceLabel, type MunCommittee, type MunItem, type MunPerson } from "@/lib/muns";
import { coverSrc } from "@/lib/coverLayout";
import { SITE_URL } from "@/lib/site";
import { getMuns } from "@/lib/server/muns";

export const revalidate = 60;

const serif = "font-[family-name:var(--font-mag)]";

async function findMun(id: string): Promise<MunItem | null> {
  return (await getMuns()).find((m) => m.id === id && m.published) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const m = await findMun((await params).id);
  if (!m) return { title: "MUN не найден" };
  const desc = [munDates(m), [m.city, m.venue].filter(Boolean).join(", "), priceLabel(m)].filter(Boolean).join(" · ");
  const img = m.cover || m.logo;
  return { title: m.name, description: desc, openGraph: { title: `${m.name} · uniMUNs`, description: desc, ...(img ? { images: [img.startsWith("/") ? `${SITE_URL}${img}` : img] } : {}) } };
}

/** Код документа в духе ООН: UMUN/2027/SIF. */
const docCode = (m: MunItem) => `UMUN/${m.startDate?.slice(0, 4) ?? "TBA"}/${(m.shortName || m.id.split("-")[0]).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)}`;

/** Председатель комитета: портрет (вырезан с постера организатора) на круге цвета MUN, имя и роль. Main Chair — первым и с меткой. */
function ChairCard({ p, brand }: { p: MunPerson; brand: string | null }) {
  const tba = isTbaPerson(p);
  const main = !tba && /main|head\s*chair|president|secretary.?general|главн|генеральн/i.test(p.role) && !/deputy|vice|co-|заместит/i.test(p.role);
  const initials = p.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const tint = brand ?? "var(--mun-gold)";
  return (
    <figure className="flex flex-col items-center text-center">
      <span
        className="relative block aspect-square w-[76px] overflow-hidden rounded-full sm:w-[96px]"
        style={{ background: `radial-gradient(circle at 50% 30%, color-mix(in srgb, ${tint} 38%, var(--mun-surface-2)), color-mix(in srgb, ${tint} 72%, var(--mun-bg)))`, boxShadow: main ? `0 0 0 3px var(--mun-bg), 0 0 0 5px ${tint}` : "0 0 0 1px var(--mun-line)" }}
      >
        {p.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photo} alt={tba ? "" : p.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-lg font-extrabold" style={{ color: "var(--mun-on-gold)" }} aria-hidden>{initials}</span>
        )}
      </span>
      <figcaption className="mt-2.5 min-w-0">
        <p className={`text-sm leading-tight ${tba ? "font-semibold italic" : "font-bold"}`} style={tba ? { color: "var(--mun-muted)" } : undefined} translate="no">{p.name}</p>
        {p.role && <p className="mun-code mt-1" style={{ color: main ? "var(--mun-gold)" : "var(--mun-muted)" }} translate="no">{p.role}</p>}
      </figcaption>
    </figure>
  );
}

/** Комитет как табличка делегации: название крупно, полное — строкой, повестки «Topic A/B», чеиры. */
function Committee({ c, mun }: { c: MunCommittee; mun: MunItem }) {
  const q = `Помоги подготовиться к комитету ${c.name}${c.agenda[0] ? ` с повесткой «${c.agenda[0]}»` : ""} на ${mun.name}: с чего начать исследование и как построить позицию страны?`;
  const meta = [c.level ? COMMITTEE_LEVEL_LABEL[c.level] : "", c.language, c.seats ? `мест: ${c.seats}` : ""].filter(Boolean);
  return (
    <article id={`c-${c.id}`} className="scroll-mt-28 border" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
      <header className="relative border-b-[3px] px-5 pb-4 pt-5" style={{ borderColor: "var(--mun-ink)" }}>
        {c.closed && (
          <span className="mun-closed" role="img" aria-label="Набор в комитет закрыт" translate="no">
            <small>Officially</small>
            <b>Closed</b>
          </span>
        )}
        <h3 className={`${serif} text-3xl font-semibold uppercase tracking-wide`} translate="no">{c.name}</h3>
        {c.fullName && <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }} translate="no">{c.fullName}</p>}
        {meta.length > 0 && <p className="mun-code mt-2" style={{ color: "var(--mun-faint)" }}>{meta.join(" · ")}</p>}
      </header>
      <div className="space-y-5 p-5">
        {c.agenda.length > 0 && (
          <ol className="space-y-2.5">
            {c.agenda.map((a, i) => (
              <li key={i} className="grid grid-cols-[72px_1fr] gap-3 text-[15px]">
                <span className="mun-code pt-0.5" style={{ color: "var(--mun-gold)" }}>{c.agenda.length > 1 ? `Topic ${String.fromCharCode(65 + i)}` : "Повестка"}</span>
                <span translate="no">{a}</span>
              </li>
            ))}
          </ol>
        )}
        {c.description && <p className="text-sm" style={{ color: "var(--mun-muted)" }}>{c.description}</p>}
        {c.chairs.length > 0 && (
          <div>
            <p className="mun-code mb-3" style={{ color: "var(--mun-faint)" }}>Президиум</p>
            <div className={`grid gap-x-2 gap-y-4 ${c.chairs.length === 1 ? "grid-cols-1 justify-items-start" : c.chairs.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
              {c.chairs.map((p, i) => <ChairCard key={i} p={p} brand={mun.brandColor} />)}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t pt-4 text-sm font-semibold" style={{ borderColor: "var(--mun-line-2)" }}>
          {c.studyGuide && <a href={c.studyGuide} target="_blank" rel="noopener noreferrer" className="mun-link inline-flex items-center gap-1.5"><I.FileDoc size={15} /> Study guide</a>}
          <Link href={`/assistant?q=${encodeURIComponent(q)}`} className="mun-link inline-flex items-center gap-1.5" style={{ color: "var(--mun-muted)" }}><I.Spark size={15} /> Разобрать повестку с Юни</Link>
        </div>
      </div>
    </article>
  );
}

export default async function MunPage({ params }: { params: Promise<{ id: string }> }) {
  const m = await findMun((await params).id);
  if (!m) notFound();
  const where = [m.city, m.venue].filter(Boolean).join(", ");
  const facts: [string, React.ReactNode][] = [
    ["Даты", munDates(m)],
    ["Место", where ? <span>{where}</span> : FORMAT_LABEL[m.format]],
    ...(where && m.format !== "offline" ? ([["Формат", FORMAT_LABEL[m.format]]] as [string, React.ReactNode][]) : []),
    ["Взнос", priceLabel(m)],
    ...(m.regDeadline ? ([["Регистрация до", <RegDeadline key="r" m={m} />]] as [string, React.ReactNode][]) : []),
    ...(m.language ? ([["Язык", <span key="l">{m.language}</span>]] as [string, React.ReactNode][]) : []),
    ...(m.level ? ([["Для кого", LEVEL_LABEL[m.level]]] as [string, React.ReactNode][]) : []),
    ...(m.organizer ? ([["Организатор", <span key="o" translate="no">{m.organizer}</span>]] as [string, React.ReactNode][]) : []),
  ];
  const docs = (m.docs ?? []).filter((d) => d.url || d.file);
  const sections = [docs.length ? ["docs", "Документы"] : null, m.committees.length ? ["committees", "Комитеты"] : null, m.team.length ? ["team", "Секретариат"] : null, m.schedule.length ? ["schedule", "Программа"] : null].filter(Boolean) as [string, string][];
  return (
    <div className="pb-24 lg:pb-0">
      <section
        className="border-b"
        style={{
          borderColor: "var(--mun-line)",
          // Лёгкий оттенок цвета логотипа: у каждого MUN своя шапка, но в токенах модуля.
          ...(m.brandColor ? { background: `linear-gradient(180deg, color-mix(in srgb, ${m.brandColor} 16%, var(--mun-bg)), var(--mun-bg) 92%)`, borderTop: `4px solid ${m.brandColor}` } : {}),
        }}
      >
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-5">
          <Link href="/muns" className="mun-link inline-flex min-h-9 items-center gap-1 text-sm font-semibold" style={{ color: "var(--mun-muted)" }}><I.ChevronLeft size={16} /> Повестка</Link>
          <div className="mt-4 grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
            <div className="flex min-w-0 items-start gap-4 sm:gap-6">
              <span className="sm:hidden"><MunLogo m={m} size={76} eager /></span>
              <span className="hidden sm:block"><MunLogo m={m} size={132} eager /></span>
              <div className="min-w-0">
              <p className="mun-code" style={{ color: "var(--mun-faint)" }} translate="no">{docCode(m)}{m.edition ? ` · ${m.edition}` : ""}</p>
              <h1 className={`${serif} mt-2 text-[38px] font-semibold leading-[1.05] tracking-tight sm:text-6xl`} translate="no">{m.name}</h1>
              <p className="mt-3 text-lg" style={{ color: "var(--mun-muted)" }}>{munDates(m)}{m.city ? <> · <span>{m.city}</span></> : null}</p>
              <div className="mt-4"><RegStamp m={m} lang="ru" /></div>
              </div>
            </div>
            {m.cover && (
              <a href={m.cover} target="_blank" rel="noopener noreferrer" className="block md:w-96" aria-label="Открыть обложку крупно">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverSrc(m.cover, process.env.NEXT_PUBLIC_SUPABASE_URL, 1280) ?? m.cover} alt="" className="aspect-video w-full border object-cover" style={{ borderColor: "var(--mun-line)" }} />
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-12">
          <dl className="border-t" style={{ borderColor: "var(--mun-ink)" }}>
            {facts.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[120px_1fr] gap-4 border-b py-3 sm:grid-cols-[180px_1fr]" style={{ borderColor: "var(--mun-line-2)" }}>
                <dt className="mun-code pt-0.5" style={{ color: "var(--mun-faint)" }}>{label}</dt>
                <dd className="text-[15px] font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          {sections.length > 1 && (
            <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold" aria-label="Разделы">
              {sections.map(([id, l], i) => <a key={id} href={`#${id}`} className="mun-link"><span className="mun-code mr-1.5" style={{ color: "var(--mun-faint)" }}>§{i + 1}</span>{l}</a>)}
            </nav>
          )}

          <MunDescription m={m} />

          {docs.length > 0 && (
            <section id="docs" className="scroll-mt-28">
              <h2 className={`${serif} mb-5 text-3xl font-semibold`}>Документы</h2>
              <ul className="border-t" style={{ borderColor: "var(--mun-ink)" }}>
                {docs.map((d, i) => (
                  <li key={i} className="flex flex-col gap-3 border-b py-4 sm:flex-row sm:items-center sm:gap-5" style={{ borderColor: "var(--mun-line-2)" }}>
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="mt-0.5 shrink-0" style={{ color: "var(--mun-gold)" }}><I.FileDoc size={22} /></span>
                      <div className="min-w-0">
                        <p className={`${serif} text-xl font-semibold leading-tight`} translate="no">{d.title}</p>
                        {d.note && <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>{d.note}</p>}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 pl-9 sm:pl-0">
                      {d.url && <a href={d.url} target="_blank" rel="noopener noreferrer" className="mun-btn mun-btn-pri"><I.External size={16} /> Открыть</a>}
                      {d.file && <a href={d.file} download className="mun-btn mun-btn-sec">Скачать{/\.(pptx?|docx?|pdf)$/i.test(d.file) ? ` ${d.file.split(".").pop()!.toUpperCase()}` : ""}</a>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {m.committees.length > 0 && (
            <section id="committees" className="scroll-mt-28">
              <h2 className={`${serif} mb-5 text-3xl font-semibold sm:text-4xl`}>Комитеты <span className="mun-code align-middle" style={{ color: "var(--mun-faint)" }}>{m.committees.length}</span></h2>
              {m.chairsTba && (
                <p className="mb-5 flex items-center gap-3 border-l-[3px] px-4 py-3 text-[15px] font-semibold" style={{ borderColor: "var(--mun-gold)", background: "var(--mun-surface)", color: "var(--mun-ink)" }}>
                  <span className="mun-stamp shrink-0" style={{ color: "var(--mun-gold)" }}>TBA</span>
                  Информация о председателях уточняется
                </p>
              )}
              <div className="grid gap-5 md:grid-cols-2">{m.committees.map((c) => <Committee key={c.id} c={c} mun={m} />)}</div>
            </section>
          )}

          {m.team.length > 0 && (
            <section id="team" className="scroll-mt-28">
              <h2 className={`${serif} mb-5 text-3xl font-semibold`}>Секретариат</h2>
              <div className="grid grid-cols-3 gap-x-2 gap-y-6 sm:grid-cols-4 lg:grid-cols-5">{m.team.map((p, i) => <ChairCard key={i} p={p} brand={m.brandColor} />)}</div>
            </section>
          )}

          {m.schedule.length > 0 && (
            <section id="schedule" className="scroll-mt-28">
              <h2 className={`${serif} mb-5 text-3xl font-semibold`}>Программа</h2>
              <ol className="border-t" style={{ borderColor: "var(--mun-ink)" }}>
                {m.schedule.map((s, i) => (
                  <li key={i} className="grid grid-cols-[110px_1fr] gap-4 border-b py-3 text-[15px] sm:grid-cols-[180px_1fr]" style={{ borderColor: "var(--mun-line-2)" }}>
                    <span className="mun-code pt-0.5" style={{ color: "var(--mun-gold)" }} translate="no">{[s.date, s.time].filter(Boolean).join(" · ")}</span>
                    <span>{s.title}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {m.awards && (
            <section className="border-l-4 pl-4" style={{ borderColor: "var(--mun-gold)" }}>
              <h2 className="mun-code" style={{ color: "var(--mun-faint)" }}>Награды</h2>
              <p className={`${serif} mt-1 text-xl font-semibold`}>{m.awards}</p>
            </section>
          )}

          <p className="mun-code" style={{ color: "var(--mun-faint)" }}>Данные — от организатора. Перед оплатой сверьте детали у организатора. Нашли ошибку? <Link href="/muns/add" className="mun-link">Напишите нам</Link></p>
        </div>

        <aside className="order-first lg:order-none lg:sticky lg:top-28 lg:self-start">
          <MunActions m={m} hasCalendar={Boolean(m.startDate || m.regDeadline)} />
        </aside>
      </div>
      <MunMobileBar m={m} />
    </div>
  );
}
