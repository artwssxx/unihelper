# Логотип UniHelper

## Основной логотип — лис в шапочке выпускника (профиль)

Логотип команды (исходник — `source/fox-logo.webp`), переведён в вектор по слоям цвета. Надпись — «uni» оранжевым лиса + «Helper» тёмно-синим (на тёмном фоне — белым), шрифт сайта Manrope 800 в контурах. Превью — `logo-preview.png`.

| Файл | Что это |
|---|---|
| `unihelper-logo` | знак: лис в шапочке; внутри ушей прозрачно — на светлом фоне уши светлые, на тёмном тёмные |
| `unihelper-logo-horizontal` / `-dark` | знак + надпись (`-dark` — «Helper» белым, для тёмного фона) |
| `png/unihelper-logo-horizontal-navy.png` | то же на тёмно-синем фоне `#14214D`, как в исходнике |
| `unihelper-logo-tile` | иконка: лис на тёмно-синем скруглённом квадрате (PWA, приложения) |
| `png/unihelper-avatar-telegram.png` | аватар 640×640 для бота и канала (лис целиком внутри круга) |

Цвета: лис `#FF7B1A`, белая грива `#F4F5FC`, шапочка `#111C45` / тень `#090E25` / кант `#B8C6E1`, нос и глаз `#060817`, фон тёмных вариантов `#14214D`, «Helper» на светлом `#111834`. На сайте — токены `--lg-*` в `app/globals.css`, знак — `components/brand/LogoMark.tsx`, надпись — `components/brand/Wordmark.tsx`.

Пересборка:
1. `python3 brand/logo/source/trace_logo.py brand/logo/source/fox-logo.webp brand/logo/source/fox.svg 0.5` (нужны `potracer`, `scipy`, `numpy`, `Pillow`) — вектор знака;
2. надпись в контурах — `python3 brand/logo/source/wordmark.py <Manrope woff2> uniHelper 800 > brand/logo/source/wordmark-uni.json` (`fonttools`, `uharfbuzz`, `brotli`);
3. `node brand/logo/source/logo.mjs` — `components/brand/logoPaths.ts`, файлы `svg/` и `png/`, иконки сайта (`app/icon.svg`, `app/apple-icon.png`, `app/favicon.ico`) и превью ссылок (`app/opengraph-image.png`).

## Маскот Юни (прежний знак)

Ниже — лиса-маскот Юни: на сайте это персонаж (AI Advisor, лендинг, 404), а не логотип.

Лиса-выпускница в стиле сайта: плоские формы, цвета из токенов `app/globals.css`, надпись — шрифт сайта Manrope 800 (переведён в контуры, шрифт для показа не нужен).
Эта папка не попадает в `public/` и в сборку.

Превью всех вариантов — `preview.png`.

## Варианты

| Файл | Что это | Где использовать |
|---|---|---|
| `unihelper-mascot` | маскот с кубиками-гербами, без надписи | лендинг, презентации, стикеры |
| `unihelper-mascot-dark` | то же для тёмного фона | тёмные слайды, тёмная тема |
| `unihelper-mascot-wordmark` | маскот + надпись (Helper синим) | обложки, презентации |
| `unihelper-mascot-wordmark-orange` | маскот + надпись (Helper оранжевым) | соцсети, мерч |
| `unihelper-mascot-wordmark-dark` | маскот + надпись для тёмного фона | тёмные слайды |
| `unihelper-mark` / `-dark` | знак: голова лисы в шапочке, без надписи | аватар, фавикон, водяной знак |
| `unihelper-horizontal` / `-dark` | знак + надпись в строку | шапка сайта, документы, письма |
| `unihelper-wordmark` / `-dark` | только надпись | где знак уже есть рядом |
| `unihelper-icon-gradient` / `-light` / `-dark` | иконка приложения (скруглённый квадрат) | PWA, App Store, мини-апп |
| `unihelper-avatar-round` | круглый аватар на градиенте | Telegram-бот и канал, соцсети |

`svg/` — вектор (основной формат), `png/` — растр с прозрачным фоном (маскот 2000 px, знак и иконки 1024 px, горизонтальный 1853 px).
Варианты `-dark` — с прозрачным фоном, светлой надписью и более светлой шапочкой: кладите их на тёмный фон (`#111834`).

## Цвета

| Роль | HEX |
|---|---|
| Uni, тёмный фон | `#111834` |
| Helper, градиент | `#2f62e8` → `#4b4ddb` |
| Лиса / оранжевый акцент | `#ee7f4f`, тень `#d9612e` |
| Светлые части | `#fff4ea` |

## Правила

- Не растягивать непропорционально, не менять цвета лисы, не добавлять обводки и тени.
- Вокруг знака — свободное поле не меньше высоты уха лисы.
- Меньше 32 px — только `unihelper-icon-*` или `unihelper-mark`; надпись не уменьшать ниже 14 px по высоте букв.
- Кубики со щитами — обобщённые «гербы» вузов (книга, корона, кленовый лист, шевроны, Y), а не точные эмблемы.

## Пересборка

`source/` — скрипты, из которых собраны файлы (меняйте их, а не SVG руками):

- `wordmark.py <manrope.woff2> UniHelper 800 > wordmark.json` — контуры надписи (fontTools + uharfbuzz);
- `node build.mjs <папка с wordmark.json и y.json> <папка вывода>` — все SVG;
- `node render.mjs <svg> <png> <масштаб>` — PNG (Playwright);
- `node sheet.mjs <папка svg> <png> 2` — лист превью.
