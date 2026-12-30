import Link from "next/link";
import * as I from "@/components/icons";

/** Вход в поддержку из профиля: ошибка, идея, вопрос или оплата — страница /support. */
export default function SupportLink() {
  return (
    <Link href="/support" className="card flex items-center gap-3.5 hover:border-primary">
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary"><I.Help size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-extrabold">Сообщить о проблеме</span>
        <span className="block text-sm text-body">Ошибка, идея, вопрос или оплата — ответим здесь и в Telegram-боте.</span>
      </span>
      <I.ChevronRight size={20} className="flex-none text-muted" />
    </Link>
  );
}
