# Рендеры (PNG с прозрачностью) → обрезка по объекту → WebP в public/landing.
# Запуск: python3 brand/render/export.py <папка с fox.png coin.png cup.png letter.png cloud-back.png cloud-front.png>
import sys
from PIL import Image
src = sys.argv[1].rstrip('/') + '/'
for k in ['fox', 'coin', 'cup', 'letter']:
    im = Image.open(src + k + '.png'); bb = im.getbbox(); pad = int(max(im.size) * .03)
    im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad))) \
      .save(f'public/landing/{k}.webp', 'WEBP', quality=86, method=4)
for k in ['cloud-back', 'cloud-front']:
    Image.open(src + k + '.png').save(f'public/landing/{k}.webp', 'WEBP', quality=82, method=4)
print('готово')
