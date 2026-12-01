import Link from "next/link";
import * as I from "@/components/icons";
import LangSwitch from "@/components/LangSwitch";
import Wordmark from "@/components/brand/Wordmark";

export default function QuizLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="mx-auto flex max-w-[720px] items-center justify-between px-4 py-5">
        <Link href="/" className="flex items-center gap-2.5">
          <I.Logo />
          <Wordmark className="text-lg" />
        </Link>
        <LangSwitch />
      </header>
      <main className="mx-auto max-w-[720px] px-4 pb-16">{children}</main>
    </div>
  );
}
