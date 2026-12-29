# Объекты блога, курсов и страницы команды: свои, не повторяют главную.
# Блог: book (журнал/обложка блога), scroll (Гранты), pencil (Тесты), pen (Эссе), compass (Стратегия), paper (Новости UniHelper).
# Курсы: backpack (первый экран), triangle (SAT Math), magnifier (SAT Reading & Writing), headphones (IELTS), bulb (Эссе и гранты).
# Команда: puzzle — три сцепленных кусочка пазла наших цветов.
# Материал и свет — как у остальных объектов (uh.py). Экспорт — brand/render/export.py → public/landing/editorial/.
# Запуск: /tmp/bl/bin/python brand/render/editorial.py <kind> <logo.json> <out.png> [samples] [size]
import sys, os, math, json, bpy, bmesh
sys.path.insert(0, os.path.dirname(__file__))
import uh

kind, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 128
size = int(sys.argv[5]) if len(sys.argv) > 5 else 1200
layers = json.load(open(src))
sc = uh.reset(); M = uh.materials()
M['paper2'] = uh.mat('paper-cool', '#e9edf7', .55, coat=.1, sss=.1)
M['sky'] = uh.mat('enamel-sky', '#8fa8ff', .3, sss=.1)
M['wood'] = uh.mat('wood', '#c98a4b', .5, coat=.2)
M['graphite'] = uh.mat('graphite', '#2b2d33', .35, metal=.3, coat=0.)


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


def tube(name, pts, radius, material, order=4):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 12; cu.resolution_u = 32; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = min(order, len(pts))
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob); ob.data.materials.append(material)
    return ob


def bevel(ob, w, segs=8):
    m = ob.modifiers.new('bevel', 'BEVEL'); m.width = w; m.segments = segs; m.limit_method = 'ANGLE'
    for p in ob.data.polygons: p.use_smooth = True
    return ob


def box(name, loc, scale, material, bev=.01, segs=6, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.active_object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev: bevel(o, bev, segs)
    o.data.materials.append(material)
    if parent: o.parent = parent
    return o


def cyl(name, loc, r, depth, material, rot=(0, 0, 0), verts=96, bev=0., parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot); o = bpy.context.active_object; o.name = name
    if bev: bevel(o, bev, 6)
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


def curved_sheet(name, w, h, bend, material, thickness=.006, parent=None, segs=24):
    """Лист, изогнутый по ширине (страница книги, свиток)."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    rows = []
    for i in range(segs + 1):
        u = i / segs; x = (u - .5) * w; z = bend * math.sin(u * math.pi)
        rows.append((bm.verts.new((x, -h / 2, z)), bm.verts.new((x, h / 2, z))))
    for i in range(segs):
        bm.faces.new([rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]])
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.data.materials.append(material)
    sol = o.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = thickness
    for p in o.data.polygons: p.use_smooth = True
    if parent: o.parent = parent
    return o


def lines(parent, x0, y0, z, widths, gap, mat_, h=.014):
    for k, w in enumerate(widths):
        box('line', (x0 + w / 2, y0 - k * gap, z), (w, h, .003), mat_, .002, 2, parent)


def puzzle_piece(name, material, tabs, parent=None, s=.5, depth=.09):
    """Кусочек пазла: квадрат с «ушками» (tabs: справа, сверху, слева, снизу: 1 — выступ, -1 — выемка, 0 — ровно)."""
    pts = []
    def edge(ax, ay, bx, by, t):
        # от (ax,ay) к (bx,by) с полукруглым ушком посередине наружу (нормаль влево от направления движения)
        n = 18
        dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy); ux, uy = dx / L, dy / L; nx, ny = uy, -ux
        for i in range(n):
            u = i / n
            px, py = ax + dx * u, ay + dy * u
            if t and .32 < u < .68:
                a = (u - .32) / .36 * math.pi
                bump = math.sin(a) * .2 * s * t
                neck = math.sin(a) ** .5 * .02 * s
                px += nx * bump - ux * neck * math.cos(a) * 0
                py += ny * bump
            pts.append((px, py))
    h = s / 2
    corners = [(h, -h), (h, h), (-h, h), (-h, -h)]
    order = [(corners[0], corners[1], tabs[0]), (corners[1], corners[2], tabs[1]), (corners[2], corners[3], tabs[2]), (corners[3], corners[0], tabs[3])]
    for (a, b, t) in order: edge(a[0], a[1], b[0], b[1], t)
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0)) for x, y in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += depth
    bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.data.materials.append(material)
    bevel(o, depth * .3, 6)
    if parent: o.parent = parent
    return o


root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root)

if kind == 'book':
    # Раскрытая книга-журнал: синий переплёт, страницы-дуги, оранжевая ленточка-закладка, строки золотом, лис на странице.
    box('coverL', (-.47, 0, -.03), (.94, 1.24, .03), M['navy'], .012, 6, root, rot=(0, math.radians(-6), 0))
    box('coverR', (.47, 0, -.03), (.94, 1.24, .03), M['navy'], .012, 6, root, rot=(0, math.radians(6), 0))
    for k in range(5):
        l = curved_sheet('pageL', .9, 1.18, .05 + k * .012, M['paper'] if k % 2 else M['paper2'], parent=root); l.location = (-.46, 0, .0 + k * .008); l.rotation_euler = (0, math.radians(-6 + k * .6), 0)
        r = curved_sheet('pageR', .9, 1.18, .05 + k * .012, M['paper'] if k % 2 else M['paper2'], parent=root); r.location = (.46, 0, .0 + k * .008); r.rotation_euler = (0, math.radians(6 - k * .6), 0)
    z = .15
    box('title', (-.48, .44, z), (.62, .06, .006), M['orange'], .003, 2, root)
    lines(root, -.8, .3, z, [.62, .54, .6, .46, .58, .52, .34], .09, M['navy'], .02)
    em = uh.logo(layers, M, scale=.36, body=.018, bev=.007, rim=False); em.location = (.46, .3, z + .01); em.parent = root
    lines(root, .16, -.12, z, [.6, .52, .58, .4], .09, M['sky'], .02)
    tube('ribbon', [(.06, .6, z + .02), (.1, .2, z + .02), (.16, -.3, z + .015), (.22, -.6, z), (.26, -.86, .02)], .02, M['orange']).parent = root
    root.rotation_euler = (math.radians(58), 0, math.radians(-12))
    uh.camera(sc, (0, -3.8, 1.0), (0, 0, .02), 58)

elif kind == 'scroll':
    # Гранты: свиток-диплом, перевязанный лентой, с золотой печатью.
    body = spin('roll', [(0, -.7), (.16, -.7), (.17, -.68), (.17, .68), (.16, .7), (0, .7)], M['paper'], 96); body.rotation_euler = (0, math.radians(90), 0); body.parent = root
    for x in (-.71, .71):
        cyl('cap', (x, 0, 0), .2, .05, M['navy'], rot=(0, math.radians(90), 0), verts=96, bev=.012, parent=root)
        cyl('knob', (x * 1.06, 0, 0), .08, .06, M['gold'], rot=(0, math.radians(90), 0), verts=64, bev=.01, parent=root)
    torus('band', (0, 0, 0), .175, .03, M['orange'], rot=(0, math.radians(90), 0), parent=root)
    for side in (1, -1):
        tube('tail', [(0, -.16, -.05), (side * .08, -.26, -.2), (side * .16, -.3, -.42)], .028, M['orange']).parent = root
    cyl('seal', (0, -.2, -.06), .13, .04, M['gold'], rot=(math.radians(80), 0, 0), verts=96, bev=.012, parent=root)
    em = uh.logo(layers, M, scale=.18, body=.012, bev=.005, rim=False, only=[], body_mat=M['navy']); em.rotation_euler = (math.radians(80), 0, 0); em.location = (0, -.235, -.06); em.parent = root
    root.rotation_euler = (math.radians(8), 0, math.radians(-22))
    uh.camera(sc, (0, -3.6, .6), (0, 0, -.05), 62)

elif kind == 'pencil':
    # Тесты: оранжевый карандаш на бланке ответов с отмеченными кружками.
    sheet = box('sheet', (0, 0, -.02), (1.0, 1.3, .01), M['paper'], .004, 2, root)
    for i in range(6):
        for j in range(4):
            on = (i * 3 + j * 2) % 4 == 0
            cyl('bubble', (-.3 + j * .2, .45 - i * .17, -.01), .045, .006, M['navy'] if on else M['paper2'], verts=48, parent=root)
            if not on: torus('ring', (-.3 + j * .2, .45 - i * .17, -.008), .045, .006, M['sky'], parent=root)
    pen = bpy.data.objects.new('pencil', None); bpy.context.collection.objects.link(pen); pen.parent = root
    hexa = cyl('body', (0, 0, 0), .055, 1.1, M['orange'], verts=6, parent=pen); bevel(hexa, .006, 3)
    cone = spin('wood', [(0, -.78), (.01, -.77), (.055, -.55), (0, -.55)], M['wood'], 64, 0); cone.parent = pen
    tip = spin('lead', [(0, -.79), (.012, -.765), (.02, -.74), (0, -.74)], M['graphite'], 32, 0); tip.parent = pen
    cyl('ferrule', (0, 0, .6), .058, .1, M['gold'], verts=64, bev=.006, parent=pen)
    for z in (.57, .63): torus('rib', (0, 0, z), .058, .006, M['goldsoft'], parent=pen)
    cyl('eraser', (0, 0, .69), .054, .08, M['wax'], verts=64, bev=.015, parent=pen)
    pen.rotation_euler = (0, math.radians(90), math.radians(-28)); pen.location = (.05, -.05, .1)
    root.rotation_euler = (math.radians(55), 0, math.radians(14))
    uh.camera(sc, (0, -3.8, .8), (0, 0, 0), 60)

elif kind == 'pen':
    # Эссе: перьевая ручка — синий корпус, золотые кольца и перо, рядом колпачок.
    pen = bpy.data.objects.new('pen', None); bpy.context.collection.objects.link(pen); pen.parent = root
    spin('barrel', [(0, -.1), (.07, -.1), (.075, .0), (.078, .7), (.06, .78), (0, .8)], M['navy'], 96).parent = pen
    spin('grip', [(0, -.32), (.05, -.32), (.068, -.1), (0, -.1)], M['navy2'], 96).parent = pen
    torus('ring', (0, 0, -.1), .07, .01, M['gold'], parent=pen)
    me = bpy.data.meshes.new('nib'); bm = bmesh.new()
    v = [bm.verts.new(p) for p in [(-.045, 0, -.3), (.045, 0, -.3), (0, 0, -.52)]]
    bm.faces.new(v); bm.to_mesh(me); bm.free()
    nib = bpy.data.objects.new('nib', me); bpy.context.collection.objects.link(nib); nib.data.materials.append(M['gold'])
    sol = nib.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = .006; nib.parent = pen; nib.location.y = -.035
    cyl('slit', (0, -.04, -.43), .003, .14, M['ink'], verts=12, parent=pen)
    cap = bpy.data.objects.new('cap', None); bpy.context.collection.objects.link(cap); cap.parent = root
    spin('capbody', [(0, 0), (.085, 0), (.085, .5), (.07, .56), (0, .57)], M['navy'], 96).parent = cap
    torus('capring', (0, 0, .03), .086, .012, M['gold'], parent=cap)
    clip = box('clip', (.095, 0, .32), (.018, .03, .36), M['gold'], .006, 3, cap)
    pen.rotation_euler = (0, math.radians(62), math.radians(-4)); pen.location = (-.12, 0, .14)
    cap.rotation_euler = (0, math.radians(64), math.radians(10)); cap.location = (.02, .3, -.34)
    root.rotation_euler = (math.radians(12), 0, 0); root.scale = (1.45, 1.45, 1.45)
    uh.camera(sc, (0, -3.6, .5), (0, 0, -.05), 62)

elif kind == 'compass':
    # Стратегия: золотой компас — синий циферблат, оранжевая стрелка, деления.
    case = spin('case', [(0, -.06), (.5, -.06), (.54, -.03), (.54, .05), (.5, .07), (.46, .07), (.46, .04), (0, .04)], M['gold'], 128); case.parent = root
    cyl('face', (0, 0, .045), .46, .01, M['navy'], verts=128, parent=root)
    for k in range(24):
        a = k / 24 * math.tau; L = .07 if k % 6 == 0 else .035
        b = box('tick', (math.cos(a) * (.41 - L / 2), math.sin(a) * (.41 - L / 2), .053), (L, .012, .004), M['white'], .002, 2, root); b.rotation_euler = (0, 0, a)
    me = bpy.data.meshes.new('needle'); bm = bmesh.new()
    vN = [bm.verts.new(p) for p in [(0, .36, 0), (.05, 0, 0), (0, -.36, 0), (-.05, 0, 0)]]
    bm.faces.new(vN); bm.to_mesh(me); bm.free()
    nd = bpy.data.objects.new('needle', me); bpy.context.collection.objects.link(nd); nd.data.materials.append(M['orange']); nd.data.materials.append(M['white'])
    for f in nd.data.polygons: f.material_index = 0
    sol = nd.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = .02; bevel(nd, .006, 3); nd.location = (0, 0, .07); nd.rotation_euler = (0, 0, math.radians(-32)); nd.parent = root
    cyl('pivot', (0, 0, .09), .03, .02, M['gold'], verts=48, bev=.008, parent=root)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=.5, location=(0, 0, .02)); g = bpy.context.active_object
    g.scale = (1, 1, .12); g.data.materials.append(uh.mat('glass', '#ffffff', .02, coat=0.)); g.parent = root
    gb = g.data.materials[0].node_tree.nodes['Principled BSDF']; gb.inputs['Transmission Weight'].default_value = 1.; gb.inputs['Alpha'].default_value = .25
    torus('bow', (0, .6, 0), .07, .02, M['gold'], rot=(0, math.radians(90), 0), parent=root)
    root.rotation_euler = (math.radians(58), 0, math.radians(10))
    uh.camera(sc, (0, -3.4, .8), (0, .02, 0), 62)

elif kind == 'paper':
    # Новости UniHelper: сложенная газета с заголовком, колонками и лисом на первой полосе.
    a = curved_sheet('pageA', 1.0, 1.3, .06, M['paper'], .008, root)
    b = curved_sheet('pageB', 1.0, 1.3, .03, M['paper2'], .008, root); b.location = (.06, -.05, -.03); b.rotation_euler = (0, 0, math.radians(4))
    z = .07
    box('mast', (0, .52, z), (.86, .1, .004), M['navy'], .003, 2, root)
    box('rule', (0, .44, z), (.86, .012, .003), M['orange'], .002, 2, root)
    box('head', (-.12, .34, z), (.6, .06, .004), M['ink'], .002, 2, root)
    box('photo', (.26, .08, z), (.34, .34, .004), M['sky'], .003, 2, root)
    em = uh.logo(layers, M, scale=.2, body=.012, bev=.005, rim=False); em.location = (.26, .08, z + .01); em.parent = root
    for col in range(2):
        lines(root, -.42 + col * .0, .22 - col * .0, z, [.32, .3, .32, .26, .32, .28, .3, .2], .06, M['navy'] if col == 0 else M['navy'])
        break
    lines(root, .1, -.18, z, [.34, .3, .34, .22], .06, M['navy'])
    lines(root, -.42, -.32, z, [.32, .3, .28], .06, M['navy'])
    root.rotation_euler = (math.radians(58), 0, math.radians(-16))
    uh.camera(sc, (0, -3.6, .9), (0, 0, .02), 58)

elif kind == 'puzzle':
    # Команда: четыре кусочка пазла с настоящими выступами и выемками; три собраны, четвёртый (синий) встаёт на место.
    # tabs: (справа, сверху, слева, снизу): 1 — выступ наружу, -1 — выемка, 0 — ровный край.
    p1 = puzzle_piece('p1', M['orange'], (1, 0, 0, 1), root); p1.location = (-.25, .25, 0)
    p2 = puzzle_piece('p2', M['white'], (0, 0, -1, 1), root); p2.location = (.25, .25, 0)
    p3 = puzzle_piece('p3', M['navy'], (1, -1, 0, 0), root); p3.location = (-.25, -.25, 0)
    p4 = puzzle_piece('p4', M['blue'], (0, -1, -1, 0), root); p4.location = (.33, -.35, .16); p4.rotation_euler = (math.radians(-12), math.radians(8), math.radians(-12))
    em = uh.logo(layers, M, scale=.3, body=.014, bev=.006, rim=False, only=[2, 3, 4, 6]); em.location = (-.27, .25, .11); em.parent = root
    root.rotation_euler = (math.radians(52), 0, math.radians(-12))
    uh.camera(sc, (0, -3.6, .9), (0, -.02, 0), 60)

elif kind == 'backpack':
    # Курсы (первый экран): школьный рюкзак — синий корпус, оранжевый карман с лисом, клапан, ручка и ремешки с пряжками.
    box('body', (0, 0, 0), (.74, .36, .92), M['navy'], .14, 10, root)
    box('lid', (0, -.02, .36), (.76, .4, .26), M['blue'], .11, 10, root)
    box('pocket', (0, -.2, -.2), (.56, .12, .42), M['orange'], .07, 8, root)
    tube('zip', [(-.24, -.265, .0), (0, -.272, .02), (.24, -.265, .0)], .009, M['gold'])
    bpy.data.objects['zip'].parent = root
    cyl('puller', (.2, -.272, -.03), .018, .06, M['gold'], verts=24, bev=.006, parent=root)
    for sx in (-.2, .2):
        box('strap', (sx, -.215, .17), (.07, .02, .42), M['white'], .008, 3, root)
        box('buckle', (sx, -.232, .03), (.1, .02, .07), M['gold'], .01, 4, root)
    torus('handle', (0, 0, .5), .12, .028, M['white'], rot=(math.radians(90), 0, 0), parent=root)
    em = uh.logo(layers, M, scale=.18, body=.012, bev=.005, rim=False); em.location = (0, -.275, -.22); em.rotation_euler = (math.radians(90), 0, 0); em.parent = root
    root.rotation_euler = (0, 0, math.radians(-24))
    uh.camera(sc, (0, -3.6, .7), (0, 0, .02), 62)

elif kind == 'triangle':
    # SAT Math: оранжевый угольник с вырезом и делениями поверх белого транспортира с синей шкалой.
    me = bpy.data.meshes.new('tri'); bm = bmesh.new()
    O = [(-.5, -.34), (.46, -.34), (-.5, .52)]; I_ = [(-.36, -.22), (.16, -.22), (-.36, .24)]
    vo = [bm.verts.new((x, y, 0)) for x, y in O]; vi = [bm.verts.new((x, y, 0)) for x, y in I_]
    for k in range(3):
        bm.faces.new([vo[k], vo[(k + 1) % 3], vi[(k + 1) % 3], vi[k]])
    ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += .04
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
    tri = bpy.data.objects.new('tri', me); bpy.context.collection.objects.link(tri); tri.data.materials.append(M['orange']); bevel(tri, .008, 3)
    tri.parent = root; tri.location = (-.12, .02, .05); tri.rotation_euler = (0, 0, math.radians(-8))
    for k in range(12):
        L = .05 if k % 4 == 0 else .028
        box('mark', (-.44 + k * .07, -.34 + L / 2 + .012, .042), (.008, L, .004), M['white'], .002, 2, tri)
    me = bpy.data.meshes.new('prot'); bm = bmesh.new()
    prof = [(.3, 0, 0), (.56, 0, 0), (.56, 0, .025), (.3, 0, .025), (.3, 0, 0)]
    vs = [bm.verts.new(p) for p in prof]; es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.pi, steps=96, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
    pr = bpy.data.objects.new('prot', me); bpy.context.collection.objects.link(pr); pr.data.materials.append(M['white']); bevel(pr, .006, 3)
    pr.parent = root; pr.location = (.12, -.1, 0); pr.rotation_euler = (0, 0, math.radians(14))
    box('base', (0, .012, .0125), (1.12, .024, .025), M['white'], .004, 2, pr)
    for k in range(19):
        a = k / 18 * math.pi; L = .06 if k % 3 == 0 else .03
        b = box('deg', (math.cos(a) * (.55 - L / 2), math.sin(a) * (.55 - L / 2), .027), (L, .008, .003), M['navy'], .001, 2, pr); b.rotation_euler = (0, 0, a)
    cyl('center', (0, 0, .028), .02, .004, M['orange'], verts=32, parent=pr)
    root.rotation_euler = (math.radians(56), 0, math.radians(8))
    uh.camera(sc, (0, -3.5, .8), (0, .02, 0), 60)

elif kind == 'magnifier':
    # SAT Reading & Writing: лупа с золотым ободом над карточкой с текстом; под стеклом строка выделена оранжевым.
    card = box('card', (0, 0, 0), (.9, 1.1, .02), M['paper'], .01, 4, root)
    lines(root, -.37, .42, .012, [.7, .64, .7, .5], .085, M['navy'])
    box('hl', (.02, .02, .013), (.46, .05, .003), M['orange'], .002, 2, root)
    lines(root, -.37, .02, .014, [.3], .085, M['navy'])
    lines(root, -.37, -.15, .012, [.7, .66, .7, .58, .4], .085, M['navy'])
    lens = bpy.data.objects.new('lens', None); bpy.context.collection.objects.link(lens); lens.parent = root; lens.location = (.08, .02, .2)
    torus('rim', (0, 0, 0), .3, .035, M['gold'], parent=lens)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=.29, location=(0, 0, 0)); g = bpy.context.active_object
    g.scale = (1, 1, .1); g.data.materials.append(uh.mat('glass', '#ffffff', .02, coat=0.)); g.parent = lens
    gb = g.data.materials[0].node_tree.nodes['Principled BSDF']; gb.inputs['Transmission Weight'].default_value = 1.; gb.inputs['IOR'].default_value = 1.35; gb.inputs['Alpha'].default_value = .3
    a = math.radians(-40); ux, uy = math.cos(a), math.sin(a)
    cyl('collar', (ux * .37, uy * .37, 0), .045, .1, M['gold'], rot=(0, math.radians(90), a), verts=48, bev=.01, parent=lens)
    cyl('handle', (ux * .6, uy * .6, 0), .05, .38, M['navy'], rot=(0, math.radians(90), a), verts=48, bev=.02, parent=lens)
    root.rotation_euler = (math.radians(56), 0, math.radians(-10))
    uh.camera(sc, (0, -3.6, .8), (.06, -.02, .02), 58)

elif kind == 'headphones':
    # IELTS (Listening и Speaking): наушники — синее оголовье с оранжевой подушкой, белые чашки, золотые крепления.
    arc = [(math.cos(t) * .5, 0, math.sin(t) * .56) for t in [math.pi * k / 12 for k in range(13)]]
    tube('band', arc, .045, M['navy'], order=4); bpy.data.objects['band'].parent = root
    pad = [(math.cos(t) * .47, 0, math.sin(t) * .53 - .02) for t in [math.pi * (2 + k) / 12 for k in range(9)]]
    tube('pad', pad, .04, M['orange'], order=4); bpy.data.objects['pad'].parent = root
    for sx in (-1, 1):
        cyl('slider', (sx * .5, 0, -.06), .03, .16, M['gold'], verts=32, bev=.008, parent=root)
        cyl('cup', (sx * .52, 0, -.3), .2, .13, M['white'], rot=(0, math.radians(90), 0), verts=96, bev=.04, parent=root)
        cyl('cap', (sx * .6, 0, -.3), .12, .02, M['blue'], rot=(0, math.radians(90), 0), verts=96, bev=.008, parent=root)
        torus('cushion', (sx * .44, 0, -.3), .15, .045, M['orange'], rot=(0, math.radians(90), 0), parent=root)
    em = uh.logo(layers, M, scale=.13, body=.01, bev=.004, rim=False); em.location = (.615, 0, -.3); em.rotation_euler = (math.radians(90), 0, math.radians(90)); em.parent = root
    root.rotation_euler = (math.radians(8), 0, math.radians(-34))
    uh.camera(sc, (0, -3.6, .6), (0, 0, .02), 62)

elif kind == 'bulb':
    # Эссе и гранты: лампочка-идея — стеклянная колба, оранжевая нить и золотой цоколь с резьбой.
    glass = spin('glass', [(0, 1.02), (.16, 1.0), (.3, .92), (.38, .76), (.37, .6), (.3, .46), (.22, .34), (.19, .24), (.19, .2)], uh.mat('glass', '#ffffff', .02, coat=0.), 96, 1); glass.parent = root
    gb = glass.data.materials[0].node_tree.nodes['Principled BSDF']; gb.inputs['Transmission Weight'].default_value = 1.; gb.inputs['Alpha'].default_value = .35
    sol = glass.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = .01
    prof = [(0, -.14), (.08, -.14), (.12, -.1)]
    z = -.08
    while z < .2:
        prof += [(.18, z), (.2, z + .025)]; z += .05
    prof += [(.19, .21), (0, .21)]
    base = spin('base', prof, M['gold'], 96, 1); base.parent = root
    cyl('tip', (0, 0, -.15), .07, .03, M['navy'], verts=48, bev=.01, parent=root)
    tube('stem1', [(-.04, 0, .2), (-.05, 0, .42), (-.09, 0, .56)], .008, M['gold']).parent = root
    tube('stem2', [(.04, 0, .2), (.05, 0, .42), (.09, 0, .56)], .008, M['gold']).parent = root
    fil = [(-.09 + .18 * k / 16, 0, .56 + .05 * math.sin(k / 16 * math.pi * 6)) for k in range(17)]
    tube('fil', fil, .012, uh.mat('glow', '#ffb14a', .3, coat=0.)).parent = root
    fm = bpy.data.materials['glow'].node_tree.nodes['Principled BSDF']; fm.inputs['Emission Color'].default_value = uh.srgb('#ff9a2e'); fm.inputs['Emission Strength'].default_value = 4.
    root.rotation_euler = (0, 0, math.radians(-12)); root.location = (0, 0, -.4)
    uh.camera(sc, (0, -3.6, .5), (0, 0, .02), 60)

else:
    raise SystemExit('unknown kind ' + kind)

uh.night_world(sc); uh.night_lights()
uh.render(sc, out, size, size, samples)
print('done', out)
