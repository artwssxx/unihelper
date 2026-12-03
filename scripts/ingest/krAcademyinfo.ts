// Корея — 대학알리미 и статистика образования на data.go.kr (Минобразования Республики Корея, KOGL Type 1 / «без ограничений»).
//   npm run ingest -- kr_academyinfo --file=<папка> [--limit=N] [--dry-run]
// В папке — файлы ниже; каких нет, скачиваются (data.go.kr: проверка лимита, при капче — остановка; KESS: последний год):
//   kess_school.xlsx      — KESS «고등 학교별 학과수 입학정원 지원 입학 학생 외국학생 졸업 교직원» (상반기, 1 апреля), data.go.kr 15139277
//   kess_employment.xlsx  — KESS «학교별 고등교육기관 졸업자 취업통계», data.go.kr 15139279
//   enrolled.csv          — 교육부_대학알리미_재적 학생 현황_대학_학과별 (2023–2026, код вуза 대학알리미), data.go.kr 15164558
//   tuition.csv           — 한국장학재단_대학별 평균등록금 (CP949), data.go.kr 3071171
//   scholarship.csv       — 한국장학재단_대학별 장학금 수혜 현황 (CP949), data.go.kr 15038576
//   dorm.csv              — 한국사학진흥재단_대학재정알리미 기숙사 수용현황, data.go.kr 15136867
// Набор из аудита (15118998, «대학주요정보_20221031») отдаёт только ссылку на www.academyinfo.go.kr — сайт из этой сети
// не отвечает (сброс соединения); те же показатели берём из наборов выше (свежее: 2024–2026).
// Факты (catalog_facts, entity institution): students_total, students_undergrad, students_intl, intl_share, staff_academic,
// institution_type, employment_rate, tuition_avg (KRW), scholarship_per_student (KRW, расчёт), dorm_share.
// Сопоставление: код 대학알리미 / KEDI → сайт → корейское название (синонимы ROR). Новые вузы — только университеты
// (대학교, 교육대학, 산업대학), не закрытые; корейские названия добавляются синонимами (lang ko).

import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { factProblems, factRow } from "@/lib/ingest/factDraft";
import {
  KR_SOURCE_ID, KR_URLS, academyUnits, attachAcademyinfo, attachDorm, attachEmployment, attachScholarship, attachTuition, branchBases, decodeKr,
  addFormerNames, kessSchools, koIndex, koKey, krFacts, matchKr, namesByCode, schoolIndex, tableFrom, type KrSchool,
} from "@/lib/ingest/krAcademyinfo";
import { buildIndex } from "@/lib/ingest/match";
import { csvRecords } from "@/lib/ingest/stream";
import { readXlsx } from "@/lib/ingest/xlsxSheet";
import {
  addAliases, addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsOf, recordRelease, startRun,
  updateReleaseCount, upsertFacts,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const SOURCE = {
  id: KR_SOURCE_ID,
  name: "Higher Education in Korea key university information (data.go.kr)",
  publisher: "Ministry of Education, Republic of Korea",
  url: "https://www.data.go.kr/data/15118998/fileData.do",
  geography: "KR",
  license: "KOGL Type 1 (public work, attribution) shown on the dataset page; free",
  attribution: "Name the Ministry of Education (KOGL Type 1)",
  status: "candidate",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** fetch с повторами: data.go.kr иногда сбрасывает соединение. */
async function get(url: string, init: RequestInit = {}, tries = 5): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": UA, ...(init.headers ?? {}) } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return r;
    } catch (e) {
      last = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

const form = (o: Record<string, string>) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8" },
  body: new URLSearchParams(o).toString(),
});

/** Файл набора data.go.kr («공공데이터포털에서 다운로드»): как кнопка на странице, с проверкой лимита; капчу не обходим. */
async function dataGoKr(pk: string): Promise<{ buf: Buffer; name: string }> {
  const page = await (await get(`https://www.data.go.kr/data/${pk}/fileData.do`)).text();
  const detail = new RegExp(`fn_fileDataDown\\('${pk}',\\s*'(uddi:[^']+)'`).exec(page)?.[1];
  if (!detail) throw new Error(`data.go.kr ${pk}: на странице нет кнопки скачивания файла`);
  const info = (await (await get("https://www.data.go.kr/tcs/dss/selectFileDataDownload.do", form({
    publicDataDetailPk: detail, publicDataPk: pk, atchFileId: "", fileDetailSn: "1", publicDataTyCode: "PR0051",
  }))).json()) as { status?: boolean; atchFileId?: string; fileDetailSn?: string; dataSetFileDetailInfo?: { dataNm?: string } };
  if (!info.status || !info.atchFileId) throw new Error(`data.go.kr ${pk}: файл не выдан`);
  const sn = String(info.fileDetailSn ?? "1");
  const limit = (await (await get("https://www.data.go.kr/cmm/cmm/check-limit.json", form({ atchFileId: info.atchFileId, fileDetailSn: sn }))).json()) as { needCaptcha?: boolean };
  if (limit.needCaptcha) throw new Error(`data.go.kr ${pk}: портал просит капчу — скачайте файл вручную в папку --file`);
  const name = info.dataSetFileDetailInfo?.dataNm ?? pk;
  const q = new URLSearchParams({ atchFileId: info.atchFileId, fileDetailSn: sn, dataNm: name });
  return { buf: Buffer.from(await (await get(`https://www.data.go.kr/cmm/cmm/fileDownload.do?${q}`)).arrayBuffer()), name };
}

/** Последний по году файл KESS «학교/학과별 데이터셋», имя которого подходит под шаблон («(\d{4})년 …»). */
async function kess(pattern: RegExp): Promise<{ buf: Buffer; name: string }> {
  const page = await (await get("https://kess.kedi.re.kr/contents/dataset?itemCode=04&menuId=m_02_04_03_02&tabId=m2")).text();
  const items = [...page.matchAll(/downLoad\('(\d+)','([^']+)','([^']+)','0\d'\)/g)].map((m) => ({ path: m[2], name: m[3], year: Number(pattern.exec(m[3])?.[1] ?? 0) }));
  const best = items.filter((x) => x.year).sort((a, b) => b.year - a.year)[0];
  if (!best) throw new Error(`KESS: нет файла ${pattern}`);
  const q = new URLSearchParams({ fileNm: best.path, userfileNm: best.name });
  return { buf: Buffer.from(await (await get(`https://kess.kedi.re.kr/contents/dataSet/downLoad.do?${q}`)).arrayBuffer()), name: best.name };
}

const FILES: Record<string, () => Promise<{ buf: Buffer; name: string }>> = {
  "kess_school.xlsx": () => kess(/^(\d{4})년 고등 학교별 학과수 입학정원/),
  "kess_employment.xlsx": () => kess(/^(\d{4})년 학교별 고등교육기관 졸업자 취업통계/),
  "enrolled.csv": () => dataGoKr("15164558"),
  "tuition.csv": () => dataGoKr("3071171"),
  "scholarship.csv": () => dataGoKr("15038576"),
  "dorm.csv": () => dataGoKr("15136867"),
};

/** Файлы из папки; недостающие скачиваются. Исходные имена наборов (с датой) — в meta.json рядом. */
async function load(ctx: Ctx, dir: string): Promise<{ files: Record<string, Buffer>; names: Record<string, string> }> {
  mkdirSync(dir, { recursive: true });
  const metaPath = join(dir, "meta.json");
  const names: Record<string, string> = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, "utf8")) : {};
  const files: Record<string, Buffer> = {};
  for (const [file, fetcher] of Object.entries(FILES)) {
    const p = join(dir, file);
    if (!existsSync(p)) {
      ctx.log(`скачиваю ${file}…`);
      const got = await fetcher();
      writeFileSync(p, got.buf);
      names[file] = got.name;
      writeFileSync(metaPath, JSON.stringify(names, null, 2));
    }
    files[file] = readFileSync(p);
  }
  return { files, names };
}

async function csv(buf: Buffer): Promise<Record<string, string>[]> {
  const rows: Record<string, string>[] = [];
  for await (const r of csvRecords([decodeKr(buf)])) rows.push(r);
  return rows;
}

const KR_METRO = new Set(["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종"]);
/** Город по 시군구 KESS: «서울 성북구» → «서울», «경북 경산시» → «경산시». */
const cityOf = (s: KrSchool) => {
  const [region, place] = (s.district ?? "").split(/\s+/);
  if (region && KR_METRO.has(region)) return region;
  return place || s.region;
};

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  if (!ctx.file) throw new Error("--file=<папка для файлов kr_academyinfo> (недостающие файлы скачаются туда)");
  const { files: f, names } = await load(ctx, ctx.file);
  const sha = createHash("sha256");
  for (const name of Object.keys(FILES)) sha.update(f[name]);

  // Разбор.
  const kessRows = tableFrom(readXlsx(f["kess_school.xlsx"]), ["학교코드", "학교명", "본분교", "재학생_전체_계", "전임교원_계"]);
  const empRows = tableFrom(readXlsx(f["kess_employment.xlsx"]), ["KEDI학교코드", "학교명", "학위구분", "취업률_계"]);
  const enrolled = await csv(f["enrolled.csv"]);
  const tuition = await csv(f["tuition.csv"]);
  const scholarship = await csv(f["scholarship.csv"]);
  const dorm = await csv(f["dorm.csv"]);

  const { schools, graduateRows, orphanGraduate } = kessSchools(kessRows);
  const year = schools[0]?.year ?? "";
  const { byKey, ambiguous } = schoolIndex(schools);
  const years = [...new Set(enrolled.map((r) => r["공시연도"]))].sort();
  const lastYear = years.at(-1) ?? year;
  const prevYear = years.at(-2) ?? lastYear;
  const units = academyUnits(enrolled, lastYear);
  const ai = attachAcademyinfo(byKey, units);
  const byCode = namesByCode(enrolled);
  let former = 0;
  for (const s of byKey.values()) former += addFormerNames(s, byCode).length;
  const withBranch = branchBases(schools);
  // KOSAF: «매년 4월 대학정보공시 기준» — год из даты набора («…_20260519»), без неё — последний год 대학알리미.
  const tuitionYear = /_(\d{4})\d{4}$/.exec(names["tuition.csv"] ?? "")?.[1] ?? lastYear;
  // Стипендии — за финансовый год «기준연도»; студенты — 대학알리미 того же года.
  const schYear = scholarship.find((r) => r["기준연도"])?.["기준연도"] ?? prevYear;
  const c: Record<string, number> = {
    kess_rows: kessRows.length, kess_graduate_rows: graduateRows, kess_orphan_graduate: orphanGraduate, schools: schools.length,
    schools_closed: schools.filter((s) => s.closed).length, ambiguous_keys: ambiguous.size,
    academyinfo_units: units.length, academyinfo_attached: ai.attached, academyinfo_missing: ai.missing.length, former_names: former,
    tuition: attachTuition(byKey, tuition.filter((r) => r["대학명"]), tuitionYear, withBranch),
    ...Object.fromEntries(Object.entries(attachScholarship(byKey, scholarship, academyUnits(enrolled, schYear), withBranch)).map(([k, v]) => [`scholarship_${k}`, v])),
    dorm: attachDorm(byKey, dorm).attached,
    employment: attachEmployment(schools, empRows),
    matched: 0, by_id: 0, by_host: 0, by_domain: 0, by_name: 0, by_ko_name: 0, created: 0, unmatched: 0, duplicates: 0, facts: 0, invalid: 0, aliases: 0, ids: 0,
  };
  if (ai.missing.length) ctx.log("нет в KESS (대학알리미):", ai.missing.slice(0, 15).map((u) => `${u.code} ${u.name} ${u.campus} ${u.status}`).join("; "));

  // Кого берём: открытые вузы с числом студентов; --limit — первые N по числу студентов.
  let todo = [...byKey.values()].filter((s) => (s.students ?? 0) > 0 && s.level !== "excluded").sort((a, b) => (b.students ?? 0) - (a.students ?? 0));
  if (ctx.limit) todo = todo.slice(0, ctx.limit);
  c.selected = todo.length;

  // Сопоставление с каталогом (чтение базы допустимо и в dry-run).
  const insts = await institutionsOf("KR");
  const instAliases = await aliasesOf(insts.map((i) => i.id));
  const idx = buildIndex(insts, instAliases);
  const ko = koIndex([...insts.map((i) => ({ id: i.id, name: i.name })), ...instAliases.map((a) => ({ id: a.institution_id, name: a.alias }))]);
  const byAcademy = await idsOf("kr_academyinfo");
  const byKedi = await idsOf("kr_kedi");
  const matchedTo = new Map<KrSchool, string>();
  for (const s of todo) {
    const known = s.academyCodes.map((x) => byAcademy.get(x)).find(Boolean) ?? (!s.branch ? byKedi.get(s.kediCode) : undefined);
    if (known) { matchedTo.set(s, known); c.by_id++; continue; }
    const m = matchKr(idx, ko, s);
    if (m) {
      matchedTo.set(s, m.id);
      c[`by_${m.by}`] = (c[`by_${m.by}`] ?? 0) + 1;
      // В dry-run показываем всё, кроме совпадений сайта, подтверждённых корейским названием каталога.
      const koSame = [...ko.entries()].some(([k, ids]) => ids.has(m.id) && [s.name, ...s.aliases].some((n) => koKey(n) === k));
      if (ctx.dryRun && !(m.by === "host" && koSame)) ctx.log(`по ${m.by}${koSame ? "" : " (корейское название каталога другое)"}:`, s.name, s.host ?? "", "→", idx.info.get(m.id)?.name, idx.info.get(m.id)?.website ?? "");
    }
  }
  // Один вуз каталога — одна школа (больше студентов); остальные считаем несопоставленными.
  const owner = new Map<string, KrSchool>();
  for (const [s, id] of matchedTo) {
    const prev = owner.get(id);
    if (!prev || (s.students ?? 0) > (prev.students ?? 0)) owner.set(id, s);
  }
  for (const [s, id] of [...matchedTo]) {
    if (owner.get(id) !== s) { matchedTo.delete(s); c.duplicates++; if (c.duplicates <= 10) ctx.log("дубль сопоставления:", s.name, "→", idx.info.get(id)?.name, "(оставлен", owner.get(id)?.name + ")"); }
  }
  c.matched = matchedTo.size;
  const unmatched = todo.filter((s) => !matchedTo.has(s));
  const toCreate = unmatched.filter((s) => s.level === "university" && !s.closed);
  c.unmatched = unmatched.length - toCreate.length;
  const universities = todo.filter((s) => s.level === "university").length;
  c.to_create = toCreate.length;
  ctx.log(`школ: ${schools.length} (закрытых ${c.schools_closed}), выбрано ${todo.length}, сопоставлено ${matchedTo.size}, создать ${toCreate.length} из ${universities} университетов`);
  ctx.log("не сопоставлены (не университеты — без создания):", unmatched.filter((s) => !toCreate.includes(s)).slice(0, 20).map((s) => `${s.name} [${s.kind}] ${s.host ?? ""}`).join("; "));
  ctx.log("будут созданы:", toCreate.slice(0, 40).map((s) => `${s.name} ${s.host ?? ""}`).join("; "));
  if (universities && toCreate.length / universities > 0.4) throw new Error(`создалось бы ${toCreate.length} из ${universities} университетов (> 40%) — остановлено, проверьте сопоставление`);

  const facts = (s: KrSchool, id: string) => krFacts(s).flatMap((fd) => {
    const p = factProblems(fd);
    if (p.length) { c.invalid++; if (c.invalid <= 5) ctx.log("факт отброшен:", s.name, fd.field, p.join("; ")); return []; }
    return [factRow("institution", id, KR_SOURCE_ID, fd)];
  });

  if (ctx.dryRun) {
    const sample = [...matchedTo].slice(0, 3);
    for (const [s, id] of sample) ctx.log("пример:", s.name, "→", idx.info.get(id)?.name, JSON.stringify(facts(s, id).map((r) => [r.field, r.value, r.unit, r.as_of])));
    c.facts = [...matchedTo].reduce((n, [s, id]) => n + facts(s, id).length, 0) + toCreate.reduce((n, s) => n + krFacts(s).length, 0);
    return c;
  }

  await ensureSource(SOURCE);
  const releaseId = await recordRelease(KR_SOURCE_ID, {
    version: `kess-${year}; academyinfo-${lastYear}; kosaf-tuition-${tuitionYear}; kosaf-scholarship-${schYear}; kasfo-dorm`,
    released_at: null, url: KR_URLS.kessSchool, checksum: sha.digest("hex"), records: todo.length,
  });
  const runId = await startRun(KR_SOURCE_ID, releaseId);
  try {
    const verifiedAt = new Date().toISOString();
    // Сайт филиала на домене головного вуза не записываем: иначе сопоставление по сайту станет неоднозначным.
    const mainHosts = new Set(schools.filter((x) => !x.branch && x.host).map((x) => x.host));
    for (const s of toCreate) {
      const host = s.host && !(s.branch && mainHosts.has(s.host)) ? s.host : null;
      try {
        const id = await insertInstitution({
          name: s.name, country_code: "KR", city: cityOf(s), website: host ? `https://${host}` : null, domains: host ? [host] : [],
          types: ["education"], source_id: KR_SOURCE_ID, verified_at: verifiedAt,
        });
        matchedTo.set(s, id);
        c.created++;
      } catch (e) {
        c.invalid++;
        ctx.log("вуз не создан:", s.name, String(e).slice(0, 160));
      }
    }
    const ids: { institution_id: string; namespace: string; value: string }[] = [];
    const aliases: { institution_id: string; alias: string; kind: "label" | "alias"; lang: string }[] = [];
    const rows: Record<string, unknown>[] = [];
    for (const [s, id] of matchedTo) {
      for (const code of s.academyCodes) if (!byAcademy.has(code)) ids.push({ institution_id: id, namespace: "kr_academyinfo", value: code });
      if (!s.branch && !byKedi.has(s.kediCode)) ids.push({ institution_id: id, namespace: "kr_kedi", value: s.kediCode });
      aliases.push({ institution_id: id, alias: s.name, kind: "label", lang: "ko" }, ...s.aliases.map((a) => ({ institution_id: id, alias: a, kind: "alias" as const, lang: "ko" })));
      rows.push(...facts(s, id));
    }
    await addInstitutionIds(ids);
    c.ids = ids.length;
    await addAliases(aliases);
    c.aliases = aliases.length;
    c.facts = await upsertFacts(rows);
    await updateReleaseCount(releaseId, matchedTo.size);
    await finishRun(runId, c.invalid ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
