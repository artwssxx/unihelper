import "server-only";
import { randomInt } from "node:crypto";
import { certificateEnabled, certName, CODE_RE, courseProgress, makeCode, type CertificateView } from "@/lib/certificates";
import { COURSES, type Lesson } from "@/lib/content/lessons";
import { getContent } from "./contentStore";
import { supabaseAdmin } from "./supabase";

// Выдача и проверка сертификатов курсов. Прогресс берём из данных ученика на сервере, а не со слов клиента.

type Row = { code: string; name: string; course_id: string; course_title: string; lessons: number; issued_at: string; revoked: boolean };
const view = (r: Row): CertificateView => ({ code: r.code, name: r.name, courseId: r.course_id, courseTitle: r.course_title, lessons: r.lessons, issuedAt: r.issued_at });

export type IssueResult = { ok: true; cert: CertificateView } | { ok: false; error: "no_db" | "not_enabled" | "not_complete" | "bad_name" | "db" };

export async function issueCertificate(userId: string, courseId: string, rawName: string): Promise<IssueResult> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "no_db" };
  const course = COURSES.find((c) => c.id === courseId);
  if (!course || !certificateEnabled(course)) return { ok: false, error: "not_enabled" };
  const { data: existing } = await db.from("course_certificates").select("*").eq("user_id", userId).eq("course_id", courseId).maybeSingle();
  if (existing && !existing.revoked) return { ok: true, cert: view(existing as Row) };
  const name = certName(rawName);
  if (!name) return { ok: false, error: "bad_name" };
  const [{ data: st }, lessons] = await Promise.all([db.from("user_state").select("data").eq("user_id", userId).maybeSingle(), getContent("lessons") as Promise<Lesson[]>]);
  const progress = courseProgress(courseId, lessons, (st?.data as { lessons?: Record<string, { watched: boolean; quizScore?: number }> } | null)?.lessons);
  if (!progress.complete) return { ok: false, error: "not_complete" };
  for (let i = 0; i < 3; i++) {
    const row = { code: makeCode(() => randomInt(0, 1_000_000) / 1_000_000), user_id: userId, course_id: courseId, course_title: course.title, name, lessons: progress.total };
    const { data, error } = await db.from("course_certificates").insert(row).select("*").single();
    if (!error && data) return { ok: true, cert: view(data as Row) };
    if (error && !/duplicate|unique/i.test(error.message)) {
      console.error("[cert]", error.message);
      return { ok: false, error: "db" };
    }
  }
  return { ok: false, error: "db" };
}

export async function myCertificates(userId: string): Promise<CertificateView[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  const { data } = await db.from("course_certificates").select("*").eq("user_id", userId).eq("revoked", false);
  return ((data ?? []) as Row[]).map(view);
}

/** Публичная проверка по коду: только имя, курс и дата. */
export async function findCertificate(code: string): Promise<CertificateView | null> {
  const db = supabaseAdmin();
  if (!db || !CODE_RE.test(code)) return null;
  const { data } = await db.from("course_certificates").select("*").eq("code", code).maybeSingle();
  return data && !(data as Row).revoked ? view(data as Row) : null;
}
