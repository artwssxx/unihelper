# Объекты страницы ивентов (/events-info): билет с QR, медаль, календарь, мегафон, бейдж участника, папка портфолио.
# Тот же материал и свет, что у объектов главной (uh.py): эмаль наших цветов и золото, ночной свет.
# Запуск: /tmp/bl/bin/python brand/render/events.py <ticket|medal|calendar|megaphone|badge|portfolio> <logo.json> <out.png> [samples] [size]
import sys, os, math, json, random, bpy, bmesh
sys.path.insert(0, os.path.dirname(__file__))
import uh

kind, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 128
size = int(sys.argv[5]) if len(sys.argv) > 5 else 1200
layers = json.load(open(src))
sc = uh.reset(); M = uh.materials()
M['paper2'] = uh.mat('paper-cool', '#e9edf7', .55, coat=.1, sss=.1)
M['sky'] = uh.mat('enamel-sky', '#8fa8ff', .3, sss=.1)


def spin(name, profile, material, segs=128, levels=1):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in profile]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segs, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.data.materials.append(material)
    for p in ob.data.polygons: p.use_smooth = True
    if levels:
        sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = sub.render_levels = levels
    return ob


def tube(name, pts, radius, material):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 12; cu.resolution_u = 32; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob); ob.data.materials.append(material)
    return ob


def bevel(ob, w, segs=8):
    m = ob.modifiers.new('bevel', 'BEVEL'); m.width = w; m.segments = segs; m.limit_method = 'ANGLE'
    for p in ob.data.polygons: p.use_smooth = True
    return ob


def box(name, loc, scale, material, bev=.01, segs=6, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.active_object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev: bevel(o, bev, segs)
    o.data.materials.append(material)
    if parent: o.parent = parent
    return o


def cyl(name, loc, r, depth, material, rot=(0, 0, 0), verts=96, bev=0., parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot); o = bpy.context.active_object; o.name = name
    if bev: bevel(o, bev, 6)
    else:
        for p in o.data.polygons: p.use_smooth = False
    o.data.materials.append(material)
    if parent: o.parent = parent
    return o


def torus(name, loc, R, r, material, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=128, minor_segments=24, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    for p in o.data.polygons: p.use_smooth = True
    o.data.materials.append(material)
    if parent: o.parent = parent
    return o


def cut(target, cutter):
    m = target.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cutter; m.solver = 'EXACT'
    # модификатор фаски должен идти после выреза
    if 'bevel' in target.modifiers:
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.modifier_move_to_index(modifier='cut', index=0)
    cutter.hide_render = True; cutter.hide_viewport = True


def qr(parent, cx, cy, z, size, n=21, dark=None, light=None, seed=7):
    """Узнаваемый QR: три «глаза» по углам и случайные модули — как настоящий, но не читается (это иллюстрация)."""
    dark = dark or M['navy2']; light = light or M['white']
    box('qr-bg', (cx, cy, z), (size * 1.16, size * 1.16, .006), light, .003, 3, parent)
    cell = size / n; rnd = random.Random(seed)
    def mod(i, j):
        x = cx - size / 2 + (i + .5) * cell; y = cy + size / 2 - (j + .5) * cell
        box('m', (x, y, z + .005), (cell * .94, cell * .94, .005), dark, 0, 0, parent)
    def eye(i0, j0):
        for i in range(7):
            for j in range(7):
                ring = i in (0, 6) or j in (0, 6); core = 2 <= i <= 4 and 2 <= j <= 4
                if ring or core: mod(i0 + i, j0 + j)
    for (i0, j0) in ((0, 0), (n - 7, 0), (0, n - 7)): eye(i0, j0)
    for i in range(n):
        for j in range(n):
            if (i < 8 and j < 8) or (i >= n - 8 and j < 8) or (i < 8 and j >= n - 8): continue
            if rnd.random() < .5: mod(i, j)


def star_mesh(name, R, r, depth, material, parent=None, points=5):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = []
    for k in range(points * 2):
        a = math.pi / 2 + k * math.pi / points; rad = R if k % 2 == 0 else r
        vs.append(bm.verts.new((math.cos(a) * rad, math.sin(a) * rad, 0)))
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += depth
    bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.data.materials.append(material)
    bevel(o, depth * .35, 6)
    if parent: o.parent = parent
    return o


root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root)
cam = None

if kind == 'ticket':
    # Билет на ивент: белая эмаль, синий корешок с QR, золотая перфорация и полосы-строки, лис-эмблема.
    main = box('main', (-.2, 0, 0), (1.2, .62, .045), M['white'], .014, 8, root)
    stub = box('stub', (.62, 0, 0), (.44, .62, .045), M['navy'], .014, 8, root)
    for k in range(9):
        y = -.24 + k * .06
        cyl('perf', (.4, y, .024), .009, .006, M['gold'], verts=24, parent=root)
    box('band', (-.2, .23, .026), (1.1, .05, .006), M['orange'], .004, 3, root)
    for (x, y, w) in ((-.42, .08, .56), (-.5, -.02, .4), (-.52, -.12, .36)):
        box('line', (x, y, .026), (w, .022, .005), M['gold'], .003, 2, root)
    em = uh.logo(layers, M, scale=.28, body=.018, bev=.007, rim=False); em.location = (.05, -.12, .028); em.parent = root
    qr(root, .62, -.03, .026, .3, seed=11)
    box('stubline', (.62, .2, .026), (.26, .018, .005), M['gold'], .003, 2, root)
    root.rotation_euler = (math.radians(54), math.radians(-10), math.radians(-24))
    cam = uh.camera(sc, (0, -3.6, .9), (.02, 0, .05), 62)

elif kind == 'medal':
    # Медаль олимпиады: золотой диск с рантом, синий центр с лисом, лента оранжево-синяя под золотой планкой.
    disc = cyl('disc', (0, 0, 0), .42, .06, M['gold'], rot=(math.radians(90), 0, 0), verts=192, bev=.014, parent=root)
    torus('rim', (0, -.032, 0), .38, .018, M['gold'], rot=(math.radians(90), 0, 0), parent=root)
    cyl('inner', (0, -.03, 0), .33, .012, M['navy'], rot=(math.radians(90), 0, 0), verts=192, bev=.004, parent=root)
    em = uh.logo(layers, M, scale=.5, body=.02, bev=.008, rim=False); em.rotation_euler = (math.radians(90), 0, 0); em.location = (.01, -.05, .0); em.parent = root
    torus('loop', (0, 0, .47), .06, .014, M['gold'], rot=(0, math.radians(90), 0), parent=root)
    # Лента — короткая «галочка» от кольца вверх и золотая планка сверху: медаль цельная, лента нигде не обрезана
    # (раньше концы ленты уходили за край кадра, и на странице медаль «висела ни на чём»).
    for side, col in ((1, M['orange']), (-1, M['navy'])):
        rb = box('ribbon', (side * .15, .03, .8), (.2, .02, .7), col, .006, 4, root)
        rb.rotation_euler = (0, math.radians(side * 16), 0)
        st = box('stripe', (side * .15, .018, .8), (.05, .012, .7), M['gold'] if col == M['navy'] else M['white'], .003, 2, root)
        st.rotation_euler = (0, math.radians(side * 16), 0)
    box('bar', (0, .02, 1.16), (.9, .08, .11), M['gold'], .035, 8, root)
    box('bar-line', (0, -.022, 1.16), (.72, .006, .022), M['navy'], .004, 3, root)
    root.rotation_euler = (0, 0, math.radians(-16)); root.location.z = -.25
    cam = uh.camera(sc, (0, -4.2, .35), (0, 0, .12), 70)

elif kind == 'calendar':
    # Календарь: синяя шапка с золотыми кольцами, бумажный лист с днями, один день отмечен оранжевым кружком с галочкой.
    page = box('page', (0, 0, 0), (1.0, .9, .05), M['paper2'], .02, 8, root)
    box('head', (0, .38, .03), (1.0, .26, .04), M['navy'], .015, 6, root)
    for x in (-.3, .3):
        torus('ring', (x, .5, .06), .07, .018, M['gold'], rot=(0, math.radians(90), 0), parent=root)
    for i in range(7):
        for j in range(4):
            x = -.39 + i * .13; y = .12 - j * .13
            hit = (i, j) == (4, 1)
            if hit:
                cyl('hit', (x, y, .033), .055, .02, M['orange'], verts=64, bev=.006, parent=root)
                tube('check', [(x - .028, y, .05), (x - .008, y - .022, .05), (x + .03, y + .024, .05)], .008, M['white']).parent = root
            else:
                box('day', (x, y, .03), (.07, .07, .008), M['navy'] if j == 0 and i in (5, 6) else M['sky'], .006, 3, root)
    root.rotation_euler = (math.radians(68), math.radians(4), math.radians(16))
    cam = uh.camera(sc, (0, -3.6, .7), (0, 0, .06), 62)

elif kind == 'megaphone':
    # Мегафон: оранжевый раструб с золотым краем, синий корпус и ручка, золотые волны звука.
    horn = spin('horn', [(.1, 0), (.12, .05), (.2, .3), (.34, .6), (.42, .74), (.43, .76), (.4, .76), (.33, .62), (.19, .32), (.1, .06), (.08, .0)], M['orange'], 128)
    horn.parent = root
    torus('lip', (0, 0, .76), .415, .022, M['gold'], parent=root)
    body = spin('body', [(0, -.34), (.1, -.34), (.12, -.32), (.12, 0), (.1, .02), (0, .02)], M['navy'], 96); body.parent = root
    torus('collar', (0, 0, .0), .118, .016, M['gold'], parent=root)
    hd = box('handle', (0, -.16, -.3), (.08, .18, .1), M['navy2'], .03, 8, root); hd.rotation_euler = (math.radians(-12), 0, 0)
    box('trigger', (0, -.09, -.22), (.04, .06, .04), M['gold'], .012, 4, root)
    # волны звука — дуги вокруг оси раструба, расходятся от его края
    for k, R in enumerate((1.0, 1.2, 1.4)):
        a0 = math.radians(24 - k * 3); pts = []
        for t in range(11):
            a = -a0 + 2 * a0 * t / 10
            pts.append((math.sin(a) * R, 0, math.cos(a) * R - .05))
        tube('wave', pts, .02 - k * .002, M['gold']).parent = root
    root.rotation_euler = (math.radians(-10), math.radians(58), math.radians(-24)); root.location = (-.42, 0, -.18)
    cam = uh.camera(sc, (0, -4.6, .5), (0, 0, .05), 58)

elif kind == 'badge':
    # Бейдж участника на ленте: белая карточка с синей шапкой, лис, QR для отметки на входе, золотой зажим, синяя лента.
    card = box('card', (0, 0, 0), (.66, .04, .92), M['white'], .03, 8, root)
    box('head', (0, -.022, .3), (.66, .01, .3), M['navy'], .008, 4, root)
    em = uh.logo(layers, M, scale=.24, body=.016, bev=.006, rim=False); em.rotation_euler = (math.radians(90), 0, 0); em.location = (0, -.04, .3); em.parent = root
    for (z, w) in ((.06, .4), (-.01, .28)):
        box('name', (0, -.025, z), (w, .008, .03), M['navy'] if z > 0 else M['gold'], .004, 2, root)
    qr_root = bpy.data.objects.new('qr', None); bpy.context.collection.objects.link(qr_root); qr_root.parent = root
    qr(qr_root, 0, 0, 0, .3, seed=23)
    qr_root.rotation_euler = (math.radians(90), 0, 0); qr_root.location = (0, -.026, -.24)
    cyl('slot', (0, -.02, .43), .05, .05, M['ink'], rot=(math.radians(90), 0, 0), verts=48, parent=root)
    clip = box('clip', (0, -.01, .52), (.1, .05, .1), M['gold'], .02, 6, root)
    torus('clipring', (0, -.01, .6), .05, .012, M['gold'], rot=(math.radians(90), 0, 0), parent=root)
    tube('strapL', [(0, -.01, .64), (-.1, .0, .9), (-.22, .02, 1.3), (-.3, .03, 1.7)], .036, M['blue']).parent = root
    tube('strapR', [(0, -.01, .64), (.1, .0, .9), (.22, .02, 1.3), (.3, .03, 1.7)], .036, M['blue']).parent = root
    root.rotation_euler = (math.radians(4), 0, math.radians(-14)); root.location.z = -.35
    cam = uh.camera(sc, (0, -4.6, .4), (0, 0, .15), 62)

elif kind == 'portfolio':
    # Портфолио: синяя папка, из неё выглядывают листы (участие подтверждено), спереди — золотая звезда.
    box('back', (0, .02, 0), (1.06, .04, .78), M['navy2'], .02, 6, root)
    box('tab', (-.26, .02, .43), (.36, .04, .12), M['navy2'], .02, 6, root)
    for k, (dx, dz, rot, mat_) in enumerate(((-.06, .1, -4, M['paper']), (.05, .14, 3, M['paper2']), (.0, .18, -1, M['paper']))):
        sh = box('sheet', (dx, -.01 - k * .006, dz), (.9, .006, .7), mat_, .003, 2, root); sh.rotation_euler = (0, math.radians(rot), 0)
    for k in range(3):
        box('txt', (-.16, -.03, .44 - k * .06), (.5 - k * .1, .004, .02), M['navy'] if k == 0 else M['sky'], .002, 2, root)
    front = box('front', (0, -.05, -.07), (1.06, .04, .64), M['navy'], .02, 6, root); front.rotation_euler = (math.radians(-8), 0, 0)
    box('edge', (0, -.07, .25), (1.0, .01, .02), M['gold'], .004, 2, root)
    st = star_mesh('star', .18, .075, .04, M['gold'], root); st.rotation_euler = (math.radians(90 - 8), 0, 0); st.location = (.22, -.1, -.08)
    cyl('seal', (.22, -.075, -.08), .24, .012, M['orange'], rot=(math.radians(90 - 8), 0, 0), verts=96, bev=.004, parent=root)
    root.rotation_euler = (0, 0, math.radians(-20))
    cam = uh.camera(sc, (0, -4.0, .55), (0, 0, .08), 62)

else:
    raise SystemExit('unknown kind ' + kind)

uh.night_world(sc); uh.night_lights()
uh.render(sc, out, size, size, samples)
print('done', out)
