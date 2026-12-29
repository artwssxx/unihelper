import { describe, expect, it } from "vitest";
import { PROGRAMS, getProgram } from "../data/programs";
import {
  LABEL_DEFAULT, NO_FILTERS, applyFilters, applyRemoveCustom, applySaveCustom, applyToggle, buildLists, byLabel, checkSaveCustom,
  checkToggle, customUnisOf, emptyCustom, finalizeCustom, findRow, labelCounts, moreFilters, planAddFromWorld, rowsOf, sortRows, tabCount,
} from "./uniList";
import { totalCost } from "./scoring/fit";
import type { Profile, Program } from "./types";

const profile = {
  grade: 11, city: "Ташкент", gpa: 4.6, gpaScale: 5, ielts: 6.5, sat: null, achievementsText: "", bestAchievementLevel: "city", activitiesCount: 2,
  ledSomething: false, targetCountries: ["KR", "DE"], major: "cs", majors: ["cs"], budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed",
} as Profile;

const base = getProgram("asu")!;
const draft = (over: Partial<Program>): Program => ({
  ...base, name: "Бакалавриат", city: "", isLocal: false, verifiedAt: null, url: null, qsRank: null, acceptanceRate: null, majors: ["cs"],
  typical: { gpa100: null, ielts: null, sat: null }, requirements: { minIelts: null, minGpa100: null, satRequired: false }, languages: null, ...over,
});

const own = draft({ id: "custom-universitat-wien-ab12", university: "Universität Wien", country: "AT", isCustom: true, aiDraft: true, tuitionUsd: 1600, livingUsd: 12000 });
const poolVienna = draft({ id: "pool-at-university-of-vienna", university: "University of Vienna", country: "AT", pooled: true, aiDraft: true });
const poolSeoul = draft({ id: "pool-kr-seoul-national-university", university: "Seoul National University", country: "KR", pooled: true, aiDraft: true, tuitionUsd: 5000, livingUsd: 9000 });

describe("подбор как на сайте", () => {
  const l = buildLists(profile, PROGRAMS, [own], [poolVienna, poolSeoul], [poolVienna.id, "kaist"]);

  it("свой вуз и дубль общей базы — одна карточка, «Мой список» видит её под своим id", () => {
    expect(l.custom.map((p) => p.id)).toEqual([own.id]);
    expect(l.pooled.map((p) => p.id)).toEqual([poolSeoul.id]);
    expect(l.mine.has(own.id)).toBe(true);
    expect(l.mine.has("kaist")).toBe(true);
  });

  it("подбор — по странам ученика (Австрия не в списке стран, но свой вуз проходит всегда)", () => {
    const ids = l.all.map((i) => i.program.id);
    expect(ids).toContain("kaist");
    expect(ids).toContain(poolSeoul.id);
    expect(ids).toContain(own.id); // свои вузы фильтр стран не отсекает
    expect(ids).not.toContain("harvard");
  });

  it("свой список показывает и то, что не проходит фильтр: программа вне стран — с пометкой outside", () => {
    const l2 = buildLists(profile, PROGRAMS, [], [], ["harvard"]);
    const mine = rowsOf(l2, "mine");
    expect(mine.map((r) => r.program.id)).toEqual(["harvard"]);
    expect(mine[0].outside).toBe(true);
    expect(rowsOf(l2, "match").some((r) => r.program.id === "harvard")).toBe(false);
    expect(tabCount(l2, "mine")).toBe(1);
  });

  it("вкладка «Свои вузы» — только свои; счётчик подбора — без «не соответствует»", () => {
    expect(rowsOf(l, "custom").map((r) => r.program.id)).toEqual([own.id]);
    expect(tabCount(l, "match")).toBe(l.all.filter((i) => i.fit.admission.label !== "not_eligible").length);
  });

  it("ссылка на скрытый дубль открывает карточку, которая его заменила; программа вне подбора оценивается на месте", () => {
    expect(findRow(l, PROGRAMS, poolVienna.id)?.program.id).toBe(own.id);
    const h = findRow(l, PROGRAMS, "harvard");
    expect(h?.program.id).toBe("harvard");
    expect(h?.outside).toBe(true);
    expect(findRow(l, PROGRAMS, "nope")).toBeNull();
  });

  it("фильтр направления сужает подбор до одного направления", () => {
    const biz = buildLists(profile, PROGRAMS, [], [], [], "medicine");
    expect(biz.profile.majors).toEqual(["medicine"]);
    expect(biz.all.every((i) => i.program.majors === "any" || i.program.majors.includes("medicine"))).toBe(true);
  });
});

describe("фильтры и порядок", () => {
  const l = buildLists({ ...profile, targetCountries: [] }, PROGRAMS, [], [], []);
  const rows = rowsOf(l, "match");

  it("поиск, страны, «где учиться», финансирование, стоимость", () => {
    expect(applyFilters(rows, { ...NO_FILTERS, q: "kaist" }).map((r) => r.program.id)).toEqual(["kaist"]);
    expect(applyFilters(rows, { ...NO_FILTERS, countries: ["US"] }).every((r) => r.program.country === "US")).toBe(true);
    expect(applyFilters(rows, { ...NO_FILTERS, where: "local" }).every((r) => r.program.isLocal)).toBe(true);
    expect(applyFilters(rows, { ...NO_FILTERS, funding: "full" }).every((r) => r.program.funding.type === "full")).toBe(true);
    const cheap = applyFilters(rows, { ...NO_FILTERS, maxCost: 20000 });
    expect(cheap.every((r) => (totalCost(r.program) ?? Infinity) <= 20000)).toBe(true);
  });

  it("неизвестная стоимость под лимит не подходит и в сортировке по цене — в конце", () => {
    const unknown = draft({ id: "custom-x", university: "X", country: "KR", isCustom: true, tuitionUsd: 0, costMeta: { tuition: "unknown", living: "unknown" } });
    const l2 = buildLists(profile, PROGRAMS, [unknown], [], []);
    const r = rowsOf(l2, "match");
    expect(applyFilters(r, { ...NO_FILTERS, maxCost: 1_000_000 }).some((x) => x.program.id === "custom-x")).toBe(false);
    expect(sortRows(r, "cost").at(-1)?.program.id).toBe("custom-x");
  });

  it("метки считаются по отфильтрованному, «Подходящие» — без «не соответствует»", () => {
    const c = labelCounts(rows);
    expect(c.all).toBe(rows.length);
    expect(c.eligible).toBe(rows.length - c.not_eligible);
    expect(rows.filter((r) => byLabel("eligible", r)).length).toBe(c.eligible);
    expect(LABEL_DEFAULT.match).toBe("eligible");
    expect(LABEL_DEFAULT.mine).toBe("all");
  });

  it("порядок «fit»: запасные варианты — после целевых", () => {
    const s = sortRows(rows, "fit");
    const firstBackup = s.findIndex((r) => r.fit.isBackup);
    if (firstBackup >= 0) expect(s.slice(firstBackup).every((r) => r.fit.isBackup)).toBe(true);
  });

  it("число дополнительных фильтров", () => {
    expect(moreFilters(NO_FILTERS)).toBe(0);
    expect(moreFilters({ ...NO_FILTERS, countries: ["US", "KR"], major: "cs", maxCost: 1, funding: "full", studyLang: "de" })).toBe(6);
  });
});

describe("«Мой список»", () => {
  const l = buildLists(profile, PROGRAMS, [own, { ...poolVienna }], [poolVienna, poolSeoul], [poolVienna.id]);

  it("лимит тарифа — только при добавлении", () => {
    expect(checkToggle(l, "kaist", 1)).toEqual({ limit: true });
    expect(checkToggle(l, own.id, 1)).toMatchObject({ on: true });
  });

  it("вуз из общей базы добавляется с копией в своих вузах (pooled)", () => {
    const c = checkToggle(l, poolSeoul.id, 10);
    if ("limit" in c) throw new Error("limit");
    expect(c.fromPool?.id).toBe(poolSeoul.id);
    const next = applyToggle({ myPrograms: [], customUnis: [own] }, poolSeoul.id, c);
    expect(next.myPrograms).toEqual([poolSeoul.id]);
    expect(next.customUnis?.map((x) => x.id)).toEqual([own.id, poolSeoul.id]);
    // Повторное добавление не дублирует id.
    expect(applyToggle(next, poolSeoul.id, c).myPrograms).toEqual([poolSeoul.id]);
  });

  it("убрать — вместе со скрытыми дублями и их сохранёнными копиями", () => {
    const c = checkToggle(l, own.id, 10);
    if ("limit" in c) throw new Error("limit");
    expect(c.on).toBe(true);
    const next = applyToggle({ myPrograms: [poolVienna.id, "kaist"], customUnis: [own, { ...poolVienna }] }, own.id, c);
    expect(next.myPrograms).toEqual(["kaist"]);
    expect(next.customUnis?.map((x) => x.id)).toEqual([own.id]);
  });
});

describe("свои вузы", () => {
  it("пустой вуз: стоимость неизвестна, а не 0; перед сохранением NaN → 0 + unknown", () => {
    const p = emptyCustom("Kyoto University", "JP", "https://www.kyoto-u.ac.jp", "cs", 0.5);
    expect(p.isCustom).toBe(true);
    expect(Number.isNaN(p.tuitionUsd)).toBe(true);
    const f = finalizeCustom({ ...p, fresh: true } as Program);
    expect(f.tuitionUsd).toBe(0);
    expect(f.costMeta?.tuition).toBe("unknown");
    expect("fresh" in f).toBe(false);
    expect(JSON.parse(JSON.stringify(f)).tuitionUsd).toBe(0);
  });

  it("тот же вуз под другим названием — обновляется, второй копии нет; новый сверх лимита — limit", () => {
    const l = buildLists(profile, PROGRAMS, [own], [], []);
    const again = draft({ id: "custom-university-of-vienna-zz", university: "University of Vienna", country: "AT", isCustom: true });
    const r = checkSaveCustom(again, [own], l.custom, 5);
    expect(r).toMatchObject({ note: "dup", program: { id: own.id } });
    const other = draft({ id: "custom-kyoto", university: "Kyoto University", country: "JP", isCustom: true });
    expect(checkSaveCustom(other, [own], l.custom, 1)).toEqual({ limit: true });
    expect(checkSaveCustom(other, [own], l.custom, 5)).toMatchObject({ note: "added" });
    expect(checkSaveCustom(own, [own], l.custom, 1)).toMatchObject({ note: "updated" });
  });

  it("сохранить и удалить: удаление убирает вуз и из «Моего списка»", () => {
    const s = applySaveCustom({ customUnis: [own] }, { ...own, city: "Wien" });
    expect(s.customUnis).toHaveLength(1);
    expect(s.customUnis?.[0].city).toBe("Wien");
    expect(applyRemoveCustom({ customUnis: [own], myPrograms: [own.id, "kaist"] }, own.id)).toEqual({ customUnis: [], myPrograms: ["kaist"] });
  });

  it("битые записи аккаунта не попадают в подбор", () => {
    expect(customUnisOf({ customUnis: [own, null, { id: 1 }, "x"] }).map((p) => p.id)).toEqual([own.id]);
    expect(customUnisOf({})).toEqual([]);
    expect(customUnisOf(null)).toEqual([]);
  });
});

describe("«Добавить и оценить» без второй копии", () => {
  const l = buildLists(profile, PROGRAMS, [own], [poolSeoul], [poolSeoul.id]);
  it("вуз есть в каталоге — открываем его оценку", () => {
    expect(planAddFromWorld(draft({ university: "KAIST", country: "KR" }), PROGRAMS, l)).toEqual({ kind: "catalog", id: "kaist" });
  });
  it("есть среди своих — дополняем свой", () => {
    expect(planAddFromWorld(draft({ university: "University of Vienna", country: "AT" }), PROGRAMS, l)).toEqual({ kind: "own", id: own.id });
  });
  it("есть в общей базе — в «Мой список» (если ещё не там)", () => {
    expect(planAddFromWorld(draft({ university: "Seoul National University", country: "KR" }), PROGRAMS, l)).toEqual({ kind: "pooled", id: poolSeoul.id, inList: true });
  });
  it("нигде нет — новый свой вуз", () => {
    expect(planAddFromWorld(draft({ university: "Kyoto University", country: "JP" }), PROGRAMS, l)).toEqual({ kind: "new" });
  });
});
