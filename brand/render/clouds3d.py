# Пухлые облака (метаболы) под ночным небом: бесшовная по горизонтали полоса, прозрачный фон.
# Ортокамера ровно на один период P; каждое облако продублировано на ±P — картинка стыкуется сама с собой.
# Запуск: bl/bin/python render/clouds3d.py <out.png> <seed> <w> <h> <samples> <layer: back|front> [night|day]
# day — дневные облака для светлой темы: белые, солнце сверху, голубые тени от неба.
import sys, os, math, random, bpy
sys.path.insert(0, os.path.dirname(__file__))
import uh

out, seed, W, H, samples, layer = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
DAY = len(sys.argv) > 7 and sys.argv[7] == 'day'
random.seed(seed)
sc = uh.reset()
P = 8.0                       # ширина периода, м
HGT = P * H / W               # высота кадра

mb = bpy.data.metaballs.new('clouds'); mb.resolution = .05; mb.render_resolution = .03; mb.threshold = .32
ob = bpy.data.objects.new('clouds', mb); bpy.context.collection.objects.link(ob)
m = bpy.data.materials.new('cloud'); m.use_nodes = True
b = m.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (.86, .89, .97, 1) if DAY else (.42, .5, .78, 1); b.inputs['Roughness'].default_value = .9
b.inputs['Subsurface Weight'].default_value = .6; b.inputs['Subsurface Radius'].default_value = (.6, .7, 1); b.inputs['Subsurface Scale'].default_value = .25
b.inputs['Coat Weight'].default_value = 0
mb.materials.append(m)

base = -HGT * (.12 if layer == 'back' else .28)
n = 230 if layer == 'back' else 170
for i in range(n):
    x = random.uniform(0, P)
    r = random.uniform(.2, .46) * (1.0 if layer == 'back' else 1.2)
    z = base + random.uniform(-.3, .05) + random.random() ** 4 * .3
    y = random.uniform(-1.2, .6)
    for dx in (-P, 0, P):
        e = mb.elements.new(); e.co = (x + dx - P / 2, y, z); e.radius = r; e.stiffness = random.uniform(1.0, 1.6)
# сплошное основание внизу
for i in range(40):
    x = i / 40 * P
    for dx in (-P, 0, P):
        e = mb.elements.new(); e.co = (x + dx - P / 2, 0, base - .55); e.radius = .55; e.stiffness = 2

def sun(name, rot, strength, color):
    li = bpy.data.lights.new(name, 'SUN'); li.energy = strength; li.color = color; li.angle = math.radians(12)
    o = bpy.data.objects.new(name, li); o.rotation_euler = rot; bpy.context.collection.objects.link(o)
sun('moon', (math.radians(32), math.radians(-30), math.radians(10)), 2.0 if DAY else 1.3, (1, .95, .88) if DAY else (.72, .8, 1))
sun('rim', (math.radians(-70), 0, 0), .45 if DAY else .5, (.75, .85, 1) if DAY else (.5, .58, 1))
pl = bpy.data.lights.new('warm', 'POINT'); pl.energy = (60 if DAY else 160) if layer == 'back' else (40 if DAY else 90); pl.color = (1, .62, .35); pl.shadow_soft_size = 1.5
po = bpy.data.objects.new('warm', pl); po.location = (0, -1.2, base + 1.1); bpy.context.collection.objects.link(po)

world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (.2, .27, .45, 1) if DAY else (.008, .012, .04, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1

cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = P
cam = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(cam); sc.camera = cam
cam.location = (0, -10, 0); cam.rotation_euler = (math.radians(90), 0, 0)
sc.render.pixel_aspect_x = 1
uh.render(sc, out, W, H, samples)
print('done', out)
