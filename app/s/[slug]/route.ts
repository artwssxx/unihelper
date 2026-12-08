import { NextResponse } from "next/server";
import { SCHOOL_SLUG_RE } from "@/lib/schoolBrand";

// Вход из my.school: /s/<школа> → кабинет в оформлении школы. Школу запоминает скрипт в <head>
// по параметру ?school=, оформление подтягивает SchoolBrand.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(req.url);
  if (!SCHOOL_SLUG_RE.test(slug)) return NextResponse.redirect(new URL("/", url));
  return NextResponse.redirect(new URL(`/dashboard?school=${slug}`, url));
}
