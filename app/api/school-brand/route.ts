import { NextResponse } from "next/server";
import { fetchSchoolBrand } from "@/lib/server/schoolBrand";

// Оформление школы для режима школы (components/school/SchoolBrand.tsx).
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  const brand = await fetchSchoolBrand(slug);
  if (!brand) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=60" } });
  return NextResponse.json(brand, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400" } });
}
