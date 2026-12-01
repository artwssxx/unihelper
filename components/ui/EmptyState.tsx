import type { ReactNode } from "react";

/** Пустое состояние: иконка, одна фраза, пояснение и одно главное действие — одинаково на всех страницах. */
export default function EmptyState({ icon, title, text, action, className = "" }: { icon?: ReactNode; title: ReactNode; text?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line p-5 sm:flex-row sm:items-center ${className}`}>
      {icon && <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary">{icon}</span>}
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">{title}</p>
        {text && <p className="mt-0.5 text-sm text-body">{text}</p>}
      </div>
      {action && <div className="flex-none">{action}</div>}
    </div>
  );
}
