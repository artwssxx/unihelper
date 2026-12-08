"use client";

import Link from "next/link";
import * as I from "@/components/icons";
import Wordmark from "@/components/brand/Wordmark";
import { useSchoolBrand } from "./SchoolBrand";

// Как UniHelper подписывает себя в режиме школы: логотип и название школы, мелко — «на платформе UniHelper».

/** Логотип школы (картинка с my.school). */
export function SchoolLogo({ src, size = 36 }: { src: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} className="flex-none" style={{ width: size, height: size }} />;
}

/** Блок бренда в боковом меню кабинета. Без режима школы — обычный UniHelper. */
export function ShellBrand() {
  const school = useSchoolBrand();
  if (!school) {
    return (
      <Link href="/" className="flex items-center gap-2.5 px-2 pb-4">
        <I.Logo />
        <div>
          <div className="text-[17px]"><Wordmark /></div>
          <div className="text-xs text-muted">Кабинет поступающего</div>
        </div>
      </Link>
    );
  }
  return (
    <div className="px-2 pb-4">
      <Link href="/dashboard" className="flex items-center gap-2.5">
        <SchoolLogo src={school.logoUrl} />
        <div className="min-w-0">
          <div className="truncate text-[16px] font-extrabold leading-tight" translate="no">{school.shortName}</div>
          <div className="text-xs text-muted">Поступление в вузы</div>
        </div>
      </Link>
      <a href={school.portalUrl} className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink">
        <I.ArrowLeft size={15} />
        <span>Назад в кабинет школы</span>
      </a>
    </div>
  );
}

/** Логотип в шапке для гостя (без меню). */
export function HeaderBrand() {
  const school = useSchoolBrand();
  if (!school) {
    return (
      <Link href="/" className="guest-only flex items-center gap-2"><I.Logo size={28} /><Wordmark className="text-lg max-[420px]:hidden" /></Link>
    );
  }
  return (
    <Link href="/dashboard" className="guest-only flex items-center gap-2">
      <SchoolLogo src={school.logoUrl} size={30} />
      <span className="text-lg font-extrabold max-[420px]:hidden" translate="no">{school.shortName}</span>
    </Link>
  );
}

/** Подпись внизу меню: «UniHelper — платформа поступления». */
export function PoweredBy() {
  const school = useSchoolBrand();
  if (!school) return null;
  return (
    <div className="mt-4 flex items-center gap-2 px-2 text-xs text-muted">
      <I.Logo size={18} />
      <Wordmark className="text-xs" />
      <span>платформа поступления</span>
    </div>
  );
}

/** Значок для экрана входа: логотип школы вместо лиса. */
export function LoginMark() {
  const school = useSchoolBrand();
  return school ? <SchoolLogo src={school.logoUrl} size={34} /> : <I.Logo />;
}

/** Строка под заголовком входа в режиме школы. */
export function LoginSchoolNote() {
  const school = useSchoolBrand();
  if (!school) return null;
  return (
    <p className="text-sm text-muted">Аккаунт UniHelper отдельный от школьного: школа не видит ваши эссе и заявки.</p>
  );
}
