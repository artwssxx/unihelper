# Объекты лендинга (рендер в Blender)

Лис из логотипа, монета UniCoin, кубок, письмо о зачислении и облака для главной — настоящие рендеры Cycles, на сайт идут WebP из `public/landing/`.
Материал один на всё: эмаль наших цветов (оранжевая, белая, тёмно-синяя) и золото; свет ночной — тёплый ключ, холодные контровые.

- `uh.py` — общие материалы, логотип в объёме (контуры из `components/brand/logoPaths.ts`), свет, камера, рендер.
- `scenes.py <fox|coin|cup|letter> <logo.json> <out.png> [samples] [size]` — объекты.
- `clouds3d.py <out.png> <seed> <w> <h> <samples> <back|front> [night|day]` — полоса облаков, бесшовная по горизонтали (для бесконечного дрейфа); `day` — дневные облака светлой темы.
- `scenes.py key` — золотой ключ с лисом для блока UniCoins (рендер 1100, обрезка по объекту, `key.webp` 691×848).
- Зима и дневное небо: `scenes.py fox-winter` (рендерить 2300 и обрезать тем же кадром, что `fox.webp`: 526,477–1744,1885), `letter-gift` (кадр `letter.webp`), `bauble-<orange|blue|white|gold>` (общий кадр 3:4 → 300×400), `balloon-<orange|blue>` (420×640, дневной свет), `plane` (400 px).
- `logo_json.py` — слои логотипа в JSON, `export.py` — обрезка и WebP.

```
python3 -m venv /tmp/bl && /tmp/bl/bin/pip install bpy==5.3.1
python3 brand/render/logo_json.py /tmp/logo.json
/tmp/bl/bin/python brand/render/scenes.py fox /tmp/logo.json /tmp/r/fox.png 160 2300
/tmp/bl/bin/python brand/render/scenes.py coin /tmp/logo.json /tmp/r/coin.png 160 1100   # так же cup, letter
/tmp/bl/bin/python brand/render/clouds3d.py /tmp/r/cloud-back.png 3 2400 700 96 back
/tmp/bl/bin/python brand/render/clouds3d.py /tmp/r/cloud-front.png 9 2400 520 96 front
python3 brand/render/export.py /tmp/r
```
