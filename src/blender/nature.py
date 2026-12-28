"""Spruce trees out of the bough cards, and limestone boulders: data/kit/nature.*  (y up, z south, tree 1 unit tall)"""
from kit import *; import pack
from mathutils import Vector, noise
ROW = [(0, 256), (256, 256), (512, 224), (736, 160), (896, 128)]     # atlas rows of bough.py, pixels
def tree(seed, wide, droop, n, ragged, low):
    g = np.random.default_rng(seed); V, N, A, T, I = [], [], [], [], []
    def add(p, nn, a, uv, tri): o = len(V); V.extend(p); N.extend(nn); A.extend(a); T.extend(uv); I.extend([[o + q for q in t] for t in tri])
    k, m = 6, 5; pts = [(j, i) for j in range(m) for i in range(k + 1)]                            # trunk
    lean = [g.normal() * .012, g.normal() * .012]; ax = lambda y: np.array([lean[0] * math.sin(y * 3), 0, lean[1] * math.sin(y * 2.6)]) 
    add([ax(j / (m - 1)) + [math.cos(i / k * 6.283) * (.0105 * (1 - j / (m - 1)) + .0008) * (1.3 if j == 0 else 1), -.05 + 1.03 * j / (m - 1), math.sin(i / k * 6.283) * (.0105 * (1 - j / (m - 1)) + .0008) * (1.3 if j == 0 else 1)] for j, i in pts], [[math.cos(i / k * 6.283), .1, math.sin(i / k * 6.283)] for j, i in pts], [.55] * len(pts), [[j / (m - 1), (900 + 118 * i / k) / 1024] for j, i in pts],
        [t for j in range(m - 1) for i in range(k) for q in [j * (k + 1) + i] for t in ([q, q + k + 1, q + 1], [q + 1, q + k + 1, q + k + 2])])
    ph = g.random() * 6.28; sect = 1 + ragged * np.cos(np.arange(5) * 1.256 + g.random(5) * 2)
    for b in range(n):
        t = (b + .5) / n; y = low + (.975 - low) * t ** .86 + g.normal() * .004; a = ph + b * 2.39996 + g.normal() * .18; s = sect[int(a / 1.2566) % 5]
        L = (wide * (1 - y) ** .80 * (.80 + .20 * min(1, (y - low) * 5 + .4)) + .012) * (.80 + .36 * g.random()) * s; d = np.array([math.cos(a), 0, math.sin(a)]); q = np.array([-d[2], 0, d[0]]); el = -.42 * droop * (1 - y) ** 1.2 + .95 * y ** 3 + g.normal() * .05      # low boughs hang, the top reaches up
        seg = 3 if L > .13 else 2; P = []; young = y > .72
        for j in range(seg + 1): e = j / seg; P.append(ax(y) + d * L * e * math.cos(el * .6) + np.array([0, y + L * (math.sin(el) * e + (.20 * droop * (1 - y) + .05) * e ** 3 - .10 * droop * math.sin(e * 3.14)), 0]))
        ao = lambda e: (.22 + .78 * e ** .8) * (.62 + .38 * y)
        w = L * .235 * (1.25 if not young else 1.1); r0, h = ROW[1 if young or g.random() < .4 else 0]; roll = g.normal() * .35; fl = g.random() < .5; pp, nn, aa, uu = [], [], [], []
        for j, p in enumerate(P):
            e = j / seg
            for sd in (-1, 1): pp.append(p + q * sd * w + np.array([0, sd * w * roll - abs(w) * .25, 0])); v = d * (.35 + .55 * e) + q * sd * .35 + np.array([0, .75, 0]); nn.append(v); aa.append(ao(e)); uu.append([.01 + e * .98, (r0 + (h * .5) * (1 + (sd if fl else -sd) * .97)) / 1024])
        qd = [t for j in range(seg) for t in ([2 * j, 2 * j + 1, 2 * j + 2], [2 * j + 1, 2 * j + 3, 2 * j + 2])]; add(pp, nn, aa, uu, qd)
        if y < .93:                                                                             # the curtain of twigs hanging under it
            r0, h = ROW[3 if young or g.random() < .3 else 2]; H = L * h / 1024 * (1.5 if not young else 1.2); pp, nn, aa, uu = [], [], [], []; sw = g.normal() * .3
            for j, p in enumerate(P):
                e = j / seg
                for lo in (0, 1): pp.append(p + np.array([0, H * .16 - lo * H, 0]) + q * lo * H * sw); nn.append(d * .8 + q * (.35 if g.random() < .5 else -.35) + np.array([0, .45 - .35 * lo, 0])); aa.append(ao(e) * (1 - .30 * lo)); uu.append([.01 + e * .98, (r0 + 1.5 + (h - 3) * lo) / 1024])
            add(pp, nn, aa, uu, qd)
    return np.array(V), np.array(N), np.array(A), np.array(T), np.array(I)
def boulder(seed, cuts, sq):
    """a block split along a few planes, weathered with noise, thinned out"""
    g = np.random.default_rng(seed); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=1); o = bpy.context.object; me = o.data; v = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    P = g.normal(size=(cuts, 3)); P /= np.linalg.norm(P, axis=1)[:, None]; D = .52 + .34 * g.random(cuts); r = 1 / np.maximum((v @ P.T / D), 1e-3).max(1); r = np.minimum(r, 1.12); v = v * r[:, None]
    for i, p in enumerate(v): q = Vector(p); k = .10 * noise.fractal(q * 1.6 + Vector((seed, 0, 0)), 1, 2, 4) + .035 * noise.fractal(q * 6, .9, 2.1, 3) - .05 * max(0, .12 - abs(noise.noise(q * 2.3 + Vector((0, seed, 0))))) / .12; v[i] = p * (1 + k)
    v *= [1.0, .82, sq]; me.vertices.foreach_set('co', v.ravel()); me.update(); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 420 / len(me.polygons); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    n = len(e.vertices); p = np.zeros(n * 3); e.vertices.foreach_get('co', p); nn = np.zeros(n * 3); e.vertices.foreach_get('normal', nn); t = np.zeros(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', t); p, nn = p.reshape(-1, 3), nn.reshape(-1, 3); Y = lambda a: np.c_[a[:, 0], a[:, 2], -a[:, 1]]
    return Y(p), Y(nn), np.clip(.55 + .6 * p[:, 2] / sq, .3, 1), np.zeros((n, 2)), t
if __name__ == '__main__':
    reset(); pack.save(OUT + 'nature', {'spruce0': tree(3, .225, 1.0, 134, .10, .05), 'spruce1': tree(8, .165, .8, 126, .22, .03), 'rock0': boulder(2, 9, .62), 'rock1': boulder(5, 7, .5), 'rock2': boulder(11, 12, .8)})
