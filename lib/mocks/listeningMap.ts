// IELTS Listening, Part 2 — карта (Plan/map labelling): своя схема без картинок из учебников. Карту строит код
// по сиду: сетка 4 × 3, север сверху, вход снизу посередине, главная дорожка от входа на север. Несколько мест
// подписаны (ориентиры), остальные — буквы A–H. Для каждого места из вопросов код даёт однозначное описание
// (угол, «прямо к северу от …», «через дорожку от …», «слева от входа»), поэтому ответ однозначен по построению.
// Те же факты получает ИИ, когда пишет монолог, и решатель — текстом (mapText).

export type MapKind = "building" | "water" | "green" | "parking" | "plain";
export interface MapCell { r: number; c: number; label?: string; letter?: string; kind: MapKind }
export interface ListeningMap {
  title: string;
  cols: number;
  rows: number;
  cells: MapCell[];
  entrance: string;
}
export interface MapTarget { place: string; letter: string; where: string }

type R = () => number;
const pick = <T,>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
function shuffled<T>(xs: readonly T[], r: R): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface MapTheme {
  key: string;
  title: string;
  /** Чей монолог и где: «a guide talking to visitors at Riverside Country Park». */
  context: string;
  landmarks: { label: string; kind: MapKind }[];
  places: string[];
}

export const MAP_THEMES: MapTheme[] = [
  {
    key: "park", title: "Riverside Country Park", context: "a park ranger talking to a group of new volunteers at Riverside Country Park",
    landmarks: [{ label: "Lake", kind: "water" }, { label: "Car park", kind: "parking" }, { label: "Visitor centre", kind: "building" }, { label: "Picnic area", kind: "green" }, { label: "Play area", kind: "green" }, { label: "Old barn", kind: "building" }],
    places: ["Café", "Bike hire", "Bird hide", "First aid point", "Toilets", "Gift shop", "Tree nursery", "Boat shed"],
  },
  {
    key: "centre", title: "Hillview Community Centre", context: "the manager of Hillview Community Centre talking to people who have just joined",
    landmarks: [{ label: "Main hall", kind: "building" }, { label: "Garden", kind: "green" }, { label: "Car park", kind: "parking" }, { label: "Library", kind: "building" }, { label: "Sports field", kind: "green" }, { label: "Pond", kind: "water" }],
    places: ["Art room", "Kitchen", "Computer room", "Reception", "Music studio", "Lost property", "Meeting room", "Changing rooms"],
  },
  {
    key: "farm", title: "Old Mill Heritage Farm", context: "a guide welcoming visitors to Old Mill Heritage Farm",
    landmarks: [{ label: "Mill pond", kind: "water" }, { label: "Orchard", kind: "green" }, { label: "Farmhouse", kind: "building" }, { label: "Car park", kind: "parking" }, { label: "Meadow", kind: "green" }, { label: "Stables", kind: "building" }],
    places: ["Dairy", "Bakery", "Animal barn", "Tea room", "Farm shop", "Bee garden", "Workshop", "Tractor shed"],
  },
  {
    key: "campus", title: "Northgate College", context: "a student guide showing new students around Northgate College",
    landmarks: [{ label: "Library", kind: "building" }, { label: "Sports hall", kind: "building" }, { label: "Lawn", kind: "green" }, { label: "Car park", kind: "parking" }, { label: "Fountain", kind: "water" }, { label: "Science block", kind: "building" }],
    places: ["Student union", "Canteen", "Bookshop", "Health centre", "Print room", "Bike racks", "Careers office", "Language lab"],
  },
];

const DIRS: Record<string, [number, number]> = { north: [-1, 0], south: [1, 0], west: [0, -1], east: [0, 1] };
const AVENUE_AFTER_COL = 1; // главная дорожка идёт между столбцами 2 и 3 (с запада)

/** Однозначное описание клетки (r, c) по ориентирам вокруг; null — описать нельзя. */
function describe(m: ListeningMap, r: number, c: number, rand: R): string | null {
  const at = (rr: number, cc: number) => m.cells.find((x) => x.r === rr && x.c === cc);
  const opts: string[] = [];
  const corner = r === 0 && c === 0 ? "north-west" : r === 0 && c === m.cols - 1 ? "north-east" : r === m.rows - 1 && c === 0 ? "south-west" : r === m.rows - 1 && c === m.cols - 1 ? "south-east" : null;
  if (corner) opts.push(`right in the ${corner} corner of the site`, `in the far ${corner} corner`);
  if (r === m.rows - 1 && (c === AVENUE_AFTER_COL || c === AVENUE_AFTER_COL + 1)) {
    const side = c === AVENUE_AFTER_COL ? "left" : "right";
    opts.push(`immediately on your ${side} as you come in through the ${m.entrance.toLowerCase()}`, `just inside the ${m.entrance.toLowerCase()}, on the ${side}-hand side`);
  }
  for (const [dir, [dr, dc]] of Object.entries(DIRS)) {
    const n = at(r - dr, c - dc); // ориентир с противоположной стороны: место к северу от ориентира → ориентир южнее
    if (!n?.label) continue;
    const name = `the ${n.label.toLowerCase()}`;
    const acrossAvenue = (dir === "east" && c === AVENUE_AFTER_COL + 1) || (dir === "west" && c === AVENUE_AFTER_COL);
    if (acrossAvenue) opts.push(`directly opposite ${name}, on the other side of the main path`, `across the main path from ${name}`);
    else opts.push(`directly to the ${dir} of ${name}`, `just ${dir} of ${name}`);
  }
  return opts.length ? pick(rand, opts) : null;
}

/** Новая карта: ориентиры, буквы A–H и пять мест для вопросов с описанием, где они. */
export function buildMap(rand: R, theme: MapTheme = pick(rand, MAP_THEMES), questions = 5): { map: ListeningMap; targets: MapTarget[]; theme: MapTheme } {
  for (let attempt = 0; attempt < 50; attempt++) {
    const cols = 4, rows = 3;
    const cellsRC = shuffled(Array.from({ length: cols * rows }, (_, i) => [Math.floor(i / cols), i % cols] as [number, number]), rand);
    const marks = shuffled(theme.landmarks, rand).slice(0, 4);
    const cells: MapCell[] = cellsRC.map(([r, c], i) => (i < marks.length ? { r, c, label: marks[i].label, kind: marks[i].kind } : { r, c, kind: "plain" as const }));
    // Буквы — по порядку чтения (сверху вниз, слева направо), как на картах экзамена.
    const slots = cells.filter((x) => !x.label).sort((a, b) => a.r - b.r || a.c - b.c);
    slots.forEach((s, i) => (s.letter = "ABCDEFGH"[i]));
    const map: ListeningMap = { title: theme.title, cols, rows, cells: cells.sort((a, b) => a.r - b.r || a.c - b.c), entrance: "Entrance" };
    const described = slots.map((s) => ({ s, where: describe(map, s.r, s.c, rand) })).filter((x): x is { s: MapCell; where: string } => Boolean(x.where));
    if (described.length < questions) continue;
    const chosen = shuffled(described, rand).slice(0, questions);
    const places = shuffled(theme.places, rand).slice(0, questions);
    return { map, theme, targets: chosen.map((x, i) => ({ place: places[i], letter: x.s.letter!, where: x.where })) };
  }
  throw new Error("map layout failed");
}

/** Карта словами — для независимого решателя (ИИ) и для экранного диктора: где каждая буква и ориентир. */
export function mapText(m: ListeningMap): string {
  const row = (r: number) => (r === 0 ? "north (top) row" : r === m.rows - 1 ? "south (bottom) row" : "middle row");
  const col = (c: number) => `column ${c + 1} of ${m.cols} from the west`;
  const lines = m.cells.map((x) => `${x.label ?? `Letter ${x.letter}`}: ${row(x.r)}, ${col(x.c)}`);
  return [`Map "${m.title}". North is at the top. The ${m.entrance.toLowerCase()} is in the middle of the south edge; the main path runs north from it between columns ${AVENUE_AFTER_COL + 1} and ${AVENUE_AFTER_COL + 2}.`, ...lines].join("\n");
}

/** Буквы карты по порядку (для вариантов ответа). */
export const mapLetters = (m: ListeningMap) => m.cells.filter((x) => x.letter).map((x) => x.letter!).sort();
