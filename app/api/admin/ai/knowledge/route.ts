import { NextResponse } from "next/server";
import verifyJson from "@/data/knowledge/verify-report.json";
import { isAdmin } from "@/lib/server/adminAuth";
import { allKnowledge } from "@/lib/knowledgeAll";
import { freshnessReport, type VerifyReport } from "@/lib/knowledgeFreshness";

// Админка: свежесть базы знаний Юни — устаревшие факты (прошлый цикл, прошедшие сроки), давно не сверенные,
// не найденные при сверке цитаты (отчёт scripts/knowledge/verify.mjs → data/knowledge/verify-report.json).
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(freshnessReport(allKnowledge(), verifyJson as unknown as VerifyReport, new Date()));
}
