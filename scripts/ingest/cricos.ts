// CRICOS (Австралия): курсы для иностранных студентов — уровень, длительность, язык, стоимость обучения в AUD.
//   U=https://data.gov.au/data/dataset/e5ae7059-bfa8-4fa4-a5c0-c13cf3520193/resource
//   curl -o institutions.csv $U/7f6941f3-5327-4db7-b556-5f16d77f63c1/download/cricos-institutions.csv
//   curl -o courses.csv $U/48cacf69-2082-415e-9595-f17d0c3a4af0/download/cricos-courses.csv
//   curl -o course-locations.csv $U/4cd2de02-8ba3-4eb2-bac2-fe272cae3f5f/download/cricos-course-locations.csv
//   npm run ingest -- cricos --file=<папка с файлами> [--release=2026-12-01] [--dry-run]
// Лицензия — CC BY 2.5 AU (указывать источник: Australian Government Department of Education, CRICOS).

import { createReadStream } from "node:fs";
import { join } from "node:path";
import { cricosCourse, cricosProvider, type CricosProvider, type ProgramRec } from "@/lib/ingest/programs";
import { csvRecords } from "@/lib/ingest/stream";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const read = (file: string) => csvRecords(createReadStream(file, { encoding: "utf8", highWaterMark: 1 << 20 }));
const city = (s: string | undefined) => (s ? s.trim().toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (x) => x.toUpperCase()) : null);

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<папка с institutions.csv, courses.csv, course-locations.csv>");
  const release = process.argv.find((a) => a.startsWith("--release="))?.split("=")[1] ?? new Date().toISOString().slice(0, 10);
  const providers = new Map<string, CricosProvider>();
  for await (const r of read(join(ctx.file, "institutions.csv"))) {
    const p = cricosProvider(r);
    if (p) providers.set(p.code, p);
  }
  const courseCity = new Map<string, string>();
  for await (const r of read(join(ctx.file, "course-locations.csv"))) {
    const code = r["CRICOS Course Code"];
    if (code && !courseCity.has(code) && r["Location City"]) courseCity.set(code, city(r["Location City"])!);
  }
  const recs: ProgramRec[] = [];
  for await (const r of read(join(ctx.file, "courses.csv"))) {
    const rec = cricosCourse(r, providers.get(r["CRICOS Provider Code"]), courseCity.get(r["CRICOS Course Code"]) ?? null);
    if (rec) recs.push(rec);
    if (ctx.limit && recs.length >= ctx.limit) break;
  }
  ctx.log(`провайдеров: ${providers.size}, курсов уровня бакалавриата и выше / foundation: ${recs.length}`);
  return savePrograms(ctx, recs, {
    source: { id: "cricos", name: "CRICOS — Commonwealth Register of Institutions and Courses for Overseas Students", publisher: "Australian Government Department of Education", url: "https://data.gov.au/data/dataset/cricos", geography: "AU", license: "CC BY 2.5 AU", status: "active" },
    release: { version: release, released_at: release, url: "https://data.gov.au/data/dataset/e5ae7059-bfa8-4fa4-a5c0-c13cf3520193" },
    country: "AU",
    idNamespace: "cricos",
    createMissing: true,
  });
}

