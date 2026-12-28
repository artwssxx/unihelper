"use client";

import * as I from "@/components/icons";
import LogoMark from "@/components/brand/LogoMark";
import type { TeamMember } from "@/lib/content/team";
import { useLang } from "@/lib/i18n/lang";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const tgUrl = (h: string) => (h.startsWith("http") ? h : `https://t.me/${h.replace(/^@/, "")}`);
const igUrl = (h: string) => (h.startsWith("http") ? h : `https://instagram.com/${h.replace(/^@/, "")}`);

/** Карточки команды: портрет 4:5 (или знак-лис с инициалами), роль, имя, о человеке, достижения, ссылки. Тексты — на языке сайта. */
export default function TeamGrid({ members }: { members: TeamMember[] }) {
  const lang = useLang();
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {members.map((m) => {
        const tr = lang === "uz" || lang === "en" ? m[lang] : null;
        const role = tr?.role?.trim() || m.role;
        const bio = tr?.bio?.trim() || m.bio;
        const links = [
          m.links.telegram && { href: tgUrl(m.links.telegram), label: "Telegram", icon: <I.Send size={18} /> },
          m.links.linkedin && { href: m.links.linkedin, label: "LinkedIn", icon: <I.External size={18} /> },
          m.links.instagram && { href: igUrl(m.links.instagram), label: "Instagram", icon: <I.External size={18} /> },
          m.links.email && { href: `mailto:${m.links.email}`, label: m.links.email, icon: <I.Mail size={18} /> },
        ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode }[];
        return (
          <li key={m.id} className="card-flush flex flex-col overflow-hidden">
            <div className="relative aspect-[4/5] bg-line-3">
              {m.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- фото из хранилища или по ссылке из админки
                <img src={m.photo} alt={m.name} loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-primary-soft">
                  <LogoMark size={104} />
                  <span className="text-3xl font-extrabold text-primary-ink" translate="no">{initials(m.name)}</span>
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
              <div className="text-xs font-extrabold uppercase tracking-[0.12em] text-orange-ink" translate="no">{role}</div>
              <h3 className="-mt-1 text-xl font-extrabold" translate="no">{m.name}</h3>
              <p className="text-[15px] leading-relaxed text-body" translate="no">{bio}</p>
              {m.highlights.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" translate="no">
                  {m.highlights.map((h) => <li key={h} className="pill bg-primary-soft text-primary-ink">{h}</li>)}
                </ul>
              )}
              {links.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  {links.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`${l.label}: ${m.name}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-bold text-ink-2 hover:border-primary-mid">
                      {l.icon}
                      <span translate="no">{l.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
