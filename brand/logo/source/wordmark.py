# Надпись шрифтом сайта (Manrope 800) → контуры SVG с кернингом. Аргументы: woff2, текст, вес.
import sys, json, io
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import uharfbuzz as hb

src, text, wght = sys.argv[1], sys.argv[2], float(sys.argv[3])
f = TTFont(src)
inst = instantiateVariableFont(f, {"wght": wght})
buf = io.BytesIO(); inst.flavor = None; inst.save(buf); data = buf.getvalue()
face = hb.Face(data); font = hb.Font(face)
b = hb.Buffer(); b.add_str(text); b.guess_segment_properties()
hb.shape(font, b, {"kern": True, "liga": True})
gs = inst.getGlyphSet(); order = inst.getGlyphOrder()
upm = inst['head'].unitsPerEm
x = 0; parts = []
for info, pos in zip(b.glyph_infos, b.glyph_positions):
    name = order[info.codepoint]
    pen = SVGPathPen(gs)
    # шрифт: y вверх → SVG: y вниз; базовая линия на y=0
    tp = TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, -pos.y_offset))
    gs[name].draw(tp)
    parts.append({"char": text[info.cluster], "d": pen.getCommands(), "x": x})
    x += pos.x_advance
os2 = inst['OS/2']
print(json.dumps({"upm": upm, "advance": x, "capHeight": getattr(os2, "sCapHeight", 0), "xHeight": getattr(os2, "sxHeight", 0), "glyphs": parts}))
