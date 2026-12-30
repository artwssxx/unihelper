"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Friends from "@/components/community/Friends";
import * as I from "@/components/icons";
import { SafetyNote } from "@/components/community/ui";
import PageHeader from "@/components/ui/PageHeader";
import { useAuth } from "@/lib/auth";
import { parseFriendCode } from "@/lib/friends";
import { useProfile } from "@/lib/useProfile";

// Друзья — отдельной страницей (меню, «Ещё» мини-приложения, уведомления, ссылка /f/<код> → ?add=<код>).
export default function FriendsPage() {
  return (
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  );
}

function Page() {
  const { ready, user } = useAuth();
  const { store } = useProfile();
  const params = useSearchParams();
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => setCode(parseFriendCode(params.get("add"))), [params]);
  if (!ready) return null;
  return (
    <div className="space-y-5">
      <PageHeader
        back={{ href: "/community", label: "Комьюнити" }}
        title="Друзья"
        lead="Добавляй одноклассников и тех, с кем готовишься: переписывайтесь внутри UniHelper и зовите друг друга на ивенты."
        actions={<Link href="/community/chats" className="btn-secondary"><I.Chat size={18} /> Чаты</Link>}
      />
      {store?.demo?.active || !user ? (
        <p className="rounded-2xl bg-orange-soft px-5 py-3 text-sm font-semibold text-orange-ink-2">Друзья доступны после входа в аккаунт. В демо их нет: участники — настоящие люди.</p>
      ) : (
        <>
          <Friends addCode={code} onAddDone={() => router.replace("/community/friends")} />
          <SafetyNote />
        </>
      )}
    </div>
  );
}
