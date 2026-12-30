"use client";

import Link from "next/link";
import * as I from "@/components/icons";
import { careerHint, careerProgress, type CareerState } from "@/lib/career";
import { update } from "@/lib/clientStore";
import type { Profile } from "@/lib/types";

/** Подсказка на главной: тем, кто ещё не определился с направлением (3–4 направления или 8–9 класс), — пройти профориентацию. */
export default function CareerHint({ profile, career }: { profile: Profile; career: CareerState | undefined }) {
  const kind = careerHint(profile, career);
  if (!kind) return null;
  const { done, total } = careerProgress(career?.answers);
  const hide = () => update((s) => ({ career: { ...(s.career ?? { answers: {} }), hintOff: true, updatedAt: new Date().toISOString() } }));
  return (
    <section className="card mt-6 flex flex-wrap items-start gap-4 p-5">
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary-ink"><I.Compass size={22} /></span>
      <div className="min-w-0 flex-[1_1_240px]">
        <h2 className="m-0 text-lg font-extrabold">{kind === "continue" ? "Продолжи тест профориентации" : "Не уверен(а), какое направление выбрать?"}</h2>
        <p className="mt-1 text-sm text-body">
          {kind === "continue"
            ? `Отвечено ${done} из ${total}. Осталось пара минут — и увидишь направления и профессии под твои интересы и оценки.`
            : "Тест интересов на 5 минут и твои оценки подскажут направления и профессии — с причинами, без процентов."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/career" className="btn-primary py-2.5 text-sm">{kind === "continue" ? "Продолжить" : "Пройти тест"}</Link>
        <button className="btn-secondary py-2.5 text-sm" onClick={hide}>Скрыть</button>
      </div>
    </section>
  );
}
