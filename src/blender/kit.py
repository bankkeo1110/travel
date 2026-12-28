"""Shared helpers for the Blender (bpy) bakers of the Niederhorn kit."""
import bpy, numpy as np, cv2, math
OUT = '/home/claude/app/site/data/kit/'; TMP = '/home/claude/bl/'

def reset(samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = False; s.cycles.max_bounces = 2; s.cycles.filter_width = 1.2
    s.view_settings.view_transform = 'Raw'; s.render.film_transparent = True; s.render.threads_mode = 'AUTO'
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'
    s.world = bpy.data.worlds.new('w'); return s

def mesh(name, v, f, col=None, mat=None, smooth=False):
    """v (n,3), f (m,k) of one polygon size, col (n,3) linear vertex colours"""
    v = np.asarray(v, np.float32); f = np.asarray(f, np.int32); m = bpy.data.meshes.new(name); k = f.shape[1]
    m.vertices.add(len(v)); m.vertices.foreach_set('co', v.ravel()); m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel())
    m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(0, f.size, k)); m.polygons.foreach_set('use_smooth', np.full(len(f), smooth)); m.update(calc_edges=True)
    if col is not None:
        a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.asarray(col, np.float32), np.ones(len(v), np.float32)].ravel())
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    if mat: m.materials.append(mat)
    return o

def flat(name, what, dist=.05, ao=.75):
    """emission material: what = 'col' (vertex colour x occlusion) or 'nor' (world normal) or 'z'"""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    out, em = N('ShaderNodeOutputMaterial'), N('ShaderNodeEmission'); L(em.outputs[0], out.inputs[0])
    if what == 'col':
        c, a, mx, mp = N('ShaderNodeVertexColor'), N('ShaderNodeAmbientOcclusion'), N('ShaderNodeVectorMath'), N('ShaderNodeMapRange'); c.layer_name = 'Col'; a.inputs['Distance'].default_value = dist; a.samples = 8
        mp.inputs['To Min'].default_value = 1 - ao; L(a.outputs['AO'], mp.inputs['Value']); mx.operation = 'SCALE'; L(c.outputs[0], mx.inputs[0]); L(mp.outputs[0], mx.inputs['Scale']); L(mx.outputs[0], em.inputs[0])
    else:
        g = N('ShaderNodeNewGeometry'); a = N('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = a.inputs[2].default_value = (.5,) * 3
        if what == 'nor': L(g.outputs['Normal'], a.inputs[0]); L(a.outputs[0], em.inputs[0])
        else: L(g.outputs['Position'], em.inputs[0])
    return m

def ortho(cx, cy, w, px, py, view='top'):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = w if px >= py else w * py / px; c.clip_end = 100; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o)
    if view == 'top': o.location = (cx, cy, 20)
    else: o.location = (cx, -20, cy); o.rotation_euler = (math.pi / 2, 0, 0)
    s.camera = o; s.render.resolution_x, s.render.resolution_y = px, py; s.render.resolution_percentage = 100; return o

def shoot(name, mat=None, samples=None):
    s = bpy.context.scene
    if samples: s.cycles.samples = samples
    if mat:
        for o in s.objects:
            if o.type == 'MESH': o.data.materials.clear(); o.data.materials.append(mat)
    s.render.filepath = TMP + name; bpy.ops.render.render(write_still=True); return cv2.imread(TMP + name + '.png', -1)[..., :].astype(np.float32) / 65535

def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - .055)
def lin(h): c = np.array([(h >> s & 255) / 255 for s in (16, 8, 0)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def bleed(im, n=40):
    """push colours outward under transparent texels so that mipmaps do not darken the edges"""
    c, a = im[..., :3].copy(), im[..., 3:].copy(); A = (a > .3).astype(np.float32); acc, w = c * A, A.copy(); out = acc.copy(); have = A.copy()
    for k in range(9):
        r = 2 ** (k + 1) + 1; b = cv2.blur(acc, (r, r)); q = cv2.blur(w, (r, r)); q = q[..., None] if q.ndim == 2 else q; f = (have < .5) & (q > 1e-4); out = np.where(f, b / np.maximum(q, 1e-6), out); have = np.where(f, 1, have)
    return np.dstack([out, a])
