import { redirect } from "next/navigation";
import AuthGate from "@/components/auth/AuthGate";
import MockRunner from "@/components/mock/MockRunner";
import { isPartial, parseScope, scopeQuery } from "@/lib/mocks/scope";
import type { Exam, Mode, Section } from "@/lib/mocks/types";

export const metadata = { title: "UniHelper — мок" };

export default async function RunPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const exam = sp.exam as Exam;
  const section = sp.section as Section;
  const ok = (exam === "sat" && (section === "math" || section === "rw")) || (exam === "ielts" && (section === "reading" || section === "writing" || section === "listening"));
  if (!ok) redirect("/mocks");
  const scope = parseScope(exam, section, { part: sp.part, topic: sp.topic, n: sp.n });
  // Часть мока — только лёгкий режим.
  const mode = (sp.mode === "hard" && !isPartial(scope) ? "hard" : "light") as Mode;
  // Секция полного мока (SAT или IELTS одной попыткой) — только полная секция.
  const full = !isPartial(scope) && /^[0-9a-f-]{36}$/.test(sp.full ?? "") ? sp.full : undefined;
  return (
    <AuthGate framed>
      <MockRunner key={`${exam}-${section}-${mode}${scopeQuery(scope)}${full ?? ""}`} exam={exam} section={section} mode={mode} scope={scope} full={full} />
    </AuthGate>
  );
}
