# Общий набор для рендера объектов UniHelper в Blender: материалы (эмаль, золото, бумага), логотип в объёме, свет, камера.
import bpy, json, math, re
from mathutils import Vector

S = 1 / 1000  # 1000 px логотипа = 1 м


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in c) + (1,)


def mat(name, color, rough=.3, metal=0., coat=.7, coat_rough=.05, sss=0., aniso=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    if aniso: b.inputs['Anisotropic'].default_value = aniso
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (1, .25, .08)
        b.inputs['Subsurface Scale'].default_value = .01
    return m


def materials():
    return {
        'orange': mat('enamel-orange', '#ff6a0a', .3, sss=.2),
        'white': mat('enamel-white', '#f3f4fb', .34, sss=.3),
        'navy': mat('enamel-navy', '#14287a', .45, coat=.15, coat_rough=.3),
        'navy2': mat('enamel-navy-dark', '#070d26', .35, coat=.3, coat_rough=.2),
        'ink': mat('enamel-ink', '#070a18', .15),
        'gold': mat('gold', '#f0b04f', .16, metal=1., coat=0.),
        'goldsoft': mat('gold-brushed', '#eea94a', .3, metal=1., coat=0., aniso=.5),
        'blue': mat('enamel-blue', '#2f62e8', .28, sss=.1),
        'paper': mat('paper', '#f5f1e8', .65, coat=0., sss=.15),
        'wax': mat('wax-orange', '#e2560c', .38, coat=.5, sss=.35),
    }


def parse(d):
    tk = re.findall(r'[MLCZ]|-?\d*\.?\d+(?:e[-+]?\d+)?', d, re.I); i = 0; cmd = ''; subs = []; cur = None
    while i < len(tk):
        if re.match(r'[MLCZ]', tk[i], re.I): cmd = tk[i].upper(); i += 1
        if cmd == 'M':
            cur = [[(float(tk[i]), float(tk[i + 1])), None, None]]; subs.append(cur); i += 2; cmd = 'L'
        elif cmd == 'L':
            cur.append([(float(tk[i]), float(tk[i + 1])), None, None]); i += 2
        elif cmd == 'C':
            a = [float(tk[i + k]) for k in range(6)]; i += 6
            cur[-1][2] = (a[0], a[1]); cur.append([(a[4], a[5]), (a[2], a[3]), None])
        elif cmd == 'Z':
            cmd = ''
        else:
            i += 1
    return subs


def curve_obj(name, d, extrude, bevel, z, material, offset=0., scale=1.):
    to3 = lambda p: Vector(((p[0] - 438) * S * scale, -(p[1] - 500) * S * scale, 0))
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = extrude; cu.bevel_depth = bevel; cu.bevel_resolution = 12; cu.offset = offset; cu.resolution_u = 48
    for sp in parse(d):
        if len(sp) > 2 and abs(sp[0][0][0] - sp[-1][0][0]) < 1e-6 and abs(sp[0][0][1] - sp[-1][0][1]) < 1e-6:
            sp[0][1] = sp[-1][1]; sp.pop()
        bz = cu.splines.new('BEZIER'); bz.bezier_points.add(len(sp) - 1); bz.use_cyclic_u = True; n = len(sp)
        for k, (co, hl, hr) in enumerate(sp):
            bp = bz.bezier_points[k]; bp.co = to3(co); prev, nxt = sp[k - 1][0], sp[(k + 1) % n][0]
            bp.handle_left = to3(hl) if hl else to3((co[0] + (prev[0] - co[0]) / 3, co[1] + (prev[1] - co[1]) / 3))
            bp.handle_right = to3(hr) if hr else to3((co[0] + (nxt[0] - co[0]) / 3, co[1] + (nxt[1] - co[1]) / 3))
            bp.handle_left_type = bp.handle_right_type = 'FREE'
    ob = bpy.data.objects.new(name, cu); ob.location.z = z; ob.data.materials.append(material)
    bpy.context.collection.objects.link(ob)
    return ob


LAYER_MAT = ['orange', 'white', 'navy', 'navy2', 'gold', 'orange', 'ink']


def logo(layers, M, scale=1., body=.055, bev=.022, rim=True, only=None, body_mat=None):
    """Лис из логотипа: толстое тело с мягкими краями, золотая окантовка сзади, слои-вставки спереди. Плоскость XY, лицом к +Z."""
    root = bpy.data.objects.new('logo', None); bpy.context.collection.objects.link(root)
    k0 = layers[0]['d']; parts = []
    if rim:
        parts.append(curve_obj('rim', k0, body * .7 * scale, .012 * scale, -.01 * scale, M['gold'], offset=.02 * scale, scale=scale))
    parts.append(curve_obj('body', k0, body * scale, bev * scale, 0, body_mat or M['orange'], scale=scale))
    front = (body + bev) * scale
    for k, L in enumerate(layers[1:], start=1):
        if only is not None and k not in only: continue
        parts.append(curve_obj(L['t'] + str(k), L['d'], .01 * scale, .009 * scale, front + (.004 + k * .002) * scale, M[LAYER_MAT[k]], scale=scale))
    for p in parts: p.parent = root
    return root


def area(name, loc, power, color, size, target=(0, 0, 0)):
    li = bpy.data.lights.new(name, 'AREA'); li.energy = power; li.color = color; li.size = size; li.shape = 'DISK'
    ob = bpy.data.objects.new(name, li); ob.location = loc; bpy.context.collection.objects.link(ob)
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return ob


def strip(name, loc, rot, size, strength, color=(1, 1, 1)):
    """Софтбокс, который виден только в отражениях (длинные блики на лаке)."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = (size[0], size[1], 1)
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = color + (1,); em.inputs['Strength'].default_value = strength
    lp = nt.nodes.new('ShaderNodeLightPath'); mix = nt.nodes.new('ShaderNodeMixShader'); tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0]); nt.links.new(em.outputs[0], mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs[0])
    o.data.materials.append(m)
    return o


def night_lights(k=1.):
    area('key', (-1.8, -2.6, 1.7), 150 * k, (1, .93, .86), 1.8)
    area('rimL', (-1.6, 1.4, .6), 260 * k, (.5, .62, 1), 1.0)
    area('rimR', (1.7, 1.2, .9), 260 * k, (.55, .66, 1), 1.0)
    area('fill', (1.8, -2.2, -.2), 30 * k, (1, .8, .65), 1.4)
    strip('softL', (-1.4, -1.6, 1.2), (math.radians(60), 0, math.radians(-40)), (.35, 2.4), 6)
    strip('softR', (1.6, -1.2, .6), (math.radians(80), 0, math.radians(52)), (.25, 2.0), 4, (.8, .87, 1))
    # тёплый отсвет снизу-спереди: золоту есть что отражать
    strip('warm', (0, -2.2, -1.1), (math.radians(-60), 0, 0), (3.2, .8), 1.2, (1, .72, .45))


def night_world(sc):
    world = bpy.data.worlds.new('night'); sc.world = world; world.use_nodes = True
    nt = world.node_tree; bg = nt.nodes['Background']; bg.inputs['Strength'].default_value = 1
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    ramp.color_ramp.elements[0].position = .45; ramp.color_ramp.elements[0].color = (.004, .006, .018, 1)
    ramp.color_ramp.elements[1].position = .62; ramp.color_ramp.elements[1].color = (.05, .07, .18, 1)
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])


def camera(sc, loc, target=(0, 0, 0), lens=85):
    cd = bpy.data.cameras.new('cam'); cd.lens = lens
    cam = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(cam); sc.camera = cam
    cam.location = loc; cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return cam


def shadow_catcher(z=0., size=8):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
    p = bpy.context.active_object; p.is_shadow_catcher = True
    return p


def render(sc, out, w, h, samples):
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    # качество: адаптивная выборка, точный шумодав (без пятен на эмали), меньше «светлячков» на золоте, больше отражений
    for k, v in (('use_adaptive_sampling', True), ('adaptive_threshold', .006), ('denoiser', 'OPENIMAGEDENOISE'),
                 ('denoising_prefilter', 'ACCURATE'), ('denoising_quality', 'HIGH'), ('denoising_input_passes', 'RGB_ALBEDO_NORMAL'),
                 ('blur_glossy', .4), ('sample_clamp_indirect', 8.), ('max_bounces', 16), ('glossy_bounces', 10),
                 ('diffuse_bounces', 6), ('transmission_bounces', 12), ('transparent_max_bounces', 16)):
        try:
            setattr(sc.cycles, k, v)
        except Exception as e:
            print('skip', k, e)
    r.filter_size = 1.2
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    r.filepath = out
    bpy.ops.render.render(write_still=True)
