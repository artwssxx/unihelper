# Объекты лендинга (рендер в Blender)

Лис из логотипа, монета UniCoin, кубок, письмо о зачислении и облака для главной — настоящие рендеры Cycles, на сайт идут WebP из `public/landing/`.
Материал один на всё: эмаль наших цветов (оранжевая, белая, тёмно-синяя) и золото; свет ночной — тёплый ключ, холодные контровые.

- `uh.py` — общие материалы, логотип в объёме (контуры из `components/brand/logoPaths.ts`), свет, камера, рендер.
- `scenes.py <fox|coin|cup|letter> <logo.json> <out.png> [samples] [size]` — объекты.
- `clouds3d.py <out.png> <seed> <w> <h> <samples> <back|front> [night|day]` — полоса облаков, бесшовная по горизонтали (для бесконечного дрейфа); `day` — дневные облака светлой темы.
- `scenes.py key` — золотой ключ с лисом для блока UniCoins.
- Зима и дневное небо: `scenes.py fox-winter` (в одном кадре с `fox`), `letter-gift` (в одном кадре с `letter`), `bauble-<orange|blue|white|gold>` (общий кадр 3:4 → 450×600), `balloon-<orange|blue>` (560×853, дневной свет), `plane` (600 px).
- `events.py <ticket|medal|calendar|megaphone|badge|portfolio> <logo.json> <out.png> [samples] [size]` — объекты страницы ивентов (билет с QR, медаль, календарь, мегафон, бейдж на ленте, папка портфолио со звездой); экспорт — в `public/landing/events/` с `sizes.json`.
- `logo_json.py` — слои логотипа в JSON, `export.py` — обрезка и WebP.

Качество: Cycles с адаптивной выборкой, шумодав OpenImageDenoise (точный, по альбедо и нормалям), подавление «светлячков» на золоте, кривые логотипа и фаски — повышенное разрешение (`uh.render`, `uh.curve_obj`). На сайте рендеры идут через `next/image` с `quality={90}` (`images.qualities` в `next.config.ts`), облака — CSS-фоном (на телефоне — версии `-m` шириной 1600).

```
python3 -m venv /tmp/bl && /tmp/bl/bin/pip install bpy==5.3.1
python3 brand/render/logo_json.py /tmp/logo.json
/tmp/bl/bin/python brand/render/scenes.py fox /tmp/logo.json /tmp/r/fox.png 256 2800          # так же fox-winter
/tmp/bl/bin/python brand/render/scenes.py coin /tmp/logo.json /tmp/r/coin.png 256 1800        # так же key, letter, letter-gift
/tmp/bl/bin/python brand/render/scenes.py bauble-orange /tmp/logo.json /tmp/r/bauble-orange.png 192 1000   # blue, white
/tmp/bl/bin/python brand/render/scenes.py balloon-orange /tmp/logo.json /tmp/r/balloon-orange.png 192 1200 # blue; plane — 1000
/tmp/bl/bin/python brand/render/clouds3d.py /tmp/r/cloud-back-night.png 3 2880 840 128 back night         # и day
/tmp/bl/bin/python brand/render/clouds3d.py /tmp/r/cloud-front-night.png 9 2880 624 128 front night       # и day
/tmp/bl/bin/python brand/render/events.py ticket /tmp/logo.json /tmp/r/ticket.png 192 1400       # так же medal, calendar, megaphone, badge, portfolio
python3 brand/render/export.py /tmp/r     # обрезка, пары лис/зимний лис и письмо/подарок — одним кадром; печатает размеры
```
После экспорта — обновить `width`/`height` у `<Image>` в `LandingV4.tsx` (и `W`/`H` в `components/winter/Baubles.tsx`), если размеры изменились.
