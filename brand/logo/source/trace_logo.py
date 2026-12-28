# Логотип UniHelper (лис в шапочке, профиль) → вектор по слоям цвета (potrace + scipy).
# Запуск: python3 brand/logo/source/trace_logo.py brand/logo/source/fox-logo.webp brand/logo/source/fox.svg 0.5
# Основа — оранжевый силуэт без внутренностей ушей (они прозрачные), поверх — белая «грива», шапочка (тёмно-синяя основа, тень, светлый кант, оранжевый шнурок), глаз и нос.
import sys, numpy as np, potrace
from PIL import Image
from scipy import ndimage
src, out = sys.argv[1], sys.argv[2]
S = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
img = Image.open(src).convert("RGBA")
W, H = int(img.width * S), int(img.height * S)
im = np.array(img.resize((W, H), Image.LANCZOS)).astype(int)
pal = {"light": (244, 245, 252), "orange": (255, 123, 26), "navy": (15, 27, 68), "dark": (9, 14, 37), "black": (6, 8, 23), "edge": (184, 198, 225)}
names = list(pal); P = np.array([pal[n] for n in names])
idx = ((im[..., :3][:, :, None, :] - P[None, None]) ** 2).sum(-1).argmin(-1)
op = im[..., 3] >= 128
m = {n: (idx == i) & op for i, n in enumerate(names)}
yy = np.arange(H)[:, None] * np.ones((1, W))

lab, n = ndimage.label(m["light"])
ear = np.zeros_like(op); mane = np.zeros_like(op)
for k in range(1, n + 1):
    comp = lab == k
    (mane if yy[comp].mean() > 0.62 * H else ear)[comp] = True
darkish = m["dark"] | m["black"]
capdark = darkish & (yy < 0.6 * H)
eyenose = darkish & (yy >= 0.6 * H)
olab, on = ndimage.label(m["orange"])
sizes = ndimage.sum(np.ones_like(op), olab, range(1, on + 1))
main = olab == (np.argmax(sizes) + 1)
cord = m["orange"] & ~main & (yy < 0.6 * H)
cap = m["navy"] | capdark | m["edge"] | cord
base = op & ~ear

layers = [("#FF7B1A", base), ("#F4F5FC", mane), ("#111C45", cap), ("#090E25", capdark), ("#B8C6E1", m["edge"]), ("#FF7B1A", cord), ("#060817", eyenose)]

def fmt(v): return f"{v:.1f}".rstrip("0").rstrip(".")
def trace(mask):
    bm = potrace.Bitmap(~mask)  # potracer закрашивает «тёмные» (False) пиксели
    pl = bm.trace(turdsize=6, turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY, alphamax=0.9, opticurve=True, opttolerance=0.3)
    d = []
    for c in pl:
        sp = c.start_point
        d.append(f"M{fmt(sp.x)} {fmt(sp.y)}")
        for s in c.segments:
            if s.is_corner:
                d.append(f"L{fmt(s.c.x)} {fmt(s.c.y)}L{fmt(s.end_point.x)} {fmt(s.end_point.y)}")
            else:
                d.append(f"C{fmt(s.c1.x)} {fmt(s.c1.y)} {fmt(s.c2.x)} {fmt(s.c2.y)} {fmt(s.end_point.x)} {fmt(s.end_point.y)}")
        d.append("Z")
    return "".join(d)

paths = []
for color, mask in layers:
    if mask.any():
        paths.append((color, trace(mask)))
svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">' + "".join(f'<path fill="{c}" fill-rule="evenodd" d="{d}"/>' for c, d in paths) + "</svg>"
open(out, "w").write(svg)
print("size", len(svg), "layers", [(c, len(d)) for c, d in paths])
