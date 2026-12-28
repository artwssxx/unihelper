# Карта неба вокруг созвездия Лисички (Vulpecula) для секции «Твой путь» на лендинге.
# Данные — d3-celestial (github.com/ofrohn/d3-celestial, BSD-3): звёзды до 8-й величины (Hipparcos), линии созвездий,
# контуры Млечного Пути. Скачать в папку и запустить:
#   for f in stars.8.json constellations.lines.json mw.json; do curl -sO https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/$f; done
#   python3 scripts/sky/vulpecula.py <папка с json> components/landing/vulpeculaSky.ts
# Проекция гномоническая (как на звёздных картах), север вверху, восток слева; холст 1600×1900 — фон всей секции
# (масштаб по ширине, от верхнего края): Лисичка — x 300…1300, сверху 520; над ней заголовок, ниже 1060 — легенда шагов.
import json, math, sys

src, out = sys.argv[1], sys.argv[2]
W, H = 1600, 1900
FX0, FX1, FY0 = 300, 1300, 520
FIG = [99874, 98543, 97886, 95771, 94703]  # 23 Vul → 15 Vul → 13 Vul → α Vul (Ансер) → 1 Vul — шаги 1…5
ALBIREO = 95947
GAMMA_SGE = 98337

stars = json.load(open(f"{src}/stars.8.json"))["features"]
by = {f["id"]: f for f in stars}
ra = lambda lo: lo + 360 if lo < 0 else lo
fig = [(ra(by[h]["geometry"]["coordinates"][0]), by[h]["geometry"]["coordinates"][1]) for h in FIG]
a0 = math.radians(sum(p[0] for p in fig) / 5)
d0 = math.radians(sum(p[1] for p in fig) / 5)

def gnom(r, d):
    a, dd = math.radians(r), math.radians(d)
    c = math.sin(d0) * math.sin(dd) + math.cos(d0) * math.cos(dd) * math.cos(a - a0)
    if c <= 0.2:
        return None
    x = math.cos(dd) * math.sin(a - a0) / c
    y = (math.cos(d0) * math.sin(dd) - math.sin(d0) * math.cos(dd) * math.cos(a - a0)) / c
    return (-x, -y)  # восток слева, север вверху

P = [gnom(*p) for p in fig]
xs, ys = [p[0] for p in P], [p[1] for p in P]
s = (FX1 - FX0) / (max(xs) - min(xs))
ox = FX0 - min(xs) * s
oy = FY0 - min(ys) * s
def scr(r, d):
    g = gnom(r, d)
    return None if g is None else (g[0] * s + ox, g[1] * s + oy)

def color(bv):
    try:
        bv = float(bv)
    except Exception:
        return 2
    return 0 if bv < -0.05 else 1 if bv < 0.15 else 2 if bv < 0.45 else 3 if bv < 0.85 else 4 if bv < 1.3 else 5

r1 = lambda v: round(v, 1)
inside = lambda x, y, m=20: -m < x < W + m and -m < y < H + m

# Звёзды фона: до 7,8 величины; радиус и яркость — по величине, цвет — по показателю цвета B−V.
bg = []
for f in stars:
    if f["id"] in FIG:
        continue
    m = f["properties"]["mag"]
    if m > 7.2:
        continue
    lo, la = f["geometry"]["coordinates"]
    p = scr(ra(lo), la)
    if not p or not inside(*p, 5):
        continue
    bg.append([r1(p[0]), r1(p[1]), round(max(0.55, (7.9 - m) * 0.55), 2), color(f["properties"].get("bv")), m])
bg.sort(key=lambda b: -b[4])  # тусклые первыми, яркие — поверх
main = []
for h in FIG:
    f = by[h]
    lo, la = f["geometry"]["coordinates"]
    x, y = scr(ra(lo), la)
    main.append([round(x), round(y), round((7.9 - f["properties"]["mag"]) * 0.75, 2), color(f["properties"].get("bv"))])
alb = by[ALBIREO]
ax, ay = scr(ra(alb["geometry"]["coordinates"][0]), alb["geometry"]["coordinates"][1])
gs = by[GAMMA_SGE]
gx, gy = scr(ra(gs["geometry"]["coordinates"][0]), gs["geometry"]["coordinates"][1])

# Линии соседних созвездий (Стрела, Лебедь) — блёкло, как на карте.
lines = json.load(open(f"{src}/constellations.lines.json"))["features"]
def seg_paths(cid):
    out = []
    for f in lines:
        if f["id"] != cid:
            continue
        for line in f["geometry"]["coordinates"]:
            pts = [scr(ra(lo), la) for lo, la in line]
            run = []
            for p in pts:
                if p and inside(*p, 400):
                    run.append(p)
                else:
                    if len(run) > 1:
                        out.append(run)
                    run = []
            if len(run) > 1:
                out.append(run)
    return ["M" + " L".join(f"{r1(x)} {r1(y)}" for x, y in run) for run in out]
neighbors = {"Sge": seg_paths("Sge"), "Cyg": seg_paths("Cyg")}

# Млечный Путь: многоугольники 5 уровней яркости, обрезанные прямоугольником неба (RA/Dec), затем в проекцию.
def clip(poly, edge):
    res = []
    for i in range(len(poly)):
        cur, prev = poly[i], poly[i - 1]
        cin, pin = edge(cur), edge(prev)
        if cin:
            if not pin:
                res.append(inter(prev, cur, edge))
            res.append(cur)
        elif pin:
            res.append(inter(prev, cur, edge))
    return res
def inter(p, q, edge):
    lo, hi = 0.0, 1.0
    for _ in range(30):
        mid = (lo + hi) / 2
        m = (p[0] + (q[0] - p[0]) * mid, p[1] + (q[1] - p[1]) * mid)
        if edge(m) == edge(p):
            lo = mid
        else:
            hi = mid
    return (p[0] + (q[0] - p[0]) * lo, p[1] + (q[1] - p[1]) * lo)
RA_MIN, RA_MAX, DE_MIN, DE_MAX = 255, 345, -20, 60
edges = [lambda p: p[0] >= RA_MIN, lambda p: p[0] <= RA_MAX, lambda p: p[1] >= DE_MIN, lambda p: p[1] <= DE_MAX]
mw = json.load(open(f"{src}/mw.json"))["features"]
milky = []
for f in mw:
    paths = []
    for poly in f["geometry"]["coordinates"]:
        for ring in poly:
            pts = [(ra(lo), la) for lo, la in ring]
            for e in edges:
                pts = clip(pts, e) if pts else pts
            if len(pts) < 3:
                continue
            sp = [scr(*p) for p in pts]
            if any(p is None for p in sp):
                continue
            # Прореживание: точки ближе 34 px не нужны (контур сильно размыт).
            thin = [sp[0]]
            for p in sp[1:]:
                if (p[0] - thin[-1][0]) ** 2 + (p[1] - thin[-1][1]) ** 2 > 1156:
                    thin.append(p)
            if len(thin) >= 3:
                paths.append("M" + " L".join(f"{round(x)} {round(y)}" for x, y in thin) + "Z")
    milky.append(" ".join(paths))

# Сетка: склонения 15°…35° через 5°, прямые восхождения 19ч…20ч40м через 20 минут.
grid = []
for dec in range(0, 45, 5):
    pts = [scr(r, dec) for r in range(258, 342)]
    pts = [p for p in pts if p]
    vis = [p for p in pts if 0 <= p[0] <= W and 12 <= p[1] <= H - 12]
    if not vis:
        continue
    lx, ly = max(vis, key=lambda p: p[0])  # подпись у правого края
    grid.append(("dec", f"+{dec}°", "M" + " L".join(f"{round(x)} {round(y)}" for x, y in pts), round(min(lx, W - 8)), round(ly - 6)))
for m in range(17 * 60 + 40, 21 * 60 + 41, 20):
    r = m / 4
    pts = [scr(r, d / 2) for d in range(-30, 111, 2)]
    pts = [p for p in pts if p]
    vis = [p for p in pts if 12 <= p[0] <= W - 60 and 0 <= p[1] <= H]
    if not vis:
        continue
    lx, ly = max(vis, key=lambda p: p[1])  # подпись у нижнего края
    grid.append(("ra", f"{m // 60}h{m % 60:02d}m" if m % 60 else f"{m // 60}h", "M" + " L".join(f"{round(x)} {round(y)}" for x, y in pts[::3] + [pts[-1]]), round(lx + 6), round(min(ly, H - 10))))

data = {
    "W": W, "H": H, "main": main, "bg": [b[:4] for b in bg], "albireo": [round(ax), round(ay)], "sge": [round(gx), round(gy)],
    "neighbors": neighbors, "milky": milky, "grid": grid,
}
ts = (
    "// Сгенерировано scripts/sky/vulpecula.py из данных d3-celestial (BSD-3; Hipparcos, контуры Млечного Пути) — руками не править.\n"
    "// Небо вокруг созвездия Лисички: проекция гномоническая, север вверху, восток слева, холст 1600×1900 (фон всей секции).\n"
    "// main — 5 звёзд рисунка (23, 15, 13 Vul, α Vul «Ансер», 1 Vul): [x, y, радиус, цвет]; bg — звёзды фона до 7,2 величины;\n"
    "// цвет — индекс в SKY_COLORS по показателю B−V; milky — уровни яркости Млечного Пути; grid — склонения и прямые восхождения.\n"
    f"export const SKY = {json.dumps(data, ensure_ascii=False, separators=(',', ':'))} as const;\n"
    "/** Цвет звезды по B−V: голубой → белый → жёлтый → оранжевый. */\n"
    'export const SKY_COLORS = ["#a9c1ff", "#dfe7ff", "#ffffff", "#fff1d6", "#ffd9a8", "#ffbd80"] as const;\n'
)
open(out, "w").write(ts)
print("bg", len(bg), "main", main, "albireo", (round(ax), round(ay)), "sge", (round(gx), round(gy)), "milky", [len(m) for m in milky], "nb", {k: len(v) for k, v in neighbors.items()}, "bytes", len(ts))
