import type { Metadata } from "next";
import { SiteFooter, SiteHeaderSimple } from "@/components/site/SiteChrome";

// Свой заголовок вкладки: иначе /quiz показывал общий заголовок сайта.
export const metadata: Metadata = { title: "Оценка профиля · UniHelper" };

export default function QuizLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <SiteHeaderSimple />
      <main className="mx-auto max-w-[720px] px-4 pb-6">{children}</main>
      <SiteFooter short />
    </div>
  );
}
