# Объекты UniHelper для сайта: лис (первый экран), монета UniCoin, кубок, письмо о зачислении с сургучной печатью.
# Запуск: bl/bin/python render/scenes.py <kind> <logo.json> <out.png> [samples] [size]
# kind: fox | coin | cup | letter | key — основные; fox-winter, letter-gift, bauble-<orange|blue|white|gold> — зимний слой;
# balloon-<orange|blue>, plane — дневное небо светлой темы (свет дневной).
import sys, os, math, json, bpy, bmesh
sys.path.insert(0, os.path.dirname(__file__))
import uh
from mathutils import Vector

kind, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 128
size = int(sys.argv[5]) if len(sys.argv) > 5 else 1200
layers = json.load(open(src))
sc = uh.reset(); M = uh.materials()


def spin(name, profile, material, segs=128):
    """Тело вращения из профиля [(радиус, высота)] вокруг Z."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in profile]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segs, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.data.materials.append(material)
    # Сглаживание одного уровня: при 2 уровнях и большем числе сегментов в центре торца (веер граней) видна рябь.
    for p in ob.data.polygons: p.use_smooth = True
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = sub.render_levels = 1
    return ob


def arc_tube(name, pts, radius, material):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 12; cu.resolution_u = 32; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 4
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob); ob.data.materials.append(material)
    return ob


def bevel(ob, w, segs=10):
    m = ob.modifiers.new('bevel', 'BEVEL'); m.width = w; m.segments = segs; m.limit_method = 'ANGLE'
    for p in ob.data.polygons: p.use_smooth = True
    return ob


root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root)

def snow_cap_path():
    # Сугроб на шапочке выпускника: вдоль задних рёбер доски (L→T→R в координатах логотипа 876×1000) — сверху бугры,
    # снизу неровный край со «сосульками»; к углам тоньше. Кисточка и пуговица остаются видны.
    L, T, R = (88, 470), (279, 320), (512, 350)
    pts = []
    for a, b, n in ((L, T, 34), (T, R, 40)):
        for i in range(n):
            t = i / n; pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    pts.append(R)
    N = len(pts); top = []; bot = []
    for i, (x, y) in enumerate(pts):
        u = i / (N - 1)
        j0, j1 = max(0, i - 1), min(N - 1, i + 1)
        dx, dy = pts[j1][0] - pts[j0][0], pts[j1][1] - pts[j0][1]; ln = math.hypot(dx, dy)
        nx, ny = dy / ln, -dx / ln  # наружу (вверх от доски)
        taper = math.sin(math.pi * u) ** .55
        bump = 5 + 9 * abs(math.sin(u * 23)) * taper
        top.append((x + nx * bump, y + ny * bump))
        depth = (8 + 40 * taper) + 7 * math.sin(u * 37) * taper
        if any(abs(u - c) < .018 for c in (.2, .47, .71, .86)): depth += 20 * taper
        bot.append((x - nx * depth, y - ny * depth))
    ring = top + bot[::-1]
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in ring) + ' Z'


def ear_snow_path(tip, axis, length):
    # снежок на кончике уха: капля вдоль ребра уха
    (x, y), (ax, ay) = tip, axis; ln = math.hypot(ax, ay); ax, ay = ax / ln, ay / ln; px, py = -ay, ax
    ring = []
    for i in range(28):
        a = i / 28 * math.tau
        r = length * (.5 + .5 * math.cos(a)); w = length * .32 * math.sin(a) * (1 + .25 * math.sin(a * 5))
        ring.append((x + ax * r + px * w, y + ay * r + py * w))
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in ring) + ' Z'


def day_lights():
    # дневной свет для светлой темы: тёплое солнце сверху-слева, голубое небо заполняет тени
    uh.area('sun', (-2.2, -2.4, 3.0), 420, (1, .95, .86), 2.2)
    uh.area('sky', (2.4, -1.6, 1.2), 160, (.72, .82, 1), 2.6)
    uh.area('bounce', (0, -2.0, -1.8), 60, (1, .97, .92), 3.0)
    world = bpy.data.worlds.new('day'); sc.world = world; world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.55, .68, .95, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .45


if kind == 'fox':
    lg = uh.logo(layers, M); lg.parent = root
    root.rotation_euler = (math.radians(90), 0, math.radians(22))
    cam = uh.camera(sc, (.25, -4.4, .2), (0, 0, .02), 85)

elif kind == 'fox-winter':
    lg = uh.logo(layers, M, rim=True); lg.parent = root
    snow = uh.mat('snow', '#f6f8ff', .62, coat=0., sss=.55)
    front = (.055 + .022) + .03
    parts = [uh.curve_obj('snowcap', snow_cap_path(), .018, .016, front, snow),
             uh.curve_obj('snowearL', ear_snow_path((4, 98), (1, .62), 62), .012, .012, front - .012, snow),
             uh.curve_obj('snowearR', ear_snow_path((488, 6), (-.12, 1), 60), .012, .012, front - .012, snow)]
    for p in parts: p.parent = lg
    root.rotation_euler = (math.radians(90), 0, math.radians(22))
    cam = uh.camera(sc, (.25, -4.4, .2), (0, 0, .02), 85)

elif kind == 'key':
    # золотой ключ с лисом в кольце — «монеты открывают Pro» (блок UniCoins на главной)
    bpy.ops.mesh.primitive_torus_add(major_radius=.3, minor_radius=.062, major_segments=128, minor_segments=32, location=(0, 0, .42), rotation=(math.radians(90), 0, 0))
    ring = bpy.context.active_object; ring.data.materials.append(M['gold']); ring.parent = root
    for p_ in ring.data.polygons: p_.use_smooth = True
    disc = spin('disc', [(0, -.02), (.25, -.02), (.255, 0), (.25, .02), (0, .02)], M['navy'], 96)
    disc.rotation_euler = (math.radians(90), 0, 0); disc.location = (0, 0, .42); disc.parent = root
    em = uh.logo(layers, M, scale=.4, body=.02, bev=.008, rim=False)
    em.rotation_euler = (math.radians(90), 0, 0); em.location = (.005, -.03, .43); em.parent = root
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=.05, depth=1.0, location=(0, 0, -.34)); sh = bpy.context.active_object
    bevel(sh, .012, 4); sh.data.materials.append(M['gold']); sh.parent = root
    for z in (.08, .02):
        bpy.ops.mesh.primitive_torus_add(major_radius=.062, minor_radius=.018, major_segments=64, minor_segments=16, location=(0, 0, z))
        c_ = bpy.context.active_object; c_.data.materials.append(M['gold']); c_.parent = root
        for p_ in c_.data.polygons: p_.use_smooth = True
    for (x, z, w, h) in ((.12, -.74, .17, .1), (.1, -.58, .12, .08), (.13, -.44, .18, .06)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, z)); tb = bpy.context.active_object; tb.scale = (w, .07, h)
        bevel(tb, .01, 3); tb.data.materials.append(M['gold']); tb.parent = root
    root.rotation_euler = (math.radians(4), math.radians(-32), math.radians(-14)); root.location.z = .1
    cam = uh.camera(sc, (0, -4.0, .3), (0, 0, 0), 70)

elif kind.startswith('bauble'):
    col = kind.split('-')[1]
    body_m = {'orange': M['orange'], 'blue': M['blue'], 'white': M['white'], 'gold': M['gold']}[col]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=160, ring_count=80, radius=.5); b = bpy.context.active_object
    for p in b.data.polygons: p.use_smooth = True
    b.data.materials.append(body_m); b.parent = root
    band_m = M['white'] if col == 'gold' else M['gold']
    for z, r in ((.0, .5), (.16, .474), (-.16, .474)):
        bpy.ops.mesh.primitive_torus_add(major_radius=r + .004, minor_radius=.012 if z == 0 else .007, major_segments=256, minor_segments=24, location=(0, 0, z))
        t = bpy.context.active_object; t.data.materials.append(band_m); t.parent = root
        for p in t.data.polygons: p.use_smooth = True
    cap = spin('cap', [(0, .44), (.12, .44), (.13, .47), (.12, .6), (0, .6)], M['goldsoft'], 64); cap.parent = root
    bpy.ops.mesh.primitive_torus_add(major_radius=.055, minor_radius=.012, location=(0, 0, .66), rotation=(math.radians(90), 0, 0))
    ring = bpy.context.active_object; ring.data.materials.append(M['gold']); ring.parent = root
    root.rotation_euler = (0, 0, math.radians(-18))
    cam = uh.camera(sc, (0, -3.6, .4), (0, 0, .1), 85)  # с запасом сверху: кольцо подвеса не упирается в край

elif kind.startswith('balloon'):
    col = M[kind.split('-')[1]]
    prof = [(.1, 0), (.16, .08), (.34, .3), (.52, .62), (.6, .88), (.6, 1.06), (.52, 1.24), (.34, 1.37), (0, 1.42)]
    env = spin('env', prof, M['white'], 24); env.parent = root
    env.data.materials.append(col)
    for f in env.data.polygons:
        a = math.atan2(f.center.y, f.center.x) % math.tau
        f.material_index = int(a / math.tau * 24) % 2
    env.modifiers['sub'].levels = env.modifiers['sub'].render_levels = 2
    wicker = uh.mat('wicker', '#9a6a3a', .7, coat=0.)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -.32)); bk = bpy.context.active_object; bk.scale = (.2, .2, .17); bevel(bk, .02, 4)
    bk.data.materials.append(wicker); bk.parent = root
    for sx in (1, -1):
        for sy in (1, -1):
            r = arc_tube('rope', [(sx * .09, sy * .09, -.24), (sx * .1, sy * .1, -.1), (sx * .1, sy * .1, .02)], .006, M['navy']); r.parent = root
    root.rotation_euler = (math.radians(6), 0, math.radians(14))
    cam = uh.camera(sc, (0, -4.6, .9), (0, 0, .55), 70)

elif kind == 'plane':
    me = bpy.data.meshes.new('plane'); bm = bmesh.new()
    V = [bm.verts.new(p) for p in [(0, .9, 0), (-.55, -.42, .07), (0, -.42, 0), (.55, -.42, .07), (0, -.42, -.16), (-.06, -.42, 0), (.06, -.42, 0)]]
    for f in [(0, 1, 5), (0, 6, 3), (0, 5, 4), (0, 4, 6)]: bm.faces.new([V[i] for i in f])
    bm.to_mesh(me); bm.free()
    pl = bpy.data.objects.new('plane', me); bpy.context.collection.objects.link(pl); pl.data.materials.append(M['paper'])
    sol = pl.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = .006; pl.parent = root
    root.rotation_euler = (math.radians(14), math.radians(-28), math.radians(-58))
    cam = uh.camera(sc, (0, -3.4, 1.1), (0, 0, 0), 70)

elif kind == 'coin':
    # UniCoin: светлое золото с поднятым ободком, насечкой по ребру и бусинами; поле — синий металл (как анодированный),
    # в центре — лис из логотипа золотым рельефом. Монета чуть наклонена — видно и лицо, и толщину.
    R, H, F = .5, .08, .405                       # радиус, толщина, радиус эмалевого поля
    top, field = H / 2, H / 2 - .014              # верх ободка и уровень поля
    gold = uh.mat('coin-gold', '#f6c35a', .12, metal=1., coat=0.)
    brushed = uh.mat('coin-gold-brushed', '#eeb44a', .24, metal=1., coat=0., aniso=.6)
    enamel = uh.mat('coin-field', '#16309a', .32, metal=1., coat=.35, coat_rough=.12)
    # Лис — в цветах металла: тело золото, грудка светлое матовое золото, шапочка и нос — тёмно-синий металл.
    MC = dict(M); MC.update({'orange': gold, 'white': uh.mat('coin-gold-pale', '#fbe3a6', .32, metal=1., coat=0.),
                             'navy': uh.mat('coin-cap', '#0c1748', .3, metal=1., coat=.3, coat_rough=.15), 'navy2': uh.mat('coin-cap2', '#13215e', .3, metal=1., coat=.3, coat_rough=.15),
                             'gold': brushed, 'ink': uh.mat('coin-ink', '#080f30', .35, metal=1., coat=.3, coat_rough=.15)})
    body = spin('coin', [(0, -top), (R - .014, -top), (R, -top + .014), (R, top - .014), (R - .014, top), (F + .03, top),
                         (F + .022, field + .004), (0, field + .004)], gold, 256)
    body.parent = root
    disc = spin('field', [(0, field), (F, field), (F, field + .007), (0, field + .007)], enamel, 256); disc.parent = root
    # бусины между ободком и полем
    for i in range(64):
        a = i / 64 * math.tau
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.0085, segments=16, ring_count=8, location=(math.cos(a) * (F + .013), math.sin(a) * (F + .013), field + .007))
        b = bpy.context.active_object; b.data.materials.append(gold); b.parent = root
        for pl in b.data.polygons: pl.use_smooth = True
    # насечка по ребру
    for i in range(180):
        a = i / 180 * math.tau
        bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * R, math.sin(a) * R, 0), rotation=(0, 0, a))
        k = bpy.context.active_object; k.scale = (.006, .0042, H - .03); k.data.materials.append(brushed); k.parent = root
    em = uh.logo(layers, MC, scale=.56, body=.022, bev=.009, rim=False, body_mat=gold)
    em.location = (.015, -.01, field + .007); em.parent = root
    root.rotation_euler = (math.radians(78), math.radians(-6), math.radians(-20))
    cam = uh.camera(sc, (0, -3.4, .32), (0, 0, 0), 85)
    # Софтбоксы видны только в отражениях: длинные блики делают золото светлым, а не бурым.
    uh.strip('sbTop', (-.4, -1.2, 2.2), (math.radians(-30), 0, math.radians(10)), (2.6, .5), 6.)
    uh.strip('sbLeft', (-2.2, -1.4, .4), (math.radians(80), 0, math.radians(-60)), (.5, 2.2), 4.5, (1, .95, .85))
    uh.strip('sbRight', (2.0, -1.0, .9), (math.radians(80), 0, math.radians(55)), (.4, 1.8), 3., (.75, .82, 1))

elif kind == 'cup':
    prof = [(0, 0), (.36, 0), (.37, .03), (.34, .07), (.24, .09), (.2, .12), (.07, .16), (.055, .3), (.07, .4), (.13, .44),
            (.3, .52), (.42, .66), (.47, .84), (.48, 1.0), (.455, 1.0), (.445, .85), (.4, .68), (.29, .56), (0, .54)]
    body = spin('cup', prof, M['gold']); body.parent = root
    base = spin('base', [(0, -.16), (.42, -.16), (.44, -.12), (.42, -.02), (.37, 0), (0, 0)], M['navy']); base.parent = root
    for side in (1, -1):
        h = arc_tube('handle', [(side * .44, 0, .9), (side * .72, 0, .92), (side * .74, 0, .62), (side * .5, 0, .5), (side * .4, 0, .56)], .03, M['gold']); h.parent = root
    em = uh.logo(layers, M, scale=.42, body=.03, bev=.01, rim=False)
    em.rotation_euler = (math.radians(90), 0, 0); em.location = (0, -.46, .78); em.parent = root
    root.rotation_euler = (0, 0, math.radians(-14)); root.location.z = -.5
    cam = uh.camera(sc, (0, -4.2, .55), (0, 0, 0.02), 70)

elif kind in ('letter', 'letter-gift'):
    # конверт закрыт клапаном, сверху выглядывает письмо с золотой полосой, на клапане — сургучная печать с золотым лисом
    bpy.ops.mesh.primitive_cube_add(size=1); env = bpy.context.active_object; env.scale = (1.1, .72, .02); bevel(env, .008, 4)
    env.data.materials.append(M['paper']); env.parent = root
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, .3, -.018)); card = bpy.context.active_object; card.scale = (.98, .66, .006); bevel(card, .003, 3)
    card.data.materials.append(M['paper']); card.parent = root
    for y, w in ((.56, .7), (.5, .46)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y, -.013)); band = bpy.context.active_object; band.scale = (w, .014, .002)
        band.data.materials.append(M['gold']); band.parent = root
    me = bpy.data.meshes.new('flap'); bm = bmesh.new()
    v = [bm.verts.new(p) for p in [(-.55, .36, .011), (.55, .36, .011), (0, -.1, .011)]]; bm.faces.new(v); bm.to_mesh(me); bm.free()
    flap = bpy.data.objects.new('flap', me); bpy.context.collection.objects.link(flap); flap.data.materials.append(M['paper'])
    sol = flap.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = .006; bevel(flap, .003, 3); flap.parent = root
    seal = spin('seal', [(0, 0), (.15, 0), (.17, .012), (.165, .03), (.14, .04), (0, .042)], M['wax'], 96); seal.location = (0, -.08, .016); seal.parent = root
    em = uh.logo(layers, M, scale=.2, body=.01, bev=.004, rim=False, only=[], body_mat=M['gold'])
    em.location = (.004, -.078, .06); em.parent = root
    if kind == 'letter-gift':
        satin = uh.mat('satin-blue', '#2f62e8', .22, coat=.4, coat_rough=.15, aniso=.6)
        for sc_, loc in (((.11, .74, .006), (0, 0, .03)), ((1.12, .11, .006), (0, -.08, .03))):
            bpy.ops.mesh.primitive_cube_add(size=1, location=loc); rb = bpy.context.active_object; rb.scale = sc_; bevel(rb, .002, 2)
            rb.data.materials.append(satin); rb.parent = root
        for side in (1, -1):
            loop = arc_tube('bow', [(0, -.08, .05), (side * .2, .02, .11), (side * .42, -.03, .08), (side * .38, -.2, .05), (side * .14, -.15, .06), (0, -.08, .05)], .028, satin); loop.parent = root
            tail = arc_tube('tail', [(0, -.1, .045), (side * .1, -.24, .038), (side * .2, -.34, .034)], .024, satin); tail.parent = root
        seal.location.z = .06; em.location.z = .104
    root.rotation_euler = (math.radians(58), math.radians(4), math.radians(-16))
    cam = uh.camera(sc, (0, -3.6, .9), (0, .02, .1), 70)

if kind.startswith('balloon') or kind == 'plane':
    day_lights()
else:
    uh.night_world(sc); uh.night_lights()
uh.render(sc, out, size, size, samples)
print('done', out)
