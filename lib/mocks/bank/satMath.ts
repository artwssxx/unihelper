import type { Difficulty, Question } from "../types";

// Банк SAT Math: оригинальные задачи по шаблонам в стиле digital SAT.
// Числа подбираются детерминированно (seed), правильный ответ считает код,
// поэтому каждая задача проверена по построению (source = "code").

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type R = () => number;
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const LETTERS = ["A", "B", "C", "D"];
const NAMES = ["Азиз", "Дильноза", "Мария", "Рустам", "Нодира", "Сардор", "Зарина", "Тимур", "Лейла", "Бобур"];
function shuffleList<T>(r: R, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** Подписанный коэффициент: «+ 5», «− 5». */
const sg = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`);
const num = (n: number) => (n < 0 ? `−${-n}` : String(n));
/** Отрицательное число в скобках: (−3). */
const par = (n: number) => (n < 0 ? `(${num(n)})` : String(n));

interface Draft {
  domain: string;
  skill: string;
  difficulty: Difficulty;
  stem: string;
  correct: number | string;
  distractors?: (number | string)[];
  spr?: boolean;
  explanation: string;
  hint: string;
  fmt?: (v: number | string) => string;
}

type Template = { key: string; make: (r: R) => Draft | null };

const TEMPLATES: Template[] = [
  {
    key: "lin",
    make: (r) => {
      const a = int(r, 2, 7), x = int(r, 2, 9), b = int(r, 1, 15), k = int(r, 2, 4), m = int(r, 1, 9);
      const c = a * x + b;
      const ans = k * a * x - m;
      return {
        domain: "Algebra", skill: "Линейные уравнения", difficulty: 1,
        stem: `Если ${a}x ${sg(b)} = ${c}, чему равно значение выражения ${k * a}x − ${m}?`,
        correct: ans, distractors: [x, k * a * x, k * c - m],
        explanation: `${a}x = ${c - b}, значит x = ${x}. Тогда ${k * a}x = ${k * a * x}, и ${k * a * x} − ${m} = ${ans}. Быстрее: ${k * a}x = ${k}·(${a}x) = ${k}·${c - b}.`,
        hint: `Не обязательно искать x: ${k * a}x — это ${k}·(${a}x).`,
      };
    },
  },
  {
    key: "slope",
    make: (r) => {
      let m = int(r, -4, 5); if (m === 0) m = 3;
      const x1 = int(r, -5, 4), dx = int(r, 1, 5), y1 = int(r, -6, 8);
      const x2 = x1 + dx, y2 = y1 + m * dx;
      return {
        domain: "Algebra", skill: "Линейные функции", difficulty: 1,
        stem: `Прямая проходит через точки (${num(x1)}; ${num(y1)}) и (${num(x2)}; ${num(y2)}). Чему равен угловой коэффициент (slope) этой прямой?`,
        correct: m, distractors: [-m, m + 1, dx === 1 ? m * 2 : dx],
        explanation: `Slope = (y₂ − y₁) / (x₂ − x₁) = (${num(y2)} − ${par(y1)}) / (${num(x2)} − ${par(x1)}) = ${num(m * dx)} / ${dx} = ${num(m)}.`,
        hint: "Угловой коэффициент — изменение y, делённое на изменение x.",
        fmt: (v) => num(Number(v)),
      };
    },
  },
  {
    key: "median",
    make: (r) => {
      const xs = Array.from({ length: 7 }, () => int(r, 2, 40));
      const sorted = [...xs].sort((p, q) => p - q);
      const med = sorted[3];
      const unsortedMid = xs[3];
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Статистика", difficulty: 1,
        stem: `Дан набор чисел: ${xs.join(", ")}. Чему равна медиана этого набора?`,
        correct: med, distractors: [unsortedMid !== med ? unsortedMid : med + 1, sorted[2] !== med ? sorted[2] : med - 1, sorted[4] !== med ? sorted[4] : med + 2],
        explanation: `Упорядочим: ${sorted.join(", ")}. Медиана — четвёртое число из семи: ${med}.`,
        hint: "Сначала упорядочите числа по возрастанию.",
      };
    },
  },
  {
    key: "scale",
    make: (r) => {
      const s = pick(r, [2, 3, 4, 5, 8, 10, 12, 15, 20, 25]), d = int(r, 3, 14);
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Пропорции", difficulty: 1,
        stem: `На карте 1 см соответствует ${s} км. Расстояние между двумя городами на карте ${d} см. Каково расстояние между ними в километрах?`,
        correct: s * d, distractors: [s + d, s * (d + 1), s * d * 10],
        explanation: `${d} см × ${s} км/см = ${s * d} км.`,
        hint: "Каждый сантиметр — это одинаковое число километров.",
      };
    },
  },
  {
    key: "pyth",
    make: (r) => {
      const [a, b, c] = pick(r, [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [6, 8, 10]] as const);
      const k = int(r, 1, 4);
      return {
        domain: "Geometry and Trigonometry", skill: "Прямоугольный треугольник", difficulty: 1,
        stem: `Катеты прямоугольного треугольника равны ${a * k} и ${b * k}. Чему равна гипотенуза?`,
        correct: c * k, distractors: [(a + b) * k, c * k + 1, c * k - 1],
        explanation: `По теореме Пифагора: √(${a * k}² + ${b * k}²) = √${(c * k) ** 2} = ${c * k}.`,
        hint: "c² = a² + b².",
      };
    },
  },
  {
    key: "system",
    make: (r) => {
      const x = int(r, 1, 9), y = int(r, 1, 9);
      const a1 = int(r, 1, 4), b1 = int(r, 1, 4), a2 = int(r, 1, 5), b2 = -int(r, 1, 4);
      if (a1 * b2 - a2 * b1 === 0) return null;
      const c1 = a1 * x + b1 * y, c2 = a2 * x + b2 * y;
      const f = (a: number, b: number) => `${a === 1 ? "" : a}x ${b < 0 ? "−" : "+"} ${Math.abs(b) === 1 ? "" : Math.abs(b)}y`;
      return {
        domain: "Algebra", skill: "Системы линейных уравнений", difficulty: 2,
        stem: `Пара (x; y) — решение системы:\n${f(a1, b1)} = ${c1}\n${f(a2, b2)} = ${num(c2)}\nЧему равно x + y?`,
        correct: x + y, distractors: [x, y, x * y === x + y ? x + y + 2 : x * y],
        explanation: `Решение системы: x = ${x}, y = ${y} (подставьте и проверьте оба уравнения). x + y = ${x + y}.`,
        hint: "Выразите одну переменную из уравнения и подставьте в другое — или сложите уравнения с подходящими множителями.",
      };
    },
  },
  {
    key: "taxi",
    make: (r) => {
      const f = pick(r, [4, 5, 6, 7, 8]), rate = pick(r, [2, 3, 4, 5]), n = int(r, 3, 18);
      const t = f + rate * n;
      return {
        domain: "Algebra", skill: "Линейные модели", difficulty: 2,
        stem: `Такси берёт ${f} тыс. сум за посадку и ${rate} тыс. сум за каждый километр. Поездка стоила ${t} тыс. сум. Сколько километров длилась поездка?`,
        correct: n, spr: true,
        explanation: `${f} + ${rate}n = ${t} → ${rate}n = ${t - f} → n = ${n}.`,
        hint: "Составьте уравнение: посадка + тариф × километры = стоимость.",
      };
    },
  },
  {
    key: "quadsum",
    make: (r) => {
      let p = int(r, -9, 9), q = int(r, -9, 9);
      if (p === 0) p = 4; if (q === 0) q = -3; if (p === q) q = p + 2;
      const s = p + q, pr = p * q;
      const bTerm = s === 0 ? "" : ` ${s > 0 ? "−" : "+"} ${Math.abs(s) === 1 ? "" : Math.abs(s)}x`;
      const cTerm = pr === 0 ? "" : ` ${sg(pr)}`;
      return {
        domain: "Advanced Math", skill: "Квадратные уравнения", difficulty: 2,
        stem: `Чему равна сумма всех решений уравнения x²${bTerm}${cTerm} = 0?`,
        correct: s, distractors: [-s === s ? s + 1 : -s, pr === s ? pr + 3 : pr, p - q === s ? p - q + 5 : p - q],
        explanation: `Разложим на множители: (x ${sg(-p)})(x ${sg(-q)}) = 0. Решения ${num(p)} и ${num(q)}, их сумма ${num(s)}. По теореме Виета сумма корней x² + bx + c = 0 равна −b.`,
        hint: "Сумма корней x² + bx + c = 0 равна −b.",
        fmt: (v) => num(Number(v)),
      };
    },
  },
  {
    key: "percent",
    make: (r) => {
      const P = pick(r, [400, 800, 1200, 2000, 1600]);
      const up = pick(r, [10, 20, 25, 50]), down = pick(r, [10, 20, 25, 50]);
      const fin = (P * (100 + up) * (100 - down)) / 10000;
      if (!Number.isInteger(fin)) return null;
      const naive = (P * (100 + up - down)) / 100;
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Проценты", difficulty: 2,
        stem: `Цена товара была ${P} тыс. сум. Её повысили на ${up}%, а затем новую цену снизили на ${down}%. Какой стала цена (в тыс. сум)?`,
        correct: fin, distractors: [naive === fin ? fin + 40 : naive, (P * (100 + up)) / 100, P === fin ? P + 20 : P],
        explanation: `${P} × ${(100 + up) / 100} = ${(P * (100 + up)) / 100}; затем × ${(100 - down) / 100} = ${fin}. Проценты нельзя просто складывать: второе изменение считается от новой цены.`,
        hint: "Каждое изменение умножает текущую цену на свой коэффициент.",
      };
    },
  },
  {
    key: "mean",
    make: (r) => {
      const M = int(r, 10, 30), N = M + int(r, 1, 6);
      const ans = 6 * N - 5 * M;
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Среднее значение", difficulty: 2,
        stem: `Среднее арифметическое пяти чисел равно ${M}. Какое число нужно добавить к ним, чтобы среднее шести чисел стало равно ${N}?`,
        correct: ans, spr: true,
        explanation: `Сумма пяти чисел = 5 × ${M} = ${5 * M}. Нужная сумма шести = 6 × ${N} = ${6 * N}. Добавить: ${6 * N} − ${5 * M} = ${ans}.`,
        hint: "Работайте с суммами, а не со средними.",
      };
    },
  },
  {
    key: "circle",
    make: (r) => {
      const rad = int(r, 3, 12);
      return {
        domain: "Geometry and Trigonometry", skill: "Окружность", difficulty: 2,
        stem: `Длина окружности равна ${2 * rad}π. Площадь круга равна kπ. Чему равно k?`,
        correct: rad * rad, distractors: [2 * rad, 4 * rad * rad, rad],
        explanation: `2πr = ${2 * rad}π → r = ${rad}. Площадь πr² = ${rad * rad}π, k = ${rad * rad}.`,
        hint: "Из длины окружности найдите радиус.",
      };
    },
  },
  {
    key: "rect",
    make: (r) => {
      const L = int(r, 6, 20), W = int(r, 2, L - 1);
      const P = 2 * (L + W);
      return {
        domain: "Geometry and Trigonometry", skill: "Площадь и периметр", difficulty: 2,
        stem: `Периметр прямоугольника равен ${P} см, его длина ${L} см. Какова площадь прямоугольника в см²?`,
        correct: L * W, distractors: [L + W, 2 * L * W, L * L],
        explanation: `Ширина = ${P}/2 − ${L} = ${W}. Площадь = ${L} × ${W} = ${L * W}.`,
        hint: "Полупериметр равен длине плюс ширине.",
      };
    },
  },
  {
    key: "exp",
    make: (r) => {
      const a = int(r, 3, 7), b = int(r, 2, 6);
      if (a === b) return null;
      return {
        domain: "Advanced Math", skill: "Степени", difficulty: 2,
        stem: `Если 2ᵃ = ${2 ** a} и 2ᵇ = ${2 ** b}, чему равно a + b?`,
        correct: a + b, distractors: [a * b === a + b ? a * b + 1 : a * b, Math.abs(a - b) === a + b ? 1 : Math.abs(a - b), a + b + 1],
        explanation: `${2 ** a} = 2^${a}, ${2 ** b} = 2^${b}, значит a + b = ${a + b}.`,
        hint: "Представьте числа как степени двойки.",
      };
    },
  },
  {
    key: "vertex",
    make: (r) => {
      const a = pick(r, [1, 2, 3]), h = int(r, -6, 6), k = int(r, -12, 15);
      const b = -2 * a * h, c = a * h * h + k;
      const bT = b === 0 ? "" : ` ${b < 0 ? "−" : "+"} ${Math.abs(b)}x`;
      return {
        domain: "Advanced Math", skill: "Квадратичные функции", difficulty: 3,
        stem: `Функция задана формулой f(x) = ${a === 1 ? "" : a}x²${bT} ${sg(c)}. Чему равно наименьшее значение f(x)?`,
        correct: k, spr: true,
        explanation: `Вершина параболы: x = −b/(2a) = ${num(h)}. f(${num(h)}) = ${num(k)}. Это минимум, так как a > 0. В вершинной форме: f(x) = ${a === 1 ? "" : a}(x ${sg(-h)})² ${sg(k)}.`,
        hint: "Минимум параболы с a > 0 — в вершине x = −b/(2a).",
      };
    },
  },
  {
    key: "compose",
    make: (r) => {
      const a = int(r, 2, 5), b = int(r, -6, 7), c = int(r, 1, 9), n = int(r, 2, 5);
      const g = n * n - c, ans = a * g + b;
      const fg = a * n + b, gf = fg * fg - c;
      return {
        domain: "Advanced Math", skill: "Композиция функций", difficulty: 3,
        stem: `f(x) = ${a}x ${sg(b)} и g(x) = x² − ${c}. Чему равно f(g(${n}))?`,
        correct: ans, distractors: [gf === ans ? ans + 3 : gf, g === ans ? g + 1 : g, a * n + b + g === ans ? ans - 2 : a * n + b + g],
        explanation: `g(${n}) = ${n * n} − ${c} = ${num(g)}. f(${num(g)}) = ${a}·${par(g)} ${sg(b)} = ${num(ans)}.`,
        hint: "Сначала вычислите внутреннюю функцию g.",
        fmt: (v) => num(Number(v)),
      };
    },
  },
  {
    key: "similar",
    make: (r) => {
      const [p, q] = pick(r, [[3, 2], [5, 2], [4, 3], [5, 3], [7, 4]] as const);
      const t = int(r, 2, 6), u = int(r, 2, 7);
      if (t === u) return null;
      return {
        domain: "Geometry and Trigonometry", skill: "Подобие треугольников", difficulty: 3,
        stem: `Треугольники ABC и DEF подобны (A↔D, B↔E, C↔F). AB = ${q * t}, DE = ${p * t}, BC = ${q * u}. Найдите EF.`,
        correct: p * u, distractors: [q * u + (p - q) * t, p * t === p * u ? p * u + 1 : p * t, q * u * p],
        explanation: `Коэффициент подобия DE/AB = ${p * t}/${q * t} = ${p}/${q}. EF = BC × ${p}/${q} = ${q * u} × ${p}/${q} = ${p * u}.`,
        hint: "Отношение соответствующих сторон одинаково.",
      };
    },
  },
  {
    key: "areaquad",
    make: (r) => {
      const w = int(r, 3, 15), d = int(r, 2, 9);
      return {
        domain: "Advanced Math", skill: "Квадратичные модели", difficulty: 3,
        stem: `Длина прямоугольника на ${d} м больше его ширины, а площадь равна ${w * (w + d)} м². Какова ширина прямоугольника в метрах?`,
        correct: w, spr: true,
        explanation: `w(w + ${d}) = ${w * (w + d)} → w² + ${d}w − ${w * (w + d)} = 0 → (w − ${w})(w + ${w + d}) = 0. Ширина положительна: w = ${w}.`,
        hint: "Обозначьте ширину w и составьте квадратное уравнение.",
      };
    },
  },
  {
    key: "nosol",
    make: (r) => {
      const a = int(r, 2, 6), b = int(r, 1, 5), c = int(r, 3, 20), m = pick(r, [2, 3]);
      const e = m * c + int(r, 1, 6);
      return {
        domain: "Algebra", skill: "Системы линейных уравнений", difficulty: 3,
        stem: `При каком значении k система не имеет решений?\n${a}x + ${b === 1 ? "" : b}y = ${c}\nkx + ${m * b}y = ${e}`,
        correct: m * a, spr: true,
        explanation: `Система не имеет решений, когда прямые параллельны: коэффициенты пропорциональны (k/${a} = ${m * b}/${b} = ${m}), а свободные члены — нет (${e} ≠ ${m}·${c}). k = ${m * a}.`,
        hint: "Нет решений = параллельные прямые: равные наклоны, разные свободные члены.",
      };
    },
  },
  // ───── Добавлено для генерации: каждая попытка берёт новые числа ─────
  {
    key: "ineq",
    make: (r) => {
      const a = int(r, 2, 6), b = int(r, -9, 12), k = int(r, -3, 9), t = int(r, 1, a - 1);
      const c = a * k + b + t;
      return {
        domain: "Algebra", skill: "Линейные неравенства", difficulty: 1,
        stem: `Какое наибольшее целое значение x удовлетворяет неравенству ${a}x ${sg(b)} < ${num(c)}?`,
        correct: k, distractors: [k + 1, k - 1, c - b],
        explanation: `${a}x < ${num(c - b)}, значит x < ${num(c - b)}/${a} ≈ ${(Math.round(((c - b) / a) * 100) / 100).toString().replace(".", ",")}. Наибольшее целое — ${num(k)}.`,
        hint: "Решите как уравнение, затем найдите ближайшее целое, которое строго меньше границы.",
        fmt: (v) => num(Number(v)),
      };
    },
  },
  {
    key: "fval",
    make: (r) => {
      const a = int(r, 2, 5), b = int(r, -8, 9), k = int(r, -4, 5);
      if (k === 0 || k === 1) return null;
      const val = a * k * k + b;
      return {
        domain: "Advanced Math", skill: "Функции", difficulty: 1,
        stem: `Функция задана формулой f(x) = ${a}x² ${sg(b)}. Чему равно f(${num(k)})?`,
        correct: val, distractors: [a * k + b, (a * k) ** 2 + b, -a * k * k + b],
        explanation: `f(${num(k)}) = ${a}·${par(k)}² ${sg(b)} = ${a}·${k * k} ${sg(b)} = ${num(val)}.`,
        hint: "Подставьте значение вместо x и сначала возведите в квадрат.",
        fmt: (v) => num(Number(v)),
      };
    },
  },
  {
    key: "ratio",
    make: (r) => {
      const p = int(r, 2, 7), q = int(r, 2, 7), m = int(r, 2, 6);
      if (p === q) return null;
      const n = (p + q) * m;
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Пропорции", difficulty: 1,
        stem: `В кружке ${n} участников. Отношение числа девочек к числу мальчиков равно ${p} : ${q}. Сколько девочек в кружке?`,
        correct: p * m, distractors: [q * m, n - p, p * q],
        explanation: `Всего частей ${p} + ${q} = ${p + q}, одна часть = ${n} / ${p + q} = ${m}. Девочек ${p}·${m} = ${p * m}.`,
        hint: "Найдите, сколько человек приходится на одну часть отношения.",
      };
    },
  },
  {
    key: "prob",
    make: (r) => {
      const red = int(r, 2, 9), blue = int(r, 2, 9), green = int(r, 1, 8);
      const t = red + blue + green;
      const f = (a: number) => { const g = gcd(a, t); return `${a / g}/${t / g}`; };
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Вероятность", difficulty: 2,
        stem: `В коробке ${red} красных, ${blue} синих и ${green} зелёных жетонов. Наугад вынимают один жетон. Какова вероятность, что он НЕ синий?`,
        correct: f(red + green), distractors: [f(blue), f(red), f(green)],
        explanation: `Не синих жетонов ${red} + ${green} = ${red + green} из ${t}, вероятность ${red + green}/${t} = ${f(red + green)}.`,
        hint: "Вероятность = благоприятные исходы / все исходы.",
      };
    },
  },
  {
    key: "angles",
    make: (r) => {
      const a = int(r, 25, 85), b = int(r, 20, 80);
      if (a + b >= 170) return null;
      const c = 180 - a - b;
      return {
        domain: "Geometry and Trigonometry", skill: "Углы треугольника", difficulty: 1,
        stem: `Два угла треугольника равны ${a}° и ${b}°. Чему равен третий угол (в градусах)?`,
        correct: c, distractors: [360 - a - b, 180 - a, a + b],
        explanation: `Сумма углов треугольника 180°: 180 − ${a} − ${b} = ${c}°.`,
        hint: "Сумма углов любого треугольника равна 180°.",
      };
    },
  },
  {
    key: "trig",
    make: (r) => {
      const [a, b, c] = pick(r, [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29]] as const);
      return {
        domain: "Geometry and Trigonometry", skill: "Тригонометрия", difficulty: 2,
        stem: `В прямоугольном треугольнике ABC угол C прямой, BC = ${a}, AC = ${b}, AB = ${c}. Чему равен sin A?`,
        correct: `${a}/${c}`, distractors: [`${b}/${c}`, `${a}/${b}`, `${b}/${a}`],
        explanation: `sin A = противолежащий катет / гипотенуза = BC / AB = ${a}/${c}.`,
        hint: "SOH: sin = противолежащий / гипотенуза. Противолежащий углу A катет — BC.",
      };
    },
  },
  {
    key: "growth",
    make: (r) => {
      const p0 = int(r, 2, 9) * 100, rate = pick(r, [10, 20, 50]);
      const m = 1 + rate / 100;
      const two = Math.round(p0 * m * m);
      return {
        domain: "Advanced Math", skill: "Экспоненциальные модели", difficulty: 2,
        stem: `Число подписчиков школьного канала было ${p0} и каждый месяц увеличивается на ${rate}% по сравнению с предыдущим месяцем. Сколько подписчиков будет через 2 месяца?`,
        correct: two, distractors: [Math.round(p0 * (1 + (2 * rate) / 100)), Math.round(p0 * m), Math.round(p0 * m * m * m)],
        explanation: `Рост на ${rate}% — умножение на ${String(m).replace(".", ",")}. Через 2 месяца: ${p0}·${String(m).replace(".", ",")}² = ${two}. Сложные проценты не складываются: это не ${p0}·(1 + ${2 * rate}/100).`,
        hint: "Каждый месяц число умножается на один и тот же множитель.",
      };
    },
  },
  {
    key: "absval",
    make: (r) => {
      const a = int(r, -6, 9), b = int(r, 1, 9);
      if (a === 0) return null;
      return {
        domain: "Algebra", skill: "Модуль", difficulty: 2,
        stem: `Чему равна сумма всех решений уравнения |x ${sg(-a)}| = ${b}?`,
        correct: 2 * a, spr: true,
        explanation: `x ${sg(-a)} = ${b} или x ${sg(-a)} = −${b}: x = ${num(a + b)} или x = ${num(a - b)}. Сумма ${num(2 * a)}.`,
        hint: "Модуль равен b, когда выражение под ним равно b или −b.",
      };
    },
  },
  {
    key: "circleeq",
    make: (r) => {
      const h = int(r, -6, 6), k = int(r, -6, 6), rad = int(r, 2, 9);
      if (h === 0 || k === 0) return null;
      const D = -2 * h, E = -2 * k, F = h * h + k * k - rad * rad;
      if (F === 0) return null;
      return {
        domain: "Geometry and Trigonometry", skill: "Уравнение окружности", difficulty: 3,
        stem: `Окружность в плоскости xy задана уравнением x² + y² ${sg(D)}x ${sg(E)}y ${sg(F)} = 0. Чему равен радиус окружности?`,
        correct: rad, distractors: [rad * rad, Math.abs(h) + Math.abs(k) === rad ? rad + 1 : Math.abs(h) + Math.abs(k), Math.abs(F) === rad ? rad + 2 : Math.abs(F)],
        explanation: `Выделим полные квадраты: (x ${sg(-h)})² + (y ${sg(-k)})² = ${h * h} + ${k * k} ${sg(-F)} = ${rad * rad}. Радиус √${rad * rad} = ${rad}.`,
        hint: "Выделите полные квадраты по x и по y: справа получится r².",
      };
    },
  },
  {
    key: "linmodel",
    make: (r) => {
      const fee = int(r, 2, 9) * 10, per = int(r, 3, 12) * 5, n = int(r, 4, 15);
      const total = fee + per * n;
      return {
        domain: "Algebra", skill: "Линейные модели", difficulty: 2,
        stem: `Курс английского стоит ${fee} тыс. сум за вступление и ${per} тыс. сум за каждое занятие. Ученик заплатил всего ${total} тыс. сум. Сколько занятий он посетил?`,
        correct: n, distractors: [Math.round(total / per), n + 1, Math.round((total + fee) / per)],
        explanation: `${fee} + ${per}·n = ${total} → ${per}·n = ${total - fee} → n = ${n}.`,
        hint: "Составьте уравнение: постоянная часть + цена за единицу × количество.",
      };
    },
  },
  // ── Новые шаблоны: разные сюжеты и навыки, чтобы моки не повторялись ──
  {
    key: "rate",
    make: (r) => {
      const who = pick(r, NAMES), km = int(r, 3, 9) * 4, min = pick(r, [15, 20, 30, 40, 45]), t = int(r, 2, 5);
      const speed = (km * 60) / min;
      if (!Number.isInteger(speed)) return null;
      const dist = speed * t;
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Скорость и единицы", difficulty: 1,
        stem: `${who} проезжает на велосипеде ${km} км за ${min} минут. С той же скоростью сколько километров ${who} проедет за ${t} часа?`,
        correct: dist, distractors: [km * t, speed, Math.round((km / min) * t * 10) || dist + km],
        explanation: `${min} минут — это ${min}/60 часа, скорость ${km} ÷ (${min}/60) = ${speed} км/ч. За ${t} ч: ${speed}·${t} = ${dist} км.`,
        hint: "Сначала переведите минуты в часы и найдите скорость в км/ч.",
      };
    },
  },
  {
    key: "twoway",
    make: (r) => {
      const a = int(r, 8, 30), b = int(r, 8, 30), c = int(r, 8, 30), d = int(r, 8, 30);
      const club = pick(r, ["робототехники", "дебатов", "шахмат", "волонтёров"]);
      const g = gcd(a, a + b);
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Условная вероятность", difficulty: 2,
        stem: `Результаты опроса учеников 10 и 11 классов о клубе ${club}:\n• 10 класс: в клубе — ${a}, не в клубе — ${b}\n• 11 класс: в клубе — ${c}, не в клубе — ${d}\nКакова вероятность, что случайно выбранный ученик 10 класса состоит в клубе?`,
        correct: `${a / g}/${(a + b) / g}`, distractors: [`${a}/${a + b + c + d}`, `${a}/${a + c}`, `${b}/${a + b}`].map((x) => { const [n, m] = x.split("/").map(Number); const k = gcd(n, m); return `${n / k}/${m / k}`; }),
        explanation: `Условие «ученик 10 класса» — знаменатель только десятиклассники: ${a} + ${b} = ${a + b}. Из них в клубе ${a}: ${a}/${a + b}.`,
        hint: "При условной вероятности знаменатель — только группа из условия.",
      };
    },
  },
  {
    key: "range",
    make: (r) => {
      const xs = Array.from({ length: 6 }, () => int(r, 10, 60));
      const add = int(r, 61, 95);
      const before = Math.max(...xs) - Math.min(...xs);
      const after = add - Math.min(...xs);
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Статистика", difficulty: 2,
        stem: `Баллы шести учеников за тест: ${xs.join(", ")}. Седьмой ученик получил ${add} баллов. На сколько увеличился размах (разность наибольшего и наименьшего значений)?`,
        correct: after - before, distractors: [after, add - Math.max(...xs) === after - before ? add : add - Math.max(...xs) + 1, before],
        explanation: `Размах до: ${Math.max(...xs)} − ${Math.min(...xs)} = ${before}. После: ${add} − ${Math.min(...xs)} = ${after}. Увеличение: ${after - before}.`,
        hint: "Размах зависит только от наибольшего и наименьшего значений.",
      };
    },
  },
  {
    key: "poly",
    make: (r) => {
      const a = int(r, 1, 3), b = int(r, -6, 6), c = int(r, -9, 9), k = int(r, -3, 4);
      if (b === 0) return null;
      const v = a * k * k + b * k + c;
      const ax = a === 1 ? "" : String(a);
      return {
        domain: "Advanced Math", skill: "Многочлены", difficulty: 2,
        stem: `Функция задана формулой p(x) = ${ax}x² ${sg(b)}x ${sg(c)}. Чему равно p(${k})?`,
        correct: v, distractors: [a * k * 2 + b * k + c, a * k * k - b * k + c, -(a * k * k) + b * k + c],
        explanation: `p(${k}) = ${a}·${par(k)}² ${sg(b)}·${par(k)} ${sg(c)} = ${a * k * k} ${sg(b * k)} ${sg(c)} = ${v}.`,
        hint: "Подставьте значение вместо x; квадрат отрицательного числа положителен.",
      };
    },
  },
  {
    key: "roots",
    make: (r) => {
      const p = int(r, -7, 7), q = int(r, -7, 7);
      if (p === q || p === -q || p === 0 || q === 0) return null;
      const s = p + q, m = p * q;
      return {
        domain: "Advanced Math", skill: "Квадратные уравнения", difficulty: 3,
        stem: `Уравнение x² ${sg(-s)}x ${sg(m)} = 0 имеет два корня. Чему равна сумма квадратов корней?`,
        correct: p * p + q * q, distractors: [s * s, s * s + 2 * m === p * p + q * q ? s * s + 1 : s * s + 2 * m, Math.abs(m)],
        explanation: `По теореме Виета x₁ + x₂ = ${s}, x₁x₂ = ${m}. x₁² + x₂² = (x₁ + x₂)² − 2x₁x₂ = ${s * s} − ${2 * m} = ${p * p + q * q}.`,
        hint: "x₁² + x₂² = (x₁ + x₂)² − 2x₁x₂.",
      };
    },
  },
  {
    key: "tickets",
    make: (r) => {
      const pa = int(r, 3, 9) * 5, pc = int(r, 1, 5) * 5, na = int(r, 10, 60), nc = int(r, 10, 60);
      if (pa <= pc) return null;
      const n = na + nc, total = pa * na + pc * nc;
      return {
        domain: "Algebra", skill: "Системы линейных уравнений", difficulty: 2,
        stem: `На школьный концерт продали ${n} билетов: взрослые по ${pa} тыс. сум и детские по ${pc} тыс. сум. Выручка составила ${total} тыс. сум. Сколько продали взрослых билетов?`,
        correct: na, distractors: [nc, Math.round(total / pa), n - Math.round(total / pa) > 0 ? n - Math.round(total / pa) : na + 2],
        explanation: `a + d = ${n}, ${pa}a + ${pc}d = ${total}. Вычтем ${pc}·(a + d) = ${pc * n}: ${pa - pc}a = ${total - pc * n}, a = ${na}.`,
        hint: "Обозначьте количество билетов двух видов и составьте два уравнения.",
      };
    },
  },
  {
    key: "volume",
    make: (r) => {
      const l = int(r, 3, 12), w = int(r, 2, 9), h = int(r, 2, 10), k = pick(r, [2, 3]);
      return {
        domain: "Geometry and Trigonometry", skill: "Объём", difficulty: 2,
        stem: `Коробка в форме прямоугольного параллелепипеда имеет размеры ${l} × ${w} × ${h} см. Каждый размер увеличили в ${k} раза. Каков объём новой коробки (см³)?`,
        correct: l * w * h * k ** 3, distractors: [l * w * h * k, l * w * h * k * k, (l + k) * (w + k) * (h + k)],
        explanation: `Исходный объём ${l}·${w}·${h} = ${l * w * h}. При увеличении всех измерений в ${k} раза объём растёт в ${k}³ = ${k ** 3} раз: ${l * w * h * k ** 3}.`,
        hint: "Объём зависит от трёх измерений — множитель возводится в куб.",
      };
    },
  },
  {
    key: "sector",
    make: (r) => {
      const rad = int(r, 2, 12), ang = pick(r, [30, 45, 60, 90, 120, 150, 180]);
      const num = rad * rad * ang, den = 360, g = gcd(num, den);
      const coef = (x: number, y: number) => (y === 1 ? `${x}π` : `${x}π/${y}`);
      const area = coef(num / g, den / g);
      const arcN = 2 * rad * ang, ag = gcd(arcN, 360);
      return {
        domain: "Geometry and Trigonometry", skill: "Окружность", difficulty: 3,
        stem: `Радиус окружности равен ${rad}. Центральный угол сектора — ${ang}°. Чему равна площадь сектора?`,
        correct: area, distractors: [coef(arcN / ag, 360 / ag), coef(rad * rad, 1), coef((rad * ang) / gcd(rad * ang, 360), 360 / gcd(rad * ang, 360))],
        explanation: `Площадь сектора = (угол/360)·πr² = (${ang}/360)·${rad * rad}π = ${area}.`,
        hint: "Доля сектора от круга равна угол/360.",
      };
    },
  },
  {
    key: "radical",
    make: (r) => {
      // Сначала корень, потом x — чтобы под корнем всегда был точный квадрат.
      const root = int(r, 2, 9), a = int(r, -6, 8);
      const x = root * root - a;
      if (x <= 0 || a === 0) return null;
      const inside = x + a;
      const b = int(r, 1, 5);
      return {
        domain: "Advanced Math", skill: "Уравнения с корнем", difficulty: 2,
        stem: `Решите уравнение √(x ${sg(a)}) + ${b} = ${root + b}. Чему равен x?`,
        correct: x, distractors: [root, root * root, x + a + b],
        explanation: `√(x ${sg(a)}) = ${root} → x ${sg(a)} = ${root * root} → x = ${x}. Проверка: √${inside} + ${b} = ${root + b}.`,
        hint: "Уединим корень, потом возведём обе части в квадрат и проверим ответ.",
      };
    },
  },
  {
    key: "linf",
    make: (r) => {
      const m = int(r, -5, 6), b = int(r, -9, 9), x1 = int(r, -4, 3), x2 = x1 + int(r, 1, 5);
      if (m === 0) return null;
      const y1 = m * x1 + b, y2 = m * x2 + b;
      return {
        domain: "Algebra", skill: "Линейные функции", difficulty: 2,
        stem: `Линейная функция f такова, что f(${x1}) = ${y1} и f(${x2}) = ${y2}. Чему равно f(0)?`,
        correct: b, distractors: [m, y1 - m, y2 - y1],
        explanation: `Угловой коэффициент: (${y2} − ${par(y1)}) / (${x2} − ${par(x1)}) = ${m}. f(0) = f(${x1}) − ${m}·${par(x1)} = ${b}.`,
        hint: "Найдите наклон по двум точкам, затем вычислите значение при x = 0.",
      };
    },
  },
  {
    key: "pctpct",
    make: (r) => {
      const p = pick(r, [10, 20, 25, 30, 40, 50]), q = pick(r, [10, 20, 25, 30, 40, 50]);
      const f = (100 + p) * (100 - q);
      if (f % 100 !== 0) return null;
      const res = f / 100 - 100;
      const item = pick(r, ["наушников", "рюкзака", "учебника", "самоката"]);
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Проценты", difficulty: 3,
        stem: `Цену ${item} сначала повысили на ${p}%, а затем снизили на ${q}%. На сколько процентов итоговая цена отличается от исходной? (Повышение — положительное число, снижение — отрицательное.)`,
        correct: res, distractors: [p - q, res + 1 === p - q ? res - 1 : res + 1, -(res) === res ? res + 2 : -res],
        explanation: `Множители: ${(100 + p) / 100} и ${(100 - q) / 100}. Итог: ${f / 10000}, то есть изменение ${res}%.`,
        hint: "Проценты по очереди перемножаются как множители, а не складываются.",
      };
    },
  },
  {
    key: "budget",
    make: (r) => {
      const money = int(r, 6, 20) * 10, ticket = int(r, 2, 6) * 5, snack = int(r, 2, 6);
      const max = Math.floor((money - ticket) / snack);
      if (max < 3) return null;
      return {
        domain: "Algebra", skill: "Линейные неравенства", difficulty: 2,
        stem: `У ученика есть ${money} тыс. сум. Билет в музей стоит ${ticket} тыс. сум, одна открытка — ${snack} тыс. сум. Какое наибольшее число открыток можно купить вместе с билетом?`,
        correct: max, distractors: [Math.floor(money / snack), max + 1, Math.ceil((money - ticket) / snack) === max ? max - 1 : Math.ceil((money - ticket) / snack)],
        explanation: `${ticket} + ${snack}n ≤ ${money} → n ≤ ${(money - ticket) / snack}. Наибольшее целое n = ${max}.`,
        hint: "Составьте неравенство и возьмите наибольшее целое решение.",
      };
    },
  },
  {
    key: "rational",
    make: (r) => {
      const x = int(r, 2, 12), a = int(r, 1, 6), k = int(r, 2, 6);
      const rhs = k * (x + a);
      return {
        domain: "Advanced Math", skill: "Рациональные уравнения", difficulty: 2,
        stem: `Если ${rhs}/(x + ${a}) = ${k}, чему равен x?`,
        correct: x, distractors: [x + a, x > a ? x - a : x + 2 * a, rhs - a],
        explanation: `${rhs} = ${k}(x + ${a}) → x + ${a} = ${rhs / k} → x = ${x}.`,
        hint: "Умножьте обе части на знаменатель.",
      };
    },
  },
  {
    key: "median2",
    make: (r) => {
      const xs = Array.from({ length: 7 }, () => int(r, 1, 30)).sort((a, b) => a - b);
      if (new Set(xs).size < 7) return null;
      const med = xs[3];
      const mean = xs.reduce((a, b) => a + b, 0) / 7;
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Медиана и среднее", difficulty: 1,
        stem: `Число прочитанных за месяц книг у семи учеников: ${shuffleList(r, xs).join(", ")}. Чему равна медиана?`,
        correct: med, distractors: [Math.round(mean) === med ? med + 1 : Math.round(mean), xs[6] - xs[0], xs[2] === med ? med - 1 : xs[2]],
        explanation: `Упорядочим: ${xs.join(", ")}. Медиана — четвёртое значение: ${med}.`,
        hint: "Сначала расположите значения по возрастанию.",
      };
    },
  },
  // ───── Трудные задачи Algebra и Problem-Solving and Data Analysis: без них сложный модуль 2 не набирает
  // официальные доли доменов (≈35% Algebra, ≈15% PSDA — sat-math-domains), не повторяя один шаблон ─────
  {
    key: "paramlin",
    make: (r) => {
      const c = pick(r, [2, 3, 4]), a = int(r, 2, 6), p = int(r, 1, 9);
      return {
        domain: "Algebra", skill: "Линейные уравнения", difficulty: 3,
        stem: `В уравнении a(${c}x − p) = ${a * c}x − ${a * p} числа a и p — константы. Уравнение имеет бесконечно много решений. Чему равно p?`,
        correct: p, spr: true,
        explanation: `Бесконечно много решений — когда обе части совпадают: ${c}a = ${a * c}, значит a = ${a}; ap = ${a * p}, значит p = ${a * p}/${a} = ${p}.`,
        hint: "Бесконечно много решений = одинаковые коэффициенты при x и одинаковые свободные члены.",
      };
    },
  },
  {
    key: "perpline",
    make: (r) => {
      const a = int(r, 2, 5), b = int(r, 1, 7), c = int(r, -6, 6), s = int(r, -2, 3), q = int(r, -8, 8);
      if (gcd(a, b) !== 1 || s === 0 || c === 0) return null;
      const p = b * s, t = q + a * s;
      const k = b === 1 ? `−${a}` : `−${a}/${b}`;
      return {
        domain: "Algebra", skill: "Линейные функции", difficulty: 3,
        stem: `Прямая ℓ перпендикулярна прямой y = (${b}/${a})x ${sg(c)} и проходит через точку (${num(p)}; ${num(q)}). Какова ордината точки, в которой ℓ пересекает ось y?`,
        correct: t, spr: true,
        explanation: `Наклон перпендикулярной прямой: ${k}. y = ${b === 1 ? `−${a}x` : `−(${a}/${b})x`} + t, подставим (${num(p)}; ${num(q)}): ${num(q)} = ${num(-a * s)} + t, откуда t = ${num(t)}.`,
        hint: "Наклоны перпендикулярных прямых — взаимно обратные числа с противоположным знаком.",
      };
    },
  },
  {
    key: "moe",
    make: (r) => {
      const n = pick(r, [200, 250, 400, 500, 800]), x = int(r, 30, 70), m = pick(r, [2, 3, 4, 5]);
      const what = pick(r, ["занимаются спортом не реже трёх раз в неделю", "читают книги каждый день", "хотят учиться за рубежом", "пользуются библиотекой школы"]);
      return {
        domain: "Problem-Solving and Data Analysis", skill: "Выборка и погрешность", difficulty: 3,
        stem: `В большой школе случайно выбрали ${n} учеников: ${x}% из них ${what}. Погрешность оценки — ${m} ${m === 5 ? "процентных пунктов" : "процентных пункта"} (с уровнем доверия 95%). Какой вывод лучше всего подтверждают эти данные?`,
        correct: `Доля всех учеников этой школы, которые ${what}, вероятно, от ${x - m}% до ${x + m}%.`,
        distractors: [
          `Ровно ${x}% всех учеников этой школы ${what}.`,
          `Доля учеников всех школ страны, которые ${what}, вероятно, от ${x - m}% до ${x + m}%.`,
          `Не меньше ${x + m}% учеников этой школы ${what}.`,
        ],
        explanation: `Случайная выборка позволяет сделать вывод только о той группе, из которой её брали (эта школа), и только диапазоном: ${x}% ± ${m} = от ${x - m}% до ${x + m}%. «Ровно ${x}%» не учитывает погрешность, а о других школах выборка ничего не говорит.`,
        hint: "Вывод — про ту же группу, из которой брали выборку, и с учётом погрешности.",
      };
    },
  },
];

function toQuestion(id: string, d: Draft, r: R): Question | null {
  const fmt = d.fmt ?? ((v: number | string) => String(v));
  if (d.spr) {
    return {
      id, exam: "sat", section: "math", domain: d.domain, skill: d.skill, difficulty: d.difficulty,
      stem: d.stem, answerType: "spr", answer: String(d.correct), explanation: d.explanation, hint: d.hint,
      source: "code", verified: true,
    };
  }
  const options = [d.correct, ...(d.distractors ?? [])].map((v) => fmt(v));
  // Ровно один верный ответ: все варианты должны различаться.
  if (new Set(options).size !== 4) return null;
  const order = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const choices = order.map((i) => options[i]);
  const answer = LETTERS[order.indexOf(0)];
  return {
    id, exam: "sat", section: "math", domain: d.domain, skill: d.skill, difficulty: d.difficulty,
    stem: d.stem, choices, answerType: "mcq", answer, explanation: d.explanation, hint: d.hint,
    source: "code", verified: true,
  };
}

export function buildMathBank(variantsPerTemplate = 16): Question[] {
  const out: Question[] = [];
  for (const t of TEMPLATES) {
    let made = 0;
    for (let seed = 1; made < variantsPerTemplate && seed < variantsPerTemplate * 6; seed++) {
      const r = rng(seed * 7919 + t.key.length * 104729 + t.key.charCodeAt(0));
      const d = t.make(r);
      if (!d) continue;
      const q = toQuestion(`m-${t.key}-${seed}`, d, r);
      if (!q) continue;
      if (out.some((o) => o.stem === q.stem)) continue;
      out.push(q);
      made++;
    }
  }
  return out;
}

// ── Генерация на лету: вопрос восстанавливается по ID «m-<шаблон>~<сид в base36>» ──

export const MATH_KEYS = TEMPLATES.map((t) => t.key);

/** Задача шаблона key с сидом seed. null — если на этом сиде вышли совпадающие варианты ответа. */
export function makeMath(key: string, seed: number): Question | null {
  const t = TEMPLATES.find((x) => x.key === key);
  if (!t) return null;
  const r = rng(seed);
  const d = t.make(r);
  return d ? toQuestion(`m-${key}~${seed.toString(36)}`, d, r) : null;
}
