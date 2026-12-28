# Объекты UniHelper для сайта: лис (первый экран), монета UniCoin, кубок, письмо о зачислении с сургучной печатью.
# Запуск: bl/bin/python render/scenes.py <kind> <logo.json> <out.png> [samples] [size]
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
    for p in ob.data.polygons: p.use_smooth = True
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = sub.render_levels = 1
    return ob


def arc_tube(name, pts, radius, material):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 8; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 4
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob); ob.data.materials.append(material)
    return ob


def bevel(ob, w, segs=6):
    m = ob.modifiers.new('bevel', 'BEVEL'); m.width = w; m.segments = segs; m.limit_method = 'ANGLE'
    for p in ob.data.polygons: p.use_smooth = True
    return ob


root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root)

if kind == 'fox':
    lg = uh.logo(layers, M); lg.parent = root
    root.rotation_euler = (math.radians(90), 0, math.radians(22))
    cam = uh.camera(sc, (.25, -4.4, .2), (0, 0, .02), 85)

elif kind == 'coin':
    bpy.ops.mesh.primitive_cylinder_add(vertices=160, radius=.5, depth=.07); c = bpy.context.active_object
    bevel(c, .018, 8); c.data.materials.append(M['gold']); c.parent = root
    bpy.ops.mesh.primitive_torus_add(major_radius=.452, minor_radius=.016, major_segments=160, minor_segments=24, location=(0, 0, .036))
    t = bpy.context.active_object; t.data.materials.append(M['gold']); t.parent = root
    for p in t.data.polygons: p.use_smooth = True
    # насечка по ребру
    for i in range(120):
        a = i / 120 * math.tau
        bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * .5, math.sin(a) * .5, 0), rotation=(0, 0, a))
        k = bpy.context.active_object; k.scale = (.006, .004, .026); k.data.materials.append(M['goldsoft']); k.parent = root
    em = uh.logo(layers, M, scale=.62, body=.03, bev=.012, rim=False, only=[1, 2, 3, 4, 6], body_mat=M['navy'])
    em.location = (.02, -.02, .036); em.parent = root
    root.rotation_euler = (math.radians(90), math.radians(-6), math.radians(-28))
    cam = uh.camera(sc, (0, -3.4, .25), (0, 0, 0), 85)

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

elif kind == 'letter':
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
    root.rotation_euler = (math.radians(58), math.radians(4), math.radians(-16))
    cam = uh.camera(sc, (0, -3.6, .9), (0, .02, .1), 70)

uh.night_world(sc); uh.night_lights()
uh.render(sc, out, size, size, samples)
print('done', out)
