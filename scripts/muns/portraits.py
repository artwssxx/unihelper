"""Портреты людей для uniMUNs (председатели, секретариат) — единый стандарт для карточек.

Из фото или постера организатора: убрать фон (rembg, модель людей), срезать белую обводку «как у наклейки»
(сужение маски + мягкий край), кадр — голова и плечи, квадрат 480×480 WebP с прозрачным фоном.
На сайте портрет стоит на круге цвета MUN (ChairCard в app/(muns)/muns/[id]/page.tsx).

Запуск (нужен `pip install "rembg[cpu]"`, запускать не из папки с посторонними .py):
  python3 scripts/muns/portraits.py manifest.json
manifest.json — список {"src": "постер.webp", "out": "public/muns/people/<mun>/<имя>.webp", "bottom": 0.78, "box": [x0, y0, x1, y1]}
box — где на постере фото (доли ширины и высоты), если оно в рамке; вырезается первым. По умолчанию весь постер.
model — модель rembg для трудных фото (крупный план, чужие руки и плечи в кадре): "birefnet-portrait"; по умолчанию u2net_human_seg.
bottom — доля высоты (после box), ниже которой текст/предметы (обрезается до выделения человека); по умолчанию 1.
"""
import json
import sys

from PIL import Image, ImageFilter
from rembg import new_session, remove

SIZE = 480


def clean_alpha(alpha: Image.Image, width: int) -> Image.Image:
    """Срезаем 0,6 % ширины по краю силуэта (белая обводка постеров) и смягчаем край."""
    k = max(3, round(width * 0.012) | 1)  # нечётный размер окна: 1024 px → 13 → срез ~6 px
    a = alpha.point(lambda v: 255 if v > 140 else 0).filter(ImageFilter.MinFilter(k))
    return a.filter(ImageFilter.GaussianBlur(max(1.0, width / 700)))


def portrait(src: str, out: str, bottom: float = 1.0, session=None, box_frac=None) -> None:
    im = Image.open(src).convert("RGB")
    if box_frac:
        w0, h0 = im.size
        im = im.crop((int(box_frac[0] * w0), int(box_frac[1] * h0), int(box_frac[2] * w0), int(box_frac[3] * h0)))
    W, H = im.size
    work = im.crop((0, 0, W, int(H * bottom)))
    cut = remove(work, session=session, post_process_mask=True)
    alpha = clean_alpha(cut.getchannel("A"), W)
    cut.putalpha(alpha)
    solid = alpha.point(lambda v: 255 if v > 128 else 0)
    box = solid.getbbox()
    if not box:
        raise SystemExit(f"не нашли человека: {src}")
    top = box[1]
    # Кадр «голова и плечи» одного масштаба у всех: сторона = 2,6 ширины головы (полоса сверху силуэта).
    band_h = max(8, int(H * 0.11))
    head = solid.crop((0, top, W, min(top + band_h, solid.height))).getbbox() or box
    head_w = max(head[2] - head[0], int(W * 0.12))
    side = int(min(W, H, max(W * 0.3, head_w * 2.6)))
    y0 = max(0, top - int(side * 0.06))
    # Низ кадра — по низу силуэта: плечи доходят до края круга, без «ступеньки» посередине.
    side = max(int(W * 0.3), min(side, box[3] - y0))
    cx = (head[0] + head[2]) // 2
    x0 = max(0, min(W - side, cx - side // 2))
    frame = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    frame.paste(cut.crop((x0, y0, x0 + side, min(cut.height, y0 + side))), (0, 0))
    frame.resize((SIZE, SIZE), Image.LANCZOS).save(out, "WEBP", quality=86, method=6)


if __name__ == "__main__":
    items = json.load(open(sys.argv[1], encoding="utf-8"))
    sessions = {}
    for it in items:
        model = it.get("model", "u2net_human_seg")
        sessions.setdefault(model, new_session(model))
        portrait(it["src"], it["out"], float(it.get("bottom", 1.0)), sessions[model], it.get("box"))
        print("ok", it["out"])
