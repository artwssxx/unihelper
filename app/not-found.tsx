import Link from "next/link";
import type { Metadata } from "next";
import FoxMascot from "@/components/brand/FoxMascot";

export const metadata: Metadata = { title: "Страница не найдена · UniHelper" };

// 404: Юни «ищет» страницу (смотрит вверх, над головой точки).
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-[560px] flex-col items-center justify-center gap-3 px-4 py-10 text-center">
      <FoxMascot variant="solo" mood="thinking" className="mb-2 h-auto w-[190px]" label="Юни ищет страницу" />
      <div className="eyebrow">Ошибка 404</div>
      <h1 className="text-[30px] font-extrabold leading-tight sm:text-[38px]">Такой страницы нет</h1>
      <p className="max-w-[420px] text-body">Юни поискал, но не нашёл. Возможно, ссылка устарела или в адресе опечатка.</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2.5">
        <Link href="/" className="btn-primary">На главную</Link>
        <Link href="/dashboard" className="btn-secondary">В кабинет</Link>
      </div>
    </main>
  );
}
