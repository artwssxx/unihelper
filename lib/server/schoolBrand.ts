import "server-only";
import { SCHOOL_SLUG_RE, toSchoolBrand, type SchoolBrand } from "@/lib/schoolBrand";

// Адрес my.school, откуда берём оформление школ. Доверяем только ему.
export const MYSCHOOL_URL = (process.env.MYSCHOOL_URL || "https://my-school-uz.vercel.app").replace(/\/$/, "");

/** Бренд школы из my.school (кеш Next на 10 минут); null — школы нет или данные негодные. */
export async function fetchSchoolBrand(slug: string): Promise<SchoolBrand | null> {
  if (!SCHOOL_SLUG_RE.test(slug)) return null;
  try {
    const res = await fetch(`${MYSCHOOL_URL}/api/schools/${slug}/brand`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    return toSchoolBrand(await res.json(), MYSCHOOL_URL);
  } catch (e) {
    console.error("[school-brand]", slug, e instanceof Error ? e.message : e);
    return null;
  }
}
