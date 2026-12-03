"use client";

import Link from "next/link";
import { useEffect } from "react";
import * as I from "@/components/icons";
import { TZ } from "@/components/ui/DateBadge";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { markAllRead, useNotifications } from "@/lib/useNotifications";

// Уведомления аккаунта: ответы по заявкам на ивенты и другие события. Открыл страницу — всё прочитано.
export default function NotificationsPage() {
  const { items, unread, loaded } = useNotifications();
  useEffect(() => {
    if (unread) void markAllRead();
  }, [unread]);
  return (
    <div className="space-y-6">
      <PageHeader title="Уведомления" lead="Ответы организаторов по заявкам на ивенты и другие события аккаунта. Те же уведомления приходят в Telegram-бот, если он подключён в профиле." />
      {loaded && !items.length && (
        <EmptyState icon={<I.Bell size={20} />} title="Пока тихо" text="Когда организатор ответит на заявку или изменит её статус, уведомление появится здесь." />
      )}
      <ul className="space-y-3">
        {items.map((n) => {
          const body = (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <b className="leading-snug">{n.title}</b>
                {!n.read_at && <span className="pill bg-primary-soft text-primary-ink">новое</span>}
              </div>
              {n.body && <p className="mt-1 whitespace-pre-line text-sm text-body" translate="no">{n.body}</p>}
              <p className="mt-1 text-xs text-muted">{new Date(n.created_at).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: TZ })}</p>
            </>
          );
          return (
            <li key={n.id}>
              {n.link?.startsWith("/") ? (
                <Link href={n.link} className="card block p-4 transition-colors hover:border-primary">{body}</Link>
              ) : (
                <div className="card p-4">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
