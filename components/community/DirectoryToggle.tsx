"use client";

import { useEffect, useState } from "react";
import { api } from "@/components/community/ui";

// «Показывать меня в списке участников комьюнити» (профиль): по умолчанию включено; список — /community?tab=all.
export default function DirectoryToggle() {
  const [hidden, setHidden] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<{ hidden: boolean }>("/api/community/directory?me=1").then((r) => setHidden(r.ok ? r.data.hidden : null));
  }, []);
  if (hidden === null) return null;
  async function toggle() {
    setBusy(true);
    setErr(null);
    const r = await api<{ hidden: boolean }>("/api/community/directory", { method: "PUT", json: { hidden: !hidden } });
    setBusy(false);
    if (r.ok) setHidden(r.data.hidden);
    else setErr(r.data.message ?? "Не получилось сохранить.");
  }
  return (
    <div className="space-y-1.5">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--primary)]" checked={!hidden} disabled={busy} onChange={toggle} />
        <span>
          <span className="block font-bold">Показывать меня в списке участников</span>
          <span className="block text-sm text-muted">Другие ученики видят имя с первой буквой фамилии, класс, город, направление и аватар — и могут позвать тебя в друзья. Контакты не показываются.</span>
        </span>
      </label>
      {err && <p className="text-sm font-semibold text-red">{err}</p>}
    </div>
  );
}
