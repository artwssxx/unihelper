"use client";

import { track } from "@/lib/analytics";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startDemo } from "@/lib/demo";

/** Запуск живого демо. light — белая кнопка на синем фоне; compact — обычного размера (плашка для учеников на /demo). */
export default function StartDemoButton({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  return (
    <div>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(false);
          try {
            await startDemo();
            track("demo_start");
            router.push("/dashboard");
          } catch {
            setErr(true);
            setBusy(false);
          }
        }}
        className={
          compact
            ? "btn-primary"
            : `rounded-[14px] px-6 py-4 text-base font-extrabold disabled:opacity-60 ${light ? "bg-white text-pri-deep" : "bg-primary text-white hover:bg-primary-ink"}`
        }
      >
        {busy ? "Готовим демо…" : compact ? "Запустить демо" : "Запустить живое демо"}
      </button>
      {err && (compact
        ? <p className="mt-2 text-sm font-semibold text-red">Не удалось загрузить демо. Попробуй ещё раз.</p>
        : <p className="mt-2 text-sm text-peach">Не удалось загрузить демо. Попробуйте ещё раз.</p>)}
    </div>
  );
}
