#!/usr/bin/env python3
"""Портреты председателей и секретариата uniMUNs — единый стандарт (версия 2).

Из постера организатора получается круглый аватар 480×480 WebP с прозрачным фоном:
человек вырезан, кадр «голова и плечи» одного масштаба у всех, над головой — воздух,
плечи доходят до низа кадра.

Запуск (из чистой папки: рядом не должно быть своих gettext.py/json.py):
    python3 scripts/muns/portraits.py manifest.json --sheet check.png

manifest.json — список объектов:
    src     — постер (путь к файлу)
    out     — куда сохранить, обычно public/muns/people/<mun>/<имя>.webp
    box     — [x0, y0, x1, y1] долями постера: где фото, если оно в рамке (внутренний край рамки)
    shape   — "rect" (по умолчанию) или "circle": фото в круглой рамке — всё вне круга убирается
    inset   — на сколько сузить круг, чтобы не попало кольцо рамки (доля, по умолчанию 0.04)
    bottom  — доля высоты (после box), ниже которой надписи/предметы — отрезаются до выделения
    model   — модель rembg; по умолчанию birefnet-portrait (руки, пальцы, волосы)
    tint    — цвет круга на листе проверки (цвет MUN), например "#6a3fc1"

Что делает:
1. Вырезает человека моделью birefnet-portrait без «постобработки» маски: пальцы и пряди
   не съедаются. Каждое фото — в отдельном процессе (модели нужно много памяти).
2. Белую обводку постера («наклейка») убирает только если она есть: в полосе у края силуэта
   стираются почти белые пиксели. Край силуэта НЕ сужается целиком — иначе пропадают пальцы.
3. Кадр: сторона = 2,6 ширины головы, макушка на 15 % высоты кадра (круг не срезает голову),
   низ кадра — не ниже низа силуэта (иначе видна «ступенька»); если силуэт короткий — кадр
   приближается, но не ближе 2 ширин головы.
4. Проверки — печатает WARN, если:
   - макушка или голова упирается в край фото на постере (на аватаре будет срезана);
   - внутри силуэта есть полупрозрачные пятна (неуверенная маска на руках и краях);
   - плечи не доходят до низа кадра;
   - кроме человека осталось что-то крупное (чужое плечо, табличка, кусок рамки).
5. --sheet: лист проверки — постер | вырез на шахматке | аватар в круге, с предупреждениями.
   Смотреть лист ПЕРЕД коммитом, каждое фото: руки и пальцы целые, нет кусков фона постера
   у рук и волос, макушка не срезана, нет чужих плеч и рамки. Это обязательная часть стандарта:
   фон постера, попавший внутрь силуэта, код не ловит. WARN — поправить box/bottom/model и перезапустить.
   Писать сначала во временную папку, в public/ — только проверенное.
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SIZE = 480
HEAD_SCALE = 2.6  # сторона кадра в ширинах головы
MIN_SCALE = 2.0  # ближе не приближаем
HEAD_TOP = 0.15  # макушка — на этой доле высоты кадра
DEFAULT_MODEL = "birefnet-portrait"


def load_src(it: dict) -> Image.Image:
    im = Image.open(it["src"]).convert("RGB")
    box = it.get("box")
    if box:
        w0, h0 = im.size
        im = im.crop((round(box[0] * w0), round(box[1] * h0), round(box[2] * w0), round(box[3] * h0)))
    bottom = float(it.get("bottom") or 1.0)
    if bottom < 1.0:
        im = im.crop((0, 0, im.width, round(im.height * bottom)))
    return im


def circle_mask(w: int, h: int, inset: float) -> np.ndarray:
    m = Image.new("L", (w, h), 0)
    dx, dy = w * inset, h * inset
    ImageDraw.Draw(m).ellipse((dx, dy, w - 1 - dx, h - 1 - dy), fill=255)
    return np.array(m.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255


def drop_outline(rgb: np.ndarray, alpha: np.ndarray) -> tuple[np.ndarray, float]:
    """Белая обводка постера: почти белые пиксели в полосе у края силуэта (не у края фото)."""
    h, w = alpha.shape
    solid = alpha > 128
    k = max(3, round(w * 0.014))
    inner = ndimage.binary_erosion(solid, iterations=k)
    band = solid & ~inner
    edge = np.zeros_like(solid)
    edge[: k + 2, :] = edge[-(k + 2):, :] = True
    edge[:, : k + 2] = edge[:, -(k + 2):] = True
    band &= ~edge  # край фото — это обрез, а не обводка
    mx, mn = rgb.max(axis=2).astype(int), rgb.min(axis=2).astype(int)
    white = (mn > 205) & (mx - mn < 32)
    share = float((band & white).sum()) / max(1, int(band.sum()))
    if share < 0.18:  # обводки нет — ничего не трогаем (белая рубашка у края — не обводка)
        return alpha, share
    out = alpha.copy()
    kill = ndimage.binary_dilation(band & white, iterations=1) & band
    out[kill] = 0
    out = np.array(Image.fromarray(out).filter(ImageFilter.GaussianBlur(0.8)))
    return out, share


def checks(alpha: np.ndarray, top: int, head: tuple, frame_bottom_short: bool, shape: str, mask) -> list[str]:
    warns = []
    h, w = alpha.shape
    solid = alpha > 128
    # Макушка упирается в край фото (или в круг рамки).
    if shape == "circle" and mask is not None:
        edge_ring = (mask > 0.05) & (mask < 0.95)
        hx0, hx1 = head[0], head[2]
        ring_top = edge_ring[: h // 3, hx0:hx1] & solid[: h // 3, hx0:hx1]
        if ring_top.sum() > max(6, (hx1 - hx0) * 0.08):
            warns.append("голова упирается в круг рамки — макушка будет срезана дугой")
    elif top <= 1 and solid[0, head[0]:head[2]].sum() > (head[2] - head[0]) * 0.15:
        warns.append("макушка срезана краем фото на постере")
    # Полупрозрачные пятна внутри силуэта.
    filled = ndimage.binary_fill_holes(alpha > 24)
    core = ndimage.binary_erosion(filled, iterations=max(3, round(w * 0.012)))
    soft = core & (alpha > 24) & (alpha < 200)
    area = max(1, int(core.sum()))
    if soft.sum() / area > 0.02:
        warns.append(f"полупрозрачные пятна внутри силуэта ({soft.sum() / area:.1%}) — смазанные руки/края")
    # «Дыры» не проверяем: просвет между рукой и телом — не ошибка. Кусок фона внутри силуэта
    # (старая беда: фон постера вокруг пальцев) код надёжно не отличает — его ловит лист проверки.
    # Лишние объекты.
    lab, n = ndimage.label(solid)
    if n > 1:
        sizes = sorted(ndimage.sum(solid, lab, range(1, n + 1)), reverse=True)
        if sizes[1] > sizes[0] * 0.03:
            warns.append(f"кроме человека осталось крупное пятно ({sizes[1] / sizes[0]:.0%} от силуэта)")
    if frame_bottom_short:
        warns.append("плечи не доходят до низа кадра — снизу будет ровный срез")
    return warns


def portrait(it: dict) -> dict:
    from rembg import new_session, remove

    im = load_src(it)
    W, H = im.size
    shape = it.get("shape", "rect")
    model = it.get("model", DEFAULT_MODEL)
    cut = remove(im, session=new_session(model), post_process_mask=False)
    rgb = np.array(im)
    alpha = np.array(cut.getchannel("A"))
    mask = None
    if shape == "circle":
        mask = circle_mask(W, H, float(it.get("inset", 0.04)))
        alpha = (alpha.astype(np.float32) * mask).astype(np.uint8)
    alpha, outline_share = drop_outline(rgb, alpha)
    # Одно тело: маленькие островки (куски фона, блики) убираем, крупные — оставляем и предупреждаем.
    solid = alpha > 128
    lab, n = ndimage.label(solid)
    if n > 1:
        sizes = ndimage.sum(solid, lab, range(1, n + 1))
        biggest = float(max(sizes))
        for i, s in enumerate(sizes, start=1):
            if s < biggest * 0.03:
                alpha[ndimage.binary_dilation(lab == i, iterations=2)] = 0
        solid = alpha > 128
    ys = np.where(solid.any(axis=1))[0]
    if not len(ys):
        raise SystemExit(f"не нашли человека: {it['src']}")
    top, fig_bottom = int(ys[0]), int(ys[-1])
    band = solid[top: min(H, top + max(8, int(H * 0.11)))]
    xs = np.where(band.any(axis=0))[0]
    head = (int(xs[0]), top, int(xs[-1]) + 1) if len(xs) else (0, top, W)
    head_w = max(head[2] - head[0], int(W * 0.12))
    side = HEAD_SCALE * head_w
    need = (fig_bottom + 1 - top) / (1 - HEAD_TOP)  # при такой стороне низ кадра = низ силуэта
    if need < side:
        side = max(MIN_SCALE * head_w, need)
    side = int(round(side))
    y0 = int(round(top - HEAD_TOP * side))
    short = y0 + side > fig_bottom + 3 and fig_bottom < H - 3  # силуэт кончается выше низа кадра
    cx = (head[0] + head[2]) // 2
    x0 = cx - side // 2
    if side <= W:
        x0 = max(0, min(W - side, x0))
    cut.putalpha(Image.fromarray(alpha))
    frame = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    frame.alpha_composite(cut, dest=(max(0, -x0), max(0, -y0)), source=(max(0, x0), max(0, y0)))
    frame = frame.resize((SIZE, SIZE), Image.LANCZOS)
    os.makedirs(os.path.dirname(os.path.abspath(it["out"])), exist_ok=True)
    frame.save(it["out"], "WEBP", quality=88, method=6)
    warns = checks(alpha, top, head, short, shape, mask)
    return {"out": it["out"], "warns": warns, "outline": round(outline_share, 2), "cut": it["out"] + ".cut.png",
            "_cut": cut}


def one(it: dict) -> None:
    res = portrait(it)
    cut = res.pop("_cut")
    cut.thumbnail((360, 360))
    cut.save(res["cut"])
    print("RESULT " + json.dumps(res, ensure_ascii=False))


def sheet(items: list[dict], results: list[dict], path: str) -> None:
    cell = 200
    rows = []
    for it, res in zip(items, results):
        row = Image.new("RGB", (cell * 3 + 420, cell + 10), (255, 255, 255))
        src = load_src(it)
        src.thumbnail((cell, cell))
        row.paste(src, (5, 5))
        if res.get("cut") and os.path.exists(res["cut"]):
            cut = Image.open(res["cut"]).convert("RGBA")
            cut.thumbnail((cell, cell))
            chk = Image.new("RGBA", cut.size, (255, 255, 255, 255))
            d = ImageDraw.Draw(chk)
            for y in range(0, cut.height, 12):
                for x in range(0, cut.width, 12):
                    if (x // 12 + y // 12) % 2:
                        d.rectangle((x, y, x + 11, y + 11), fill=(215, 215, 215, 255))
            chk.alpha_composite(cut)
            row.paste(chk.convert("RGB"), (cell + 10, 5))
            os.remove(res["cut"])
        if os.path.exists(it["out"]):
            av = Image.open(it["out"]).convert("RGBA").resize((cell - 10, cell - 10), Image.LANCZOS)
            tint = it.get("tint", "#6a5bd6")
            circ = Image.new("RGBA", av.size, tint)
            circ.alpha_composite(av)
            m = Image.new("L", av.size, 0)
            ImageDraw.Draw(m).ellipse((0, 0, av.width - 1, av.height - 1), fill=255)
            row.paste(circ.convert("RGB"), (cell * 2 + 20, 10), m)
        d = ImageDraw.Draw(row)
        d.text((cell * 3 + 30, 12), os.path.basename(it["out"]), fill=(0, 0, 0))
        for i, w in enumerate(res.get("warns", []) or ["ok"]):
            d.text((cell * 3 + 30, 34 + i * 18), ("WARN " if w != "ok" else "") + w, fill=(200, 30, 30) if w != "ok" else (20, 130, 60))
        if res.get("error"):
            d.text((cell * 3 + 30, 34), "ERROR " + res["error"][:60], fill=(200, 30, 30))
        rows.append(row)
    out = Image.new("RGB", (rows[0].width, sum(r.height for r in rows)), (255, 255, 255))
    y = 0
    for r in rows:
        out.paste(r, (0, y))
        y += r.height
    out.save(path)


if __name__ == "__main__":
    if sys.argv[1] == "--one":
        one(json.loads(sys.argv[2]))
        sys.exit(0)
    items = json.load(open(sys.argv[1], encoding="utf-8"))
    sheet_path = sys.argv[sys.argv.index("--sheet") + 1] if "--sheet" in sys.argv else None
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    if only:
        items = [it for it in items if any(o in it["out"] for o in only)]
    results = []
    for it in items:
        p = subprocess.run([sys.executable, os.path.abspath(__file__), "--one", json.dumps(it)],
                           capture_output=True, text=True)
        line = next((l for l in p.stdout.splitlines() if l.startswith("RESULT ")), None)
        res = json.loads(line[7:]) if line else {"out": it["out"], "warns": [], "error": (p.stderr or "нет ответа").strip().splitlines()[-1:][0] if p.stderr else "нет ответа"}
        results.append(res)
        status = "ERROR " + res["error"] if res.get("error") else ("WARN " + "; ".join(res["warns"]) if res["warns"] else "ok")
        print(f"{os.path.basename(it['out'])}: {status}", flush=True)
    if sheet_path:
        sheet(items, results, sheet_path)
        print("лист проверки:", sheet_path)
