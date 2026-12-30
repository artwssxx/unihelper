import type { Metadata } from "next";
import StudyStats from "@/components/timer/StudyStats";
import TimerCard from "@/components/timer/TimerCard";
import PageHeader from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Таймер учёбы · UniHelper" };

// Таймер учёбы: секундомер и помидоро, предмет занятия, статистика по дням (lib/studyTimer.ts).
export default function TimerPage() {
  return (
    <div className="mx-auto max-w-[1100px] space-y-6">
      <PageHeader title="Таймер учёбы" lead="Засекай, сколько занимаешься: секундомер или помидоро — 25 минут фокуса и 5 минут отдыха. Видно, сколько учишься каждый день и по каким предметам." />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <TimerCard />
        <StudyStats />
      </div>
    </div>
  );
}
