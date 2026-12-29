import type { Difficulty, Question } from "./types";

// Состав и порядок модуля SAT — как в Bluebook. Без сети и хранилища, покрыто тестами (blueprint.test.ts).
//
// Доли доменов (засчитываемые вопросы, Assessment Framework v4 — факты sat-rw-domains, sat-math-domains):
//   RW: Craft and Structure ≈28%, Information and Ideas ≈26%, Standard English Conventions ≈26%, Expression of Ideas ≈20%;
//   Math: Algebra ≈35%, Advanced Math ≈35%, Problem-Solving and Data Analysis ≈15%, Geometry and Trigonometry ≈15%.
// Порядок (sat-rw-order, sat-math-order):
//   RW — блоки CS → II → SEC → EOI; внутри блока (кроме SEC) — по навыку, затем от лёгкого к трудному;
//        SEC — от лёгкого к трудному независимо от навыка;
//   Math — весь модуль от лёгкого к трудному.
// Порядок навыков внутри блока Framework не задаёт; берём его из официального Practice Test 4 (Bluebook):
// Words in Context → Text Structure and Purpose → Cross-Text Connections; Central Ideas → Command of Evidence →
// Inferences; Transitions → Rhetorical Synthesis (вопросы с заметками ученика — в конце модуля).

export type SatSection = "math" | "rw";

export const DOMAIN_SHARE: Record<SatSection, Record<string, number>> = {
  rw: { "Craft and Structure": 0.28, "Information and Ideas": 0.26, "Standard English Conventions": 0.26, "Expression of Ideas": 0.2 },
  math: { Algebra: 0.35, "Advanced Math": 0.35, "Problem-Solving and Data Analysis": 0.15, "Geometry and Trigonometry": 0.15 },
};

export const RW_DOMAIN_ORDER = ["Craft and Structure", "Information and Ideas", "Standard English Conventions", "Expression of Ideas"];
const SEC = "Standard English Conventions";

export const RW_SKILL_ORDER: Record<string, string[]> = {
  "Craft and Structure": ["Words in Context", "Text Structure and Purpose", "Cross-Text Connections"],
  "Information and Ideas": ["Central Ideas and Details", "Command of Evidence", "Command of Evidence: Quantitative", "Inferences"],
  "Expression of Ideas": ["Transitions", "Rhetorical Synthesis"],
};

/**
 * Сколько вопросов каждого домена в модуле: доли пропорционально, округление методом наибольшего остатка.
 * Домены, которых нет в банке, пропускаются, их доля делится между остальными.
 */
export function domainTargets(count: number, shares: Record<string, number>, present: Iterable<string>): Record<string, number> {
  const has = new Set(present);
  const doms = Object.keys(shares).filter((d) => has.has(d));
  // Домен, которого нет в таблице долей (не должен встречаться), — не планируем.
  if (!doms.length) return {};
  const sum = doms.reduce((s, d) => s + shares[d], 0);
  const exact = doms.map((d) => ({ d, x: (count * shares[d]) / sum }));
  const out: Record<string, number> = Object.fromEntries(exact.map((e) => [e.d, Math.floor(e.x)]));
  let left = count - Object.values(out).reduce((s, n) => s + n, 0);
  for (const e of [...exact].sort((a, b) => (b.x - Math.floor(b.x)) - (a.x - Math.floor(a.x)) || shares[b.d] - shares[a.d])) {
    if (left <= 0) break;
    out[e.d]++;
    left--;
  }
  return out;
}

/** Ёмкость клетки «домен × сложность»: новые шаблоны, уже виденные шаблоны, повторы шаблона (другие числа/варианты). */
export interface CellCap { fresh: number; seen: number; repeat: number }

// Цена единицы в плане (меньше — лучше). Порядок важности: сложность модуля (адаптивность) → доли доменов →
// не виденное раньше → без повторов шаблона → сложность внутри домена распределена равномерно.
const C_DIFF = 1000;
const C_DOM = 100;
const C_SEEN = 4;
const C_REP = 8;
const SPREAD = 0.5;

/**
 * План модуля: сколько вопросов взять из каждой клетки «домен × сложность», чтобы точно выдержать число вопросов
 * каждой сложности (её задаёт адаптивная ветка) и как можно ближе — официальные доли доменов.
 * Транспортная задача на маленьком графе (≤ 4 домена × 3 сложности) — поток минимальной стоимости.
 */
export function planCells(
  diffTargets: Record<Difficulty, number>,
  domTargets: Record<string, number>,
  cap: (domain: string, d: Difficulty) => CellCap,
): Record<string, Record<Difficulty, number>> {
  const doms = Object.keys(domTargets);
  const diffs = ([1, 2, 3] as Difficulty[]).filter((d) => (diffTargets[d] ?? 0) > 0);
  const total = diffs.reduce((s, d) => s + diffTargets[d], 0);
  const out: Record<string, Record<Difficulty, number>> = Object.fromEntries(doms.map((D) => [D, { 1: 0, 2: 0, 3: 0 }]));
  if (!doms.length || !total) return out;

  // Граф: 0 — исток, 1..n — домены, далее — сложности, последний — сток.
  const S = 0, nD = doms.length, T = nD + diffs.length + 1;
  type E = { to: number; cap: number; cost: number; rev: number; cell?: [string, Difficulty] };
  const g: E[][] = Array.from({ length: T + 1 }, () => []);
  const add = (u: number, v: number, c: number, cost: number, cell?: [string, Difficulty]) => {
    g[u].push({ to: v, cap: c, cost, rev: g[v].length, cell });
    g[v].push({ to: u, cap: 0, cost: -cost, rev: g[u].length - 1 });
  };
  doms.forEach((D, i) => {
    add(S, 1 + i, domTargets[D], 0);
    add(S, 1 + i, total, C_DOM);
    diffs.forEach((d, j) => {
      const c = cap(D, d);
      const ideal = Math.ceil((domTargets[D] * diffTargets[d]) / total);
      const units = c.fresh + c.seen + c.repeat;
      for (let k = 1; k <= Math.min(units, total); k++) {
        const tier = k <= c.fresh ? 0 : k <= c.fresh + c.seen ? C_SEEN : C_REP;
        add(1 + i, 1 + nD + j, 1, tier + SPREAD * Math.max(0, k - ideal), [D, d]);
      }
    });
  });
  diffs.forEach((d, j) => {
    add(1 + nD + j, T, diffTargets[d], 0);
    add(1 + nD + j, T, total, C_DIFF);
  });

  // Последовательные кратчайшие пути (Беллман — Форд: в остаточной сети есть отрицательные дуги).
  for (let flow = 0; flow < total; flow++) {
    const dist = new Array<number>(T + 1).fill(Infinity);
    const prev: ([number, number] | null)[] = new Array(T + 1).fill(null);
    dist[S] = 0;
    for (let it = 0; it <= T; it++) {
      let changed = false;
      for (let u = 0; u <= T; u++) {
        if (dist[u] === Infinity) continue;
        g[u].forEach((e, ei) => {
          if (e.cap > 0 && dist[u] + e.cost < dist[e.to] - 1e-9) {
            dist[e.to] = dist[u] + e.cost;
            prev[e.to] = [u, ei];
            changed = true;
          }
        });
      }
      if (!changed) break;
    }
    if (dist[T] === Infinity) break;
    for (let v = T; v !== S; ) {
      const [u, ei] = prev[v]!;
      const e = g[u][ei];
      e.cap -= 1;
      g[v][e.rev].cap += 1;
      v = u;
    }
  }
  for (const list of g) for (const e of list) if (e.cell && e.cap === 0) out[e.cell[0]][e.cell[1]]++;
  return out;
}

/** Чередование по ключу: подряд не идут два вопроса с одинаковым ключом, пока есть из чего выбирать. */
function interleave<T>(xs: T[], key: (x: T) => string): T[] {
  const groups = new Map<string, T[]>();
  for (const x of xs) groups.set(key(x), [...(groups.get(key(x)) ?? []), x]);
  const lists = [...groups.values()];
  const out: T[] = [];
  for (let i = 0; out.length < xs.length; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

const skillRank = (domain: string, skill: string) => {
  const list = RW_SKILL_ORDER[domain] ?? [];
  const i = list.indexOf(skill);
  return i >= 0 ? i : list.length;
};

/**
 * Порядок вопросов модуля как в Bluebook. Math — от лёгкого к трудному (внутри одной сложности домены чередуются);
 * RW — блоки доменов CS → II → SEC → EOI, внутри блока по навыку и от лёгкого к трудному, SEC — только по сложности.
 * Без section — просто от лёгкого к трудному (как раньше).
 */
export function orderModule<Q extends Pick<Question, "domain" | "skill" | "difficulty">>(qs: Q[], section?: SatSection): Q[] {
  const byDiff = (list: Q[], key: (q: Q) => string) =>
    ([1, 2, 3] as Difficulty[]).flatMap((d) => interleave(list.filter((q) => q.difficulty === d), key));
  if (section === "math") return byDiff(qs, (q) => q.domain);
  if (section !== "rw") return [...qs].sort((a, b) => a.difficulty - b.difficulty);
  const domRank = (d: string) => {
    const i = RW_DOMAIN_ORDER.indexOf(d);
    return i >= 0 ? i : RW_DOMAIN_ORDER.length;
  };
  const doms = [...new Set(qs.map((q) => q.domain))].sort((a, b) => domRank(a) - domRank(b) || a.localeCompare(b));
  return doms.flatMap((D) => {
    const block = qs.filter((q) => q.domain === D);
    if (D === SEC) return byDiff(block, (q) => q.skill);
    return [...block].sort((a, b) => skillRank(D, a.skill) - skillRank(D, b.skill) || a.skill.localeCompare(b.skill) || a.difficulty - b.difficulty);
  });
}
