# Рендеры (PNG с прозрачностью) → обрезка → WebP в public/landing (качество 90, без заметного сжатия на эмали и золоте).
# Запуск из корня репозитория: python3 brand/render/export.py <папка с рендерами>
# Ожидаемые файлы (что есть — то и экспортируется): fox, fox-winter, coin, key, letter, letter-gift, bauble-<цвет>,
# balloon-<цвет>, plane, cloud-<back|front>-<night|day> (+ версии -m шириной 1600 для телефонов);
# объекты страницы ивентов: ticket, medal, calendar, megaphone, badge, portfolio → public/landing/events/ (+ sizes.json).
# Пары «обычный / зимний» (лис, письмо) режутся одним кадром — зимний вариант подменяет обычный без сдвига.
import os
import sys
from PIL import Image

src = sys.argv[1].rstrip('/') + '/'
P = 'public/landing/'
sizes = {}


def has(k):
    return os.path.exists(src + k + '.png')


def load(k):
    return Image.open(src + k + '.png')


def union(ims, pad):
    bbs = [im.getbbox() for im in ims]
    return (min(b[0] for b in bbs) - pad, min(b[1] for b in bbs) - pad, max(b[2] for b in bbs) + pad, max(b[3] for b in bbs) + pad)


def save(im, name, q=90):
    im.save(P + name + '.webp', 'WEBP', quality=q, method=6)
    sizes[name] = im.size


def aspect_box(b, ratio, top=False):
    """Расширяет рамку до нужного соотношения ширина/высота (по центру; top — верх на месте)."""
    w, h = b[2] - b[0], b[3] - b[1]
    if w / h < ratio:
        nw = round(h * ratio); cx = (b[0] + b[2]) / 2
        return (round(cx - nw / 2), b[1], round(cx - nw / 2) + nw, b[3])
    nh = round(w / ratio); cy = (b[1] + b[3]) / 2
    y0 = b[1] if top else round(cy - nh / 2)
    return (b[0], y0, b[2], y0 + nh)


for a, b in (('fox', 'fox-winter'), ('letter', 'letter-gift')):
    ims = {k: load(k) for k in (a, b) if has(k)}
    if not ims:
        continue
    w = next(iter(ims.values())).width
    box = union(list(ims.values()), round(w * (0.0175 if a == 'fox' else 0.03)))
    for k, im in ims.items():
        save(im.crop(box), k)

for k in ('coin', 'key'):
    if has(k):
        im = load(k); save(im.crop(union([im], round(im.width * 0.03))), k)

baubles = {c: load('bauble-' + c) for c in ('orange', 'blue', 'white', 'gold') if has('bauble-' + c)}
if baubles:
    box = aspect_box(union(list(baubles.values()), 6), 3 / 4, top=True)
    for c, im in baubles.items():
        save(im.crop(box).resize((450, 600), Image.LANCZOS), 'bauble-' + c)

balloons = {c: load('balloon-' + c) for c in ('orange', 'blue') if has('balloon-' + c)}
if balloons:
    box = aspect_box(union(list(balloons.values()), 10), 420 / 640)
    for c, im in balloons.items():
        save(im.crop(box).resize((560, 853), Image.LANCZOS), 'balloon-' + c)

if has('plane'):
    im = load('plane'); box = aspect_box(union([im], 12), 400 / 260)
    c = im.crop(box); save(c.resize((600, round(600 * c.height / c.width)), Image.LANCZOS), 'plane')

for layer in ('back', 'front'):
    for t, suffix in (('night', ''), ('day', '-day')):
        k = f'cloud-{layer}-{t}'
        if has(k):
            im = load(k)
            save(im, f'cloud-{layer}{suffix}', q=86)
            # облегчённая версия для телефонов (подставляется в globals.css при ширине ≤ 860 px)
            save(im.resize((1600, round(1600 * im.height / im.width)), Image.LANCZOS), f'cloud-{layer}{suffix}-m', q=86)

# Объекты страницы ивентов (brand/render/events.py) → public/landing/events/, блога, курсов и команды (editorial.py) → public/landing/editorial/,
# у каждой папки sizes.json для width/height в <Image>.
import json
for folder, names in (('events', ('ticket', 'medal', 'calendar', 'megaphone', 'badge', 'portfolio')), ('editorial', ('book', 'scroll', 'pencil', 'pen', 'compass', 'paper', 'puzzle', 'backpack', 'triangle', 'magnifier', 'headphones', 'bulb'))):
  ev_sizes = {}
  for k in names:
    if has(k):
        os.makedirs(P + folder, exist_ok=True)
        im = load(k); c = im.crop(union([im], round(im.width * 0.03)))
        if c.width > 900:
            c = c.resize((900, round(900 * c.height / c.width)), Image.LANCZOS)
        c.save(P + folder + '/' + k + '.webp', 'WEBP', quality=90, method=6)
        ev_sizes[k] = {'width': c.width, 'height': c.height}
        sizes[folder + '/' + k] = c.size
  if ev_sizes:
    prev = {}
    if os.path.exists(P + folder + '/sizes.json'):
        prev = json.load(open(P + folder + '/sizes.json'))
    json.dump({**prev, **ev_sizes}, open(P + folder + '/sizes.json', 'w'), indent=2)

for k, v in sizes.items():
    print(f'{k}: {v[0]}×{v[1]}')
