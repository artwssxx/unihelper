"use client";

import { useMemo } from "react";
import CareerResultView from "@/components/career/CareerResultView";
import CareerTest from "@/components/career/CareerTest";
import NeedProfile from "@/components/NeedProfile";
import PageHeader from "@/components/ui/PageHeader";
import { track } from "@/lib/analytics";
import { careerResult, cleanAnswers, type CareerState } from "@/lib/career";
import { update } from "@/lib/clientStore";
import { useProfile } from "@/lib/useProfile";

const now = () => new Date().toISOString();

/**
 * Профориентация: тест интересов RIASEC (свои утверждения) + сильные стороны из оценок, олимпиад, активностей и моков.
 * Код считает порядок направлений с причинами и профессии; кнопки меняют направления профиля (а значит, и подбор).
 */
export default function CareerPage() {
  const { profile, store } = useProfile();
  const career: CareerState = store?.career ?? { answers: {}, updatedAt: "" };
  const answers = useMemo(() => cleanAnswers(career.answers), [career.answers]);
  const result = useMemo(
    () => (profile && career.finishedAt ? careerResult({ answers, profile, activities: store?.activities, mocks: store?.mocks, scores: store?.scores }) : null),
    [profile, career.finishedAt, answers, store?.activities, store?.mocks, store?.scores],
  );

  if (profile === undefined) return null;
  if (profile === null) return <NeedProfile text="Профориентация учитывает твои оценки и направления из анкеты — сначала заполни её." />;

  const answer = (id: string, v: number) =>
    update((s) => ({ career: { ...(s.career ?? { answers: {} }), answers: { ...(s.career?.answers ?? {}), [id]: v }, updatedAt: now() } }));
  const finish = () => {
    const r = careerResult({ answers, profile, activities: store?.activities, mocks: store?.mocks, scores: store?.scores });
    if (!r) return;
    update((s) => ({ career: { ...(s.career ?? { answers }), finishedAt: now(), code: r.code, explanation: null, updatedAt: now() } }));
    track("career_test", { kind: "done" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const restart = () => {
    if (!window.confirm("Начать тест заново? Прошлые ответы сотрутся, выбранные направления в профиле останутся.")) return;
    update((s) => ({ career: { answers: {}, updatedAt: now(), finishedAt: null, code: null, chosen: s.career?.chosen, hintOff: s.career?.hintOff } }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Профориентация"
        lead="Тест интересов на 5 минут плюс то, что уже знает UniHelper: оценки, олимпиады, активности и моки. Код покажет направления, где интерес и сильные стороны совпадают, и профессии в них. Это ориентир, а не вердикт."
      />
      {result ? (
        <CareerResultView result={result} career={career} profile={profile} onRestart={restart} />
      ) : (
        <CareerTest answers={answers} onAnswer={answer} onFinish={finish} />
      )}
    </div>
  );
}
