"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Award } from "@/components/icons";
import { apiFetch } from "@/lib/auth";
import type { CertificateView } from "@/lib/certificates";
import { useStore } from "@/lib/clientStore";

/**
 * Сертификат курса: прогресс до него, а после всех уроков — выдача с именем и ссылкой на бланк с QR-кодом.
 * Показывается только у курсов с certificate: true.
 */
export default function CourseCertificate({ courseId, done, total }: { courseId: string; done: number; total: number }) {
  const store = useStore();
  const [cert, setCert] = useState<CertificateView | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const complete = total > 0 && done === total;

  useEffect(() => {
    if (!complete) return;
    apiFetch("/api/certificates").then((r) => r.json()).then((j) => setCert((j.certs ?? []).find((c: CertificateView) => c.courseId === courseId) ?? null)).catch(() => {});
  }, [complete, courseId]);
  useEffect(() => setName((n) => n || store?.contact?.fullName || ""), [store?.contact?.fullName]);

  async function issue() {
    setBusy(true);
    setError(null);
    const res = await apiFetch("/api/certificates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ courseId, name }) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (j?.cert) return setCert(j.cert);
    setError(j?.error === "bad_name" ? "Проверь имя: только буквы, пробел и дефис, от 2 символов." : j?.error === "not_complete" ? "Ещё не все уроки засчитаны — проверь прогресс и синхронизацию." : "Не получилось выдать сертификат. Попробуй позже.");
  }

  return (
    <div className="mt-4 rounded-2xl border border-dashed border-primary-mid bg-primary-soft px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Award size={22} className="flex-none text-primary" />
        <div className="min-w-0 flex-1">
          <b className="block">Сертификат курса</b>
          <span className="text-sm text-body">
            {cert ? `Выдан: код ${cert.code}` : complete ? "Курс пройден — укажи имя для сертификата." : `После всех уроков курса: пройдено ${done} из ${total}.`}
          </span>
        </div>
        {cert && <Link href={`/cert/${cert.code}`} className="btn-primary py-2.5 text-sm">Открыть сертификат</Link>}
      </div>
      {complete && !cert && (
        <div className="mt-3 flex flex-wrap gap-2">
          <input className="input max-w-xs py-2.5" aria-label="Имя и фамилия для сертификата" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя и фамилия" />
          <button type="button" className="btn-primary py-2.5 text-sm" disabled={busy || name.trim().length < 2} onClick={issue}>{busy ? "Выдаём…" : "Получить сертификат"}</button>
          {error && <p className="w-full text-sm font-semibold text-red" role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}
