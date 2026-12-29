"use client";

import * as I from "@/components/icons";
import LogoMark from "@/components/brand/LogoMark";
import s from "@/components/site/sky.module.css";
import type { TeamMember } from "@/lib/content/team";
import { useLang } from "@/lib/i18n/lang";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const tgUrl = (h: string) => (h.startsWith("http") ? h : `https://t.me/${h.replace(/^@/, "")}`);
const igUrl = (h: string) => (h.startsWith("http") ? h : `https://instagram.com/${h.replace(/^@/, "")}`);
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
// Без фото — эмаль главной по очереди и знак-лис с инициалами.
const TONES = [s.tNavy, s.tBlue, s.tDusk, s.tNight];

/** Карточки команды в стиле главной: портрет 4:5 в рамке карточки, роль, имя, о человеке, достижения, ссылки. Тексты — на языке сайта. */
export default function TeamGrid({ members }: { members: TeamMember[] }) {
  const lang = useLang();
  return (
    <ul className={s.people}>
      {members.map((m, k) => {
        const tr = lang === "uz" || lang === "en" ? m[lang] : null;
        const role = tr?.role?.trim() || m.role;
        const bio = tr?.bio?.trim() || m.bio;
        const links = [
          m.links.telegram && { href: tgUrl(m.links.telegram), label: "Telegram", icon: <I.Send size={17} /> },
          m.links.linkedin && { href: m.links.linkedin, label: "LinkedIn", icon: <I.External size={17} /> },
          m.links.instagram && { href: igUrl(m.links.instagram), label: "Instagram", icon: <I.Instagram size={17} /> },
          m.links.email && { href: `mailto:${m.links.email}`, label: m.links.email, icon: <I.Mail size={17} /> },
        ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode }[];
        return (
          <li key={m.id} className={cx(s.panel, s.person)}>
            <div className={cx(s.portrait, !m.photo && s.enamel, !m.photo && s.dots, !m.photo && TONES[k % TONES.length])}>
              {m.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- фото из хранилища или по ссылке из админки
                <img src={m.photo} alt={m.name} loading="lazy" />
              ) : (
                <div className={s.portraitMark}>
                  <LogoMark size={96} />
                  <span className={s.initials} translate="no">{initials(m.name)}</span>
                </div>
              )}
            </div>
            <div className={s.personBody}>
              <div className={s.role} translate="no">{role}</div>
              <h3 className={s.name} translate="no">{m.name}</h3>
              <p className={s.bio} translate="no">{bio}</p>
              {m.highlights.length > 0 && (
                <ul className={s.hl} translate="no">
                  {m.highlights.map((h) => <li key={h}>{h}</li>)}
                </ul>
              )}
              {links.length > 0 && (
                <div className={s.links}>
                  {links.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`${l.label}: ${m.name}`}>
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
