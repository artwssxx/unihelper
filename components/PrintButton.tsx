"use client";

/** Кнопка «Сохранить в PDF / напечатать» (системный диалог печати). */
export default function PrintButton({ label = "Сохранить PDF или напечатать" }: { label?: string }) {
  return <button type="button" className="btn-secondary py-2.5 text-sm" onClick={() => window.print()}>{label}</button>;
}
