"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";

// Строка «Аккаунт UniHelper»: зачем подключать — заявки из анкеты, напоминания, участие в портфолио.
export default function MunAccount() {
  const { user } = useAuth();
  return (
    <div className="flex flex-col gap-3 border-l-4 py-1 pl-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: "var(--mun-gold)" }}>
      <p className="text-[15px]" style={{ color: "var(--mun-muted)" }}>
        <b style={{ color: "var(--mun-ink)" }}>С аккаунтом UniHelper</b> заявки на MUNы на UniHelper заполняются из анкеты, напоминания о дедлайнах приходят в Telegram, а подтверждённое участие попадает в портфолио.
      </p>
      {user ? (
        <span className="mun-code shrink-0" style={{ color: "var(--mun-green)" }}>Аккаунт подключён</span>
      ) : (
        <Link href="/login?next=/muns" className="mun-btn mun-btn-sec shrink-0">Войти</Link>
      )}
    </div>
  );
}
