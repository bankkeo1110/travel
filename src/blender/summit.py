"""Everything built on the Niederhorn, modelled in Blender: data/kit/summit.*   Vertex: pos f32x3, normal s8x3 + occlusion s8, uv f32x2 (tiles), tint u8x3 + layer u8.
Blender axes: x right, y back, z up; written as x right, y up, z = -y (front). Footprints and places are real (OSM, swisstopo photo); the look of the buildings is modelled."""
from kit import *; import json, bmesh, sys
from mathutils import Vector, Matrix; from mathutils.bvhtree import BVHTree
g = np.random.default_rng(5); SIZE = [1, 1.7, 1.6, 2.2, 2.0, 1.9, 2.4, 1.3, 2.0, 3.0]      # metres per tile
PLAIN, LARCH, BEAM, SHINGLE, SHEET, STONE, PLASTER, PLANK, SOLAR, CONCRETE, GLASS = range(11)
OUTM = {}
class Kit:
    def __init__(s): s.v, s.n, s.t, s.c, s.f = [], [], [], [], []
    def poly(s, P, layer, tint=0xffffff, uv=None, n=None):
        P = np.asarray(P, float); N = np.cross(P[1] - P[0], P[-1] - P[0]) if n is None else np.asarray(n, float); N = N / (np.linalg.norm(N) or 1); o = len(s.v)
        if uv is None:                                 # metres on the face, v up the slope
            u = np.cross([0, 0, 1.], N); u = u / np.linalg.norm(u) if np.linalg.norm(u) > .05 else np.array([1., 0, 0]); w = np.cross(N, u); uv = np.c_[P @ u, -(P @ w)] / SIZE[min(layer, 9)]
        k = lin(tint); q = [int(round(255 * float(srgb(np.array(a))))) for a in k] + [layer]
        for p, t in zip(P, uv): s.v.append(p); s.n.append(N); s.t.append(t); s.c.append(q)
        s.f += [[o, o + i, o + i + 1] for i in range(1, len(P) - 1)]
    def quad(s, a, b, c, d, layer, tint=0xffffff, cut=1.6, spin=False):
        a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d)); m = max(1, min(40, round(max(np.linalg.norm(b - a), np.linalg.norm(c - d)) / cut))); k = max(1, min(14, round(max(np.linalg.norm(d - a), np.linalg.norm(c - b)) / cut))); N = np.cross(b - a, d - a); N = N if np.linalg.norm(N) > 1e-9 else np.cross(c - b, d - b); N /= np.linalg.norm(N) or 1
        u = (b - a) / (np.linalg.norm(b - a) or 1); w = np.cross(N, u); P = lambda i, j: (a * (1 - i) + b * i) * (1 - j) + (d * (1 - i) + c * i) * j; Z = SIZE[min(layer, 9)]; r = g.random(2) * 7 if layer in (PLANK,) else np.zeros(2); base = a if layer in (PLANK, SHINGLE, SHEET, SOLAR) else np.zeros(3)
        for i in range(m):
            for j in range(k):
                Q = [P(i / m, j / k), P((i + 1) / m, j / k), P((i + 1) / m, (j + 1) / k), P(i / m, (j + 1) / k)]; uv = [[(q - base) @ u / Z + r[0], -((q - base) @ w) / Z + r[1]] for q in Q]; s.poly(Q, layer, tint, [t[::-1] for t in uv] if spin else uv, N)
    def box(s, w, d, h, x=0, y=0, z=0, layer=0, tint=0xffffff, yaw=0, M=None, cut=1.6, spin=None, skip=''):
        """centre x,y on plan, z = underside; the grain of planks runs along the longest edge"""
        X, Y, Z = w / 2, d / 2, h; C = [(-X, -Y, 0), (X, -Y, 0), (X, Y, 0), (-X, Y, 0), (-X, -Y, Z), (X, -Y, Z), (X, Y, Z), (-X, Y, Z)]; R = Matrix.Rotation(yaw, 3, 'Z'); C = [np.array(R @ Vector(c)) + [x, y, z] for c in C]
        if M is not None: C = [np.array(M @ Vector(c)) for c in C]
        L = int(np.argmax([w, d, h]))
        for nme, q, e in (('f', (0, 1, 5, 4), (0, 2)), ('r', (1, 2, 6, 5), (1, 2)), ('b', (2, 3, 7, 6), (0, 2)), ('l', (3, 0, 4, 7), (1, 2)), ('t', (4, 5, 6, 7), (0, 1)), ('u', (3, 2, 1, 0), (0, 1))):
            if nme in skip: continue
            s.quad(*[C[i] for i in q], layer, tint, cut, spin=(e[1] == L) if spin is None and layer == PLANK else bool(spin))
    def rod(s, a, b, r, layer=PLAIN, tint=0xffffff, n=8, r2=None):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); r2 = r if r2 is None else r2; l = (b - a).length
        for i in range(n):
            p, q = i / n * 6.2832, (i + 1) / n * 6.2832; e = lambda t: u * math.cos(t) + w * math.sin(t); m = e((p + q) / 2); o = len(s.v); s.poly([a + e(p) * r, a + e(q) * r, b + e(q) * r2, b + e(p) * r2], layer, tint, [[0, i / n], [0, (i + 1) / n], [l / SIZE[min(layer, 9)], (i + 1) / n], [l / SIZE[min(layer, 9)], i / n]], m)
            for j, t in enumerate((p, q, q, p)): s.n[o + j] = np.array(e(t))
        s.poly([b + (u * math.cos(i / n * 6.2832) + w * math.sin(i / n * 6.2832)) * r2 for i in range(n)], layer, tint, n=d)
    def bmesh(s, me, layer, tint, M=Matrix(), cols=None, smooth=True):
        me.calc_loop_triangles(); R = M.to_3x3(); o = len(s.v); P = [M @ v.co for v in me.vertices]
        if smooth:
            for i, v in enumerate(me.vertices): s.v.append(np.array(P[i])); s.n.append(np.array((R @ v.normal).normalized())); s.t.append([P[i][0] + P[i][1] * .3, P[i][2]]); s.c.append([int(255 * float(c)) for c in srgb(cols[i] if cols is not None else lin(tint))] + [layer])
            s.f += [[o + i for i in t.vertices] for t in me.loop_triangles]
        else:
            for t in me.loop_triangles: s.poly([P[i] for i in t.vertices], layer, tint)
    def text(s, body, size, x, y, z, tint, M=Matrix(), ext=.004, align='LEFT'):
        c = bpy.data.curves.new('t', 'FONT'); c.body = body; c.size = size; c.extrude = 0; c.resolution_u = 2; c.align_x = align; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
        s.bmesh(me, PLAIN, tint, M @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), smooth=False)
    def done(s, name, reach=2.5, floor=True, rays=56):
        """occlusion by casting rays in Blender's BVH, then pack"""
        V, N, F = np.array(s.v), np.array(s.n), np.array(s.f); bv = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(f) for f in F]); z = 1 - 2 * (np.arange(rays) + .5) / rays; a = np.arange(rays) * 2.39996; D = np.c_[np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z]
        cen = np.zeros_like(V); cnt = np.zeros(len(V)); 
        for f in F: cen[f] += V[f].mean(0); cnt[f] += 1
        P = V + (cen / np.maximum(cnt, 1)[:, None] - V) * .12 + N * .02; ao = np.ones(len(V)); seen = {}
        for i in range(len(V)):
            key = tuple(np.round(np.r_[P[i], N[i]], 2)); 
            if key in seen: ao[i] = seen[key]; continue
            h = w = 0; p = Vector(P[i])
            for d in D:
                k = d @ N[i]
                if k < .05: continue
                w += k; r = bv.ray_cast(p, Vector(d), reach)[3]
                if r is not None: h += k * (1 - r / reach) ** .5
            ao[i] = seen[key] = 1 - .85 * h / w
        r = np.zeros(len(V), [('p', '<f4', 3), ('n', 'i1', 4), ('t', '<f4', 2), ('c', 'u1', 4)]); r['p'] = np.c_[V[:, 0], V[:, 2], -V[:, 1]]; r['n'] = np.round(np.c_[N[:, 0], N[:, 2], -N[:, 1], ao] * 127); r['t'] = np.round(np.array(s.t), 4); r['c'] = s.c; r, ix = np.unique(r, return_inverse=True); F = ix.reshape(-1)[F]; OUTM[name] = (r, F); print(name, len(r), 'v', len(F), 't', flush=True)

DARK, WHITE = 0xffffff, 0xffffff
def window(k, x, y, z, w, h, M, shut=None, frame=0xe9e4d8, cross=True, box=False):
    """on the plane y (front = -y), pushed through M"""
    B = lambda *a, **q: k.box(*a, M=M, cut=9, **q)
    B(w, .02, h, x, y - .01, z, GLASS, 0x101820, skip='rlbtu')
    for sx in (-1, 1): B(.09, .12, h + .18, x + sx * (w / 2 + .045), y - .05, z - .09, PLAIN, frame, skip='b')
    for zz in (z - .09, z + h): B(w, .12, .09, x, y - .05, zz, PLAIN, frame, skip='blr')
    if cross: B(.05, .05, h, x, y - .03, z, PLAIN, frame, skip='btu'); B(w, .05, .05, x, y - .03, z + h * .62, PLAIN, frame, skip='brl')
    if shut:
        for sx in (-1, 1): B(w * .5, .05, h + .1, x + sx * (w * .75 + .11), y - .04, z - .05, PLANK, shut, skip='bu')
    if box:
        B(w + .2, .24, .2, x, y - .2, z - .32, PLANK, 0x8a6a4a, skip='b')
        for i in range(int(w * 26)): r = .045 + .05 * g.random(); B(r, r, r, x + (g.random() - .5) * (w + .15), y - .2 + (g.random() - .5) * .22, z - .16 + g.random() * .14, PLAIN, [0xd01828, 0xe83048, 0x3f7030, 0x4c8038][int(g.random() * 4)], yaw=g.random() * 3, skip='u')
def gable(k, w, d, z, pitch, ov, ow, layer, thick=.22, wall=BEAM, tint=0xffffff, rafters=True, wx=0, wy=0, edge=0x6a4a30, back=0xffffff):
    """ridge along x. walls' gable triangles, two slopes, rafters and verge boards"""
    t = math.tan(pitch); H = d / 2 * t; X, Y = w / 2 + ow, d / 2 + ov; top = lambda y: z + H - abs(y) * t
    for sx in (-1, 1):
        n = 10
        for i in range(n):                                  # gable wall in strips
            a, b = (i / n - .5) * d, ((i + 1) / n - .5) * d; p = [(wx + sx * w / 2, wy + a, z), (wx + sx * w / 2, wy + b, z), (wx + sx * w / 2, wy + b, top(b)), (wx + sx * w / 2, wy + a, top(a))]; p = [np.array(q, float) for q in p]; k.quad(*(p if sx > 0 else [p[1], p[0], p[3], p[2]]), wall, tint)
    for sy in (-1, 1):
        e, r = (wy + sy * Y, top(Y) + .02), (wy, z + H + .02); A, B, C, D = (wx - X, e[0], e[1]), (wx + X, e[0], e[1]), (wx + X, r[0], r[1]), (wx - X, r[0], r[1]); up = np.array([0, 0, thick]); q = [np.array(p) for p in (A, B, C, D)]; q = q if sy < 0 else [q[1], q[0], q[3], q[2]]
        k.quad(*[p + up for p in q], layer, tint); k.quad(q[1], q[0], q[3], q[2], PLANK, 0xb08a64, cut=2.2); k.quad(q[0], q[1], q[1] + up, q[0] + up, PLANK, edge, cut=3)
        for i, j in ((1, 2), (3, 0)): k.quad(q[i], q[j], q[j] + up, q[i] + up, PLANK, edge, cut=3)
        ln = math.hypot(Y, Y * t)
        if rafters:
            n = int(w / 1.5) + 1
            for i in range(n + 1): x = wx - w / 2 + w * i / n; M = Matrix.Translation((x, wy + sy * Y * .985, top(Y * .985) - .17)) @ Matrix.Rotation(-sy * math.atan(t), 4, 'X') @ Matrix.Rotation(0 if sy < 0 else math.pi, 4, 'Z'); k.box(.12, 1.9, .17, 0, .95, 0, PLANK, 0x8a6444, M=M, cut=9, skip='tb')
        for sx in (-1, 1): M = Matrix.Translation((wx + sx * (X + .03), wy, z + H + .06)) @ Matrix.Rotation(-sy * math.atan(t) + (0 if sy < 0 else math.pi), 4, 'X') if False else None
    k.box(w + 2 * ow, .34, .10, wx, wy, z + H + thick + .0, SHEET, 0xa0a0a0)
def rail(k, x0, x1, y, z, M=Matrix(), wood=True, h=1.05, step=1.8):
    n = max(1, round(abs(x1 - x0) / step)); L = abs(x1 - x0); c = (x0 + x1) / 2
    for i in range(n + 1): k.box(.09, .09, h, x0 + (x1 - x0) * i / n, y, z, PLANK, 0x9a7a58, M=M, cut=9, skip='u')
    k.box(L + .1, .14, .07, c, y, z + h, PLANK, 0xa88862, M=M, cut=9)
    if wood:
        m = int(L / .15)
        for i in range(m): k.box(.10, .028, h - .22, x0 + (x1 - x0) * (i + .5) / m, y - .05, z + .10, PLANK, [0x9c7650, 0x8a6644, 0xa68058][i % 3], M=M, cut=9, skip='tub')
    else:
        for i in range(3): k.box(L, .03, .03, c, y, z + .25 + i * .26, PLAIN, 0x9aa0a4, M=M, cut=9)
def table(k, x, y, z, yaw, shade=None):
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z'); B = lambda *a: k.box(*a, PLANK, [0xc09868, 0xb08a5c, 0xcaa472][int(g.random() * 3)], M=M, cut=9)
    for i in range(4): B(1.9, .19, .04, 0, (i - 1.5) * .2, .73)
    for s in (-1, 1):
        B(1.9, .28, .045, 0, s * .78, .43)
        for q in (-.7, .7): k.box(.07, 1.7 if s > 0 else .07, .06, q, 0, .39 if s > 0 else .68, PLANK, 0x8a6a48, M=M, cut=9); k.box(.07, .07, .72, q, s * .5, 0, PLANK, 0x8a6a48, M=M, cut=9)
    if shade:
        p = lambda a, r, h: M @ Vector((math.cos(a) * r, math.sin(a) * r, h)); k.rod(M @ Vector((0, 0, 0)), M @ Vector((0, 0, 2.75)), .022, PLAIN, 0xd8d8d4, 6)
        for i in range(8):
            a, b = i * math.pi / 4, (i + 1) * math.pi / 4; T = shade[i % 2]; k.quad(p(a, 1.55, 2.18), p(b, 1.55, 2.18), p(b, .04, 2.72), p(a, .04, 2.72), PLAIN, T, cut=.8); k.quad(p(b, 1.55, 2.18), p(a, 1.55, 2.18), p(a, .04, 2.70), p(b, .04, 2.70), PLAIN, T, cut=.8); k.quad(p(a, 1.55, 2.0), p(b, 1.55, 2.0), p(b, 1.55, 2.18), p(a, 1.55, 2.18), PLAIN, T, cut=2)

def berghaus():                                             # 67.3 x 17.7 m, front = -y
    k = Kit(); W, D = 67.3, 17.7; Y = -D / 2; I = Matrix(); k.box(W, D, 8, 0, 0, -8, STONE, 0xf2efe8, skip='tu'); 
    k.box(W, D - 1.6, 3.2, 0, .8, 0, LARCH, 0xd8c4a8, skip='tuf'); k.box(W, .2, 3.2, 0, Y + 1.5, 0, PLASTER, 0xc8c0b0, skip='tub')                        # ground floor, front wall set back
    n = 14; b = W / n
    for i in range(n):
        x = -W / 2 + b * (i + .5); k.box(b - .5, .05, 2.55, x, Y + 1.36, .12, GLASS, 0x101820, cut=9, skip='tubrl')
        for q in (-1, -.33, .33, 1): k.box(.08, .10, 2.6, x + q * (b - .5) / 2, Y + 1.31, .1, PLAIN, 0x3a3632, cut=9, skip='tub')
        k.box(b - .5, .10, .08, x, Y + 1.31, 2.05, PLAIN, 0x3a3632, cut=9, skip='b'); k.box(b - .5, .1, .1, x, Y + 1.31, .06, PLAIN, 0x3a3632, cut=9, skip='b'); k.box(b - .5, .1, .1, x, Y + 1.31, 2.66, PLAIN, 0x3a3632, cut=9, skip='b')
    for i in range(n + 1): k.box(.30, .30, 3.2, -W / 2 + .15 + (W - .3) * i / n, Y + .15, 0, PLANK, 0xa07c58, skip='tu')
    k.box(W, .34, .36, 0, Y + .17, 2.9, PLANK, 0x9a7450, cut=3); k.box(W + .1, 3.0, .22, 0, Y + .3, 3.2, PLANK, 0xa88660, cut=2.4)                                   # balcony over it
    rail(k, -W / 2, W / 2, Y - 1.12, 3.42); k.box(W, D, 3.0, 0, 0, 3.3, BEAM, 0xffffff, skip='tu')
    for i in range(18): x = -W / 2 + W * (i + .5) / 18; window(k, x, Y, 3.55 if i % 3 == 1 else 4.05, 1.0, 1.95 if i % 3 == 1 else 1.35, I, 0x8c2a20 if i % 3 != 1 else None, box=i % 3 != 1)
    R = Matrix.Rotation(math.pi, 4, 'Z')
    for i in range(16): window(k, -W / 2 + W * (i + .5) / 16, -D / 2, 4.1, 1.0, 1.2, R, 0x8c2a20); i % 4 == 2 or window(k, -W / 2 + W * (i + .5) / 16, -D / 2, 1.05, 1.1, 1.1, R)
    for sx in (-1, 1):
        S = Matrix.Rotation(sx * math.pi / 2, 4, 'Z')
        for q in (-5.4, -1.8, 1.8, 5.4): window(k, q, -W / 2, 4.05, 1.0, 1.35, S, 0x8c2a20, box=True); window(k, q, -W / 2, 1.0, 1.2, 1.3, S)
        for q in (-1.5, 1.5): window(k, q, -W / 2, 7.1, 1.0, 1.1, S, 0x8c2a20)
    gable(k, W, D, 6.3, math.radians(23), 1.9, 1.5, SHEET, tint=0xd8d8d8); t = math.tan(math.radians(23)); a = math.radians(23)
    M = Matrix.Translation((0, -D / 2 - .3, 6.3 + .3 * -t + .40)) @ Matrix.Rotation(a, 4, 'X')                                                       # solar field on the sunny slope
    for i in range(22):
        for j in range(3): k.quad(*[M @ Vector(p) for p in ((-24 + i * 2.04, 1.6 + j * 2.06, 0), (-24 + i * 2.04 + 2, 1.6 + j * 2.06, 0), (-24 + i * 2.04 + 2, 3.62 + j * 2.06, 0), (-24 + i * 2.04, 3.62 + j * 2.06, 0))], SOLAR, cut=9)
    for x, y in ((-21, 2.5), (5, 3.0), (25, 2.2)): k.box(1.1, 1.1, 3.2, x, y, 8.2, STONE, 0xe8e0d4); k.box(1.4, 1.4, .12, x, y, 11.4, CONCRETE); k.box(.8, .8, .28, x, y, 11.52, SHEET)
    # the sun terrace
    T, x0, x1 = 3.7, -14, 15; xc, w = (x0 + x1) / 2, x1 - x0; k.box(w, T, 8, xc, Y - T / 2, -8.06, STONE, 0xf2efe8, skip='tub'); k.quad((-W / 2, Y, 0), (W / 2, Y, 0), (W / 2, Y + 1.5, 0), (-W / 2, Y + 1.5, 0), PLANK, 0xc8ab86, cut=1.6); k.quad((x0, Y - T, 0), (x1, Y - T, 0), (x1, Y, 0), (x0, Y, 0), PLANK, 0xc8ab86, cut=1.6)
    k.box(w + .3, .3, .16, xc, Y - T, -.06, PLANK, 0x8f6d4a, cut=3); rail(k, x0 + .1, x1 - .1, Y - T + .1, .0, wood=False); rail(k, -W / 2, x0, Y + .06, 0); rail(k, x1, W / 2, Y + .06, 0)
    for x in (x0 + .1, x1 - .1): rail(k, -T + .1, 0, 0, 0, Matrix.Translation((x, Y, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), wood=False)
    for i in range(10): table(k, x0 + 1.9 + i * 2.8, Y - 1.9 + g.normal() * .1, .0, g.normal() * .05, ((0xf0e6d0, 0xf0e6d0), (0xb82a24, 0xf2ece0), (0xf0e6d0, 0xf0e6d0))[i % 3] if i % 3 != 2 else None)
    k.box(13, .10, .95, 0, Y - 1.22, 6.02 - .0, PLAIN, 0x1f3f78, cut=3); k.text('BERGHAUS  NIEDERHORN', .72, 0, Y - 1.28, 6.24, 0xffffff, align='CENTER'); k.done('berghaus')
def chalet(name, W, D, floors, shut, pl=0xffffff):                # ridge along y, gable front = -y
    k = Kit(); hs = 2.75; k.box(W, D, 8 + hs, 0, 0, -8, PLASTER, pl, skip='tu'); H = hs * floors; k.box(W + .16, D + .16, H - hs, 0, 0, hs, BEAM, skip='tu')
    for s, (w, d) in enumerate(((W, D), (D, W), (W, D), (D, W))):
        M = Matrix.Rotation(s * math.pi / 2, 4, 'Z'); m = int(w / 3.1)
        for f in range(floors):
            for i in range(m):
                x = (i + .5) / m * w - w / 2
                if s == 0 and f == 0 and i == m // 2: k.box(1.3, .08, 2.2, x, -d / 2 - .04, .05, PLANK, 0x6a4426, M=M, skip='b'); continue
                window(k, x, -d / 2 - (.08 if f else 0), f * hs + .85, 1.0, 1.3, M, shut, box=s == 0 and f > 0)
        if s == 0:
            for f in range(1, floors): k.box(w + 1.2, 1.45, .16, 0, -d / 2 - .72, f * hs - .02, PLANK, 0xa07850, cut=2.4); rail(k, -w / 2 - .5, w / 2 + .5, -d / 2 - 1.35, f * hs + .14)
    q = Kit(); gable(q, D + .16, W + .16, H, math.radians(24), 2.0, 1.9, SHINGLE); o = len(k.v); R = np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.]]); k.v += [R @ v for v in q.v]; k.n += [R @ v for v in q.n]; k.t += q.t; k.c += q.c; k.f += [[i + o for i in f] for f in q.f]
    window(k, 0, -D / 2 - .08, H + .9, 1.3, 1.2, Matrix(), shut, box=True); 
    for x in (-3.4, 3.4): window(k, x, -D / 2 - .08, H + .35, .9, 1.0, Matrix(), shut)
    k.box(1.0, 1.0, 3.0, W * .16, D * .2, H + W * .36 * .445, STONE); k.box(1.3, 1.3, .12, W * .16, D * .2, H + W * .36 * .445 + 3, CONCRETE); k.done(name)
def link():
    k = Kit(); k.box(10.5, 6.6, 8, 0, 0, -8, STONE, skip='tu'); k.box(10.5, 6.6, 3.2, 0, 0, 0, LARCH, 0xd8c4a8, skip='tu'); k.box(11.3, 7.4, .28, 0, 0, 3.2, SHEET); 
    for s in range(4):
        for i in range(2): window(k, (i - .5) * (4 if s % 2 == 0 else 2.6), -(3.3 if s % 2 == 0 else 5.25), .9, 1.2, 1.3, Matrix.Rotation(s * math.pi / 2, 4, 'Z'))
    k.done('link')
def station():                                             # mountain station of the group gondola, cabins arrive from -y
    k = Kit(); W, D, H = 17.6, 14.3, 6.2; k.box(W, D, 9, 0, 0, -9, CONCRETE, skip='u'); k.box(W + 5, 7, 9, 0, -D / 2 - 3.4, -9.02, CONCRETE, 0xe8e8e4, skip='ub')
    for sx in (-1, 1): k.box(.35, D, 1.3, sx * (W / 2 - .18), 0, 0, CONCRETE); k.box(.30, D, H - 3.6, sx * (W / 2 - .2), 0, 3.6, LARCH, 0xd8c4a8); k.box(.06, D, 2.3, sx * (W / 2 - .2), 0, 1.3, GLASS, 0x101820)
    for sx in (-1, 1):
        for i in range(8): k.box(.42, .14, H, sx * (W / 2 - .18), -D / 2 + .1 + (D - .2) * i / 7, 0, SHEET, 0xb0b4b8)
    k.box(W, .35, H, 0, D / 2 - .18, 0, LARCH, 0xd8c4a8, skip='u'); k.box(2.6, .1, 2.5, -3, D / 2 + .02, 0, GLASS, 0x101820); k.box(2.9, .16, .2, -3, D / 2 + .02, 2.5, PLAIN, 0x3a3632)
    th = math.radians(9); M = Matrix.Translation((0, -1.2, H + 1.45)) @ Matrix.Rotation(-th, 4, 'X'); k.box(W + 2.4, D + 6, .35, 0, 0, 0, SHEET, 0xd8d8d8, M=M); k.box(W + 2.2, .5, .6, 0, -D / 2 - 2.8, -.45, SHEET, 0x909498, M=M)
    for sx in (-1, 1): k.quad(*[(sx * (W / 2 - .2), y, z) for y, z in ([(-D / 2, H), (D / 2, H), (D / 2, H + .1), (-D / 2, H + 2.7)] if sx > 0 else [(D / 2, H), (-D / 2, H), (-D / 2, H + 2.7), (D / 2, H + .1)])], LARCH, 0xd8c4a8)
    for i in range(7): k.box(.16, D + 5, .34, -W / 2 + .8 + i * (W - 1.6) / 6, 0, -.36, PLANK, 0xa88058, M=M, cut=3)
    for sx in (-1, 1): k.box(.5, .5, 7.6, sx * (W / 2 + 0.2), -D / 2 - 2.4, 0, SHEET, 0x9aa0a6)                                              # portal and bullwheel
    c = Vector((0, -2, 5.6)); 
    for i in range(36): a, b = i / 36 * 6.2832, (i + 1) / 36 * 6.2832; p = lambda t, r, z: c + Vector((math.cos(t) * r, math.sin(t) * r, z)); k.quad(p(a, 2.9, -.14), p(b, 2.9, -.14), p(b, 2.9, .14), p(a, 2.9, .14), PLAIN, 0xd8a818); k.quad(p(a, 2.5, .14), p(a, 2.9, .14), p(b, 2.9, .14), p(b, 2.5, .14), PLAIN, 0xd8a818); k.quad(p(b, 2.5, -.14), p(b, 2.9, -.14), p(a, 2.9, -.14), p(a, 2.5, -.14), PLAIN, 0xb88a10)
    for i in range(6): a = i * math.pi / 3; k.rod(c, c + Vector((math.cos(a) * 2.6, math.sin(a) * 2.6, 0)), .07, PLAIN, 0xd8a818)
    k.rod(c - Vector((0, 0, .5)), c + Vector((0, 0, 1.6)), .3, SHEET); k.box(2.2, 3.4, 1.3, 0, -1, 4.0 + 2.2, SHEET, 0xc8ccd0)
    rail(k, -W / 2 - 2.3, -4.2, -D / 2 - 6.7, 0, wood=False); rail(k, 4.2, W / 2 + 2.3, -D / 2 - 6.7, 0, wood=False)
    for M_, yy in ((Matrix(), -D / 2 - 3.95), (Matrix.Rotation(math.pi, 4, 'Z'), -D / 2 - .05)): k.box(7.2, .08, 1.0, 0, yy, 6.45 if yy < -10 else 4.6, PLAIN, 0x173a7a, M=M_); k.text('NIEDERHORN', .62, -3.3, yy - .05, 6.72 if yy < -10 else 4.87, 0xffffff, M_); k.text('1963 m', .34, 3.35, yy - .05, 6.8 if yy < -10 else 4.95, 0xffffff, M_, align='RIGHT')
    k.done('station')
def tower():                                               # transmitter mast, 45 m
    k = Kit(); k.box(6.4, 6.4, 9, 0, 0, -8, CONCRETE, skip='u'); k.box(5.0, 3.4, 2.9, 4.8, 0, -.2, CONCRETE, skip='u'); k.box(5.6, 4, .2, 4.8, 0, 2.7, SHEET); H, n = 38, 13; hw = lambda z: 1.9 - 1.2 * z / H; RED, WH = 0xc02418, 0xe8e8e4; Z = [1 + H * (i / n) ** .92 for i in range(n + 1)]
    for i in range(n):
        a, b = Z[i], Z[i + 1]; c = RED if (i // 2) % 2 == 0 else WH; p, q = hw(a - 1), hw(b - 1); C = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        for j in range(4): (x, y), (u, v) = C[j], C[(j + 1) % 4]; k.rod((x * p, y * p, a), (x * q, y * q, b), .085, PLAIN, c, 6); k.rod((x * q, y * q, b), (u * q, v * q, b), .045, PLAIN, c, 4); k.rod((x * p, y * p, a), (u * q, v * q, b), .04, PLAIN, c, 4); k.rod((u * p, v * p, a), (x * q, y * q, b), .04, PLAIN, c, 4)
    for i in range(int(H / .4)): z = 1 + i * .4; k.box(.42, .03, .03, 0, -hw(z - 1) + .12, z, PLAIN, 0x9aa0a4, cut=9)
    for z, w in ((16, 4.4), (26, 3.6), (38.6, 2.6)): k.box(w, w, .08, 0, 0, z, SHEET, 0xb8bcc0); [k.box(w if s % 2 == 0 else .04, .04 if s % 2 == 0 else w, .04, (0, w / 2, 0, -w / 2)[s], (-w / 2, 0, w / 2, 0)[s], z + 1.05, PLAIN, 0xb0b4b8, cut=9) for s in range(4)]
    for z, a, r in ((17.2, .4, .9), (17.4, 2.2, .7), (18.6, 3.9, .9), (27.1, 1.2, .75), (27.4, 4.4, .6), (22.4, 5.4, .6)):
        d = Vector((math.cos(a), math.sin(a), 0)); c = d * 2.2 + Vector((0, 0, z)); k.rod(c, c + d * .35, r, PLAIN, 0xe4e4e0, 18); k.rod(c - d * .5, c, .06, PLAIN, 0x888c90)
    k.rod((0, 0, 39), (0, 0, 47), .30, PLAIN, 0xe8e8e4, 12, .26); k.rod((0, 0, 47), (0, 0, 49.5), .05, PLAIN, RED, 6); k.done('tower', 1.5)
def solar():
    k = Kit()
    for r in range(4):
        M = Matrix.Translation((0, r * 3.4 - 5.1, .7)) @ Matrix.Rotation(math.radians(38), 4, 'X'); k.box(16, 2.1, .06, 0, 0, 0, SOLAR, M=M, cut=9)
        for i in range(6): x = -7.2 + i * 2.88; k.rod((x, r * 3.4 - 5.6, -1), (x, r * 3.4 - 5.6, .4), .045, PLAIN, 0x9aa0a4, 6); k.rod((x, r * 3.4 - 4.5, -1), (x, r * 3.4 - 4.5, 1.2), .045, PLAIN, 0x9aa0a4, 6)
    k.done('solar')
def hut():                                                 # alp hut, 10 x 7 m
    k = Kit(); W, D = 10, 7; k.box(W, D, 5.0, 0, 0, -4, STONE, skip='tu'); k.box(W - .1, D - .1, 2.3, 0, 0, 1, BEAM, 0xd0c8c0, skip='tu')
    for s, xs in ((0, (-3.4, -1.2, 3.2)), (2, (-2.6, 2.6)), (1, (-1.6, 1.6)), (3, (0,))):
        for x in xs: window(k, x, -(D if s % 2 == 0 else W) / 2 + .02, 1.6, .7, .8, Matrix.Rotation(s * math.pi / 2, 4, 'Z'), 0x3f5a34 if s < 2 else None)
    k.box(1.1, .1, 2.0, 1.1, -D / 2 - .02, .6, PLANK, 0x5a3a22); k.box(1.6, 1.0, .5, 1.1, -D / 2 - .55, .1 , STONE)
    for sx in (-1, 1):                                      # crossed log ends
        for sy in (-1, 1):
            for i in range(9): k.box(.5 if i % 2 else .16, .16 if i % 2 else .5, .2, sx * (W / 2 - .02), sy * (D / 2 - .02), 1.02 + i * .25, BEAM, 0xb0a498, cut=9)
    gable(k, W - .1, D - .1, 3.3, math.radians(25), 1.0, .9, SHINGLE, wall=BEAM, tint=0xffffff); k.box(.7, .7, 1.8, -2.4, .8, 4.2, STONE)
    for i in range(7):
        for j in range(4 - (i % 2)): k.rod((3.2 + .22 * j + .11 * (i % 2) - 6.6 + .0, D / 2 + .02, .22 * i * .88 + .4), (3.2 + .22 * j + .11 * (i % 2) - 6.6, D / 2 + .62, .22 * i * .88 + .4), .105, PLAIN, [0xc8a878, 0xb89868, 0xa88858][(i + j) % 3], 7)
    k.done('hut')
def signpost():
    k = Kit(); k.rod((0, 0, -.6), (0, 0, 2.75), .038, PLAIN, 0x8f979b, 10); Yl, B = 0xf6c400, 0x141414
    for i, (t, s, a) in enumerate((('Burgfeldstand', 1, .10), ('Gemmenalphorn', 1, .16), ('Vorsass', -1, -.12), ('Beatenberg', -1, -.18), ('Habkern', 1, .22))):
        z = 2.46 - i * .20; L = .74; M = Matrix.Translation((0, 0, z)) @ Matrix.Rotation(a, 4, 'Z'); x0, x1, x2 = s * .03, s * L, s * (L + .10)
        for y, fl in ((-.052, 1), (-.034, -1)):
            P = [(x0, y, 0), (x1, y, 0), (x2, y, .08), (x1, y, .16), (x0, y, .16)]; P = P if s * fl > 0 else P[::-1]; k.poly([M @ Vector(p) for p in P], PLAIN, Yl)
        for fl, y in ((1, -.0535), (-1, -.0325)):            # white-red-white tip of a mountain trail
            for q, (u, v, c) in enumerate(((.02, .16, 0xf4f4f0), (.06, .12, 0xc81818))): P = [(s * (L - .10 + (.0 if q == 0 else .03)), y - fl * q * .0008, .0 if q == 0 else 0), (s * (L - (0 if q == 0 else .03)), y - fl * q * .0008, 0), (s * (L - (0 if q == 0 else .03)), y - fl * q * .0008, .16), (s * (L - .10 + (0 if q == 0 else .03)), y - fl * q * .0008, .16)]; P = P if s * fl > 0 else P[::-1]; k.poly([M @ Vector(p) for p in P], PLAIN, c)
        k.text(t, .082, .07 if s > 0 else -L + .12, -.0545, .055, B, M); k.text(t, .082, -L + .12 if s > 0 else .07, .0315, .055, B, M @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((0, 0, 0)))
    M = Matrix(); k.box(.52, .015, .17, 0, -.05, 2.60, PLAIN, 0xf4f4f0, cut=9); k.text('Niederhorn 1963 m', .052, -.235, -.0605, 2.665, B); k.done('signpost', .3)
def fence():                                               # 3 m of split-rail pasture fence
    k = Kit(); 
    for x in (-1.5, 0): k.rod((x, 0, -.5), (x + .02, .01, 1.08), .062, PLANK, 0x8a7a66, 7, .05)
    for z in (.42, .84): k.rod((-1.62, -.07, z + .02), (1.62, -.07, z - .01), .048, PLANK, 0xa0907a, 6, .04)
    k.done('fence', .6)
def bench():
    k = Kit()
    for i in range(3): k.box(1.8, .13, .05, 0, -.05 + i * .15, .43, PLANK, 0xa88458, cut=.6)
    M = Matrix.Translation((0, .36, .52)) @ Matrix.Rotation(-.2, 4, 'X')
    for i in range(3): k.box(1.8, .04, .12, 0, 0, i * .16, PLANK, 0xa88458, M=M, cut=.6)
    for x in (-.7, .7): k.box(.10, .50, .43, x, .10, 0, CONCRETE); k.box(.07, .06, .62, x, .40, .4, PLANK, 0x7a5c40)
    k.done('bench', .8)
def remesh(balls, res, faces, M=Matrix()):
    mb = bpy.data.metaballs.new('m'); mb.resolution = res; mb.threshold = .35; o = bpy.data.objects.new('m', mb); bpy.context.collection.objects.link(o)
    for a, b, r0, r1 in balls:
        a, b = Vector(a), Vector(b); n = max(1, math.ceil((b - a).length / (min(r0, r1) * .45)))
        for i in range(n + 1): e = mb.elements.new(); t = i / n; e.co = a.lerp(b, t); e.radius = (r0 + (r1 - r0) * t) * 1.38
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); q = bpy.data.objects.new('q', me); bpy.context.collection.objects.link(q)
    for t, kw in (('SMOOTH', dict(iterations=2, factor=.4)), ('DECIMATE', dict(ratio=min(1, faces / max(1, len(me.polygons) * 2))))): m = q.modifiers.new(t, t); [setattr(m, a, b) for a, b in kw.items()]
    bpy.context.view_layer.update(); out = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(q); return out
def cow(name, pose, seed):                                  # Simmental: red pied, white face. head towards +x
    from mathutils import noise as nn; lie = pose == 'lie'; dz = -.62 if lie else 0; b = []; S = lambda a, c, r0, r1: b.append(((a[0], a[1], a[2] + dz), (c[0], c[1], c[2] + dz), r0, r1))
    S((-.62, 0, 1.02), (.0, 0, .97), .30, .34); S((0, 0, .97), (.55, 0, 1.02), .34, .27); S((-.78, 0, 1.10), (-.60, 0, 1.12), .20, .24); S((-.6, .13, 1.20), (-.6, -.13, 1.20), .13, .13); S((.0, 0, .80), (-.35, 0, .80), .26, .24); S((-.45, 0, .70), (-.62, 0, .68), .13, .12)
    hd = {'graze': ((.95, .10, .62), (1.12, .14, .30), (1.33, .17, .12)), 'stand': ((.98, .03, 1.28), (1.12, .05, 1.42), (1.42, .08, 1.24)), 'lie': ((.95, .08, 1.28), (1.08, .11, 1.42), (1.37, .16, 1.22))}[pose]; n, h, m = hd
    S((.55, 0, 1.08), n, .23, .155); S((.62, 0, .92), (.80, 0, .80 if pose != 'graze' else .66), .14, .10); S(n, h, .15, .14); S(h, m, .125, .075); 
    for s in (-1, 1): S((h[0] - .04, h[1] + s * .10, h[2] + .05), (h[0] - .10, h[1] + s * .27, h[2] + .02), .035, .045)
    for i, (x, y) in enumerate(((.46, .17), (.46, -.17), (-.66, .19), (-.66, -.19))):
        f = i < 2; sw = (.10, -.08, -.12, .09)[i]
        if lie: S((x, y, .82), (x + (.34 if f else .30), y * 1.7, .74), .12, .075); S((x + (.34 if f else .30), y * 1.7, .74), (x + (.02 if f else .55), y * 1.9, .69), .06, .045)
        else: S((x, y, .85), (x + sw * .3, y, .52), .135 if not f else .115, .075); S((x + sw * .3, y, .52), (x + sw, y, .12), .056, .043); S((x + sw, y, .10), (x + sw + .03, y, .05), .058, .062)
    S((-.92, 0, 1.17), (-.98, .02, .75), .035, .022); S((-.98, .02, .70), (-.98, .02, .50), .045, .03)
    me = remesh(b, .042, 2600); me.update(); k = Kit(); R, W_, P, D = lin(0x6e4326), lin(0xd8cbb4), lin(0xc99c86), lin(0x2a2420); cols = []
    for v in me.vertices:
        p = v.co; q = Vector((p.x * 1.5, p.y * .9 + (.3 if p.y > 0 else -.3), p.z * 1.4)) + Vector((seed * 3.7, 0, seed)); t = nn.noise(q * 1.05) + .35 * nn.noise(q * 2.6) + .15 * nn.noise(q * 7); z = p.z - dz; w = 1 / (1 + math.exp(-(t + (.18 if seed % 2 else .0)) * 26)); c = W_ * (1 - w) + R * (.8 + .4 * nn.noise(p * 3 + Vector((9, 0, 0)))) * w
        dh = min((p - Vector((h[0], h[1], h[2] + dz))).length, (p - Vector((m[0], m[1], m[2] + dz))).length); c = c + (W_ - c) * max(0, min(1, (.23 - dh) / .08))
        if not lie: c = c + (W_ - c) * max(0, min(1, (.62 - z) / .12))
        if z < .62: c = c * (.72 + .28 * max(0, min(1, (z - .05) / .4)))
        c = c + (P - c) * max(0, 1 - (p - Vector((m[0] + .05, m[1], m[2] + dz))).length / .10) * .9; c = c + (P - c) * max(0, 1 - (p - Vector((-.52, 0, .58 + dz))).length / .16) * .9
        if z < .10 and not lie: c = D
        cols.append(np.clip(c, 0, 1))
    k.bmesh(me, PLAIN, 0, Matrix(), cols); H = Vector((h[0], h[1], h[2] + dz)); d = (Vector(m) - Vector(h)).normalized(); sd = Vector((0, 0, 1)).cross(d).normalized(); up = d.cross(sd)
    for s in (-1, 1): a = H + sd * s * .075 + up * .10 - d * .06; c = a + sd * s * .13 + up * .05; k.rod(a, c, .024, PLAIN, 0xd8ccb0, 7, .018); k.rod(c, c + sd * s * .03 + up * .10 + d * .03, .018, PLAIN, 0xc8b898, 7, .004); e = H + d * .10 + sd * s * .105 + up * .045; k.rod(e - sd * s * .02, e + sd * s * .012, .019, PLAIN, 0x0c0a08, 8, .012); e = Vector((m[0], m[1], m[2] + dz)) + d * .085 + sd * s * .032 + up * .012; k.rod(e - d * .02, e, .013, PLAIN, 0x2a1a16, 6)
    nk = Vector((.78, .05, (1.02 if pose == 'graze' else 1.0) + dz)); k.rod(nk, nk - Vector((0, 0, .15)), .045, SHEET, 0xd8b060, 10, .075); k.done(name, .6)
def cabin():                                               # gondola cabin, hanger up to the rope at the origin
    k = Kit(); bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (1.95, 2.15, 1.95); bpy.ops.object.transform_apply(); m = o.modifiers.new('b', 'BEVEL'); m.width = .30; m.segments = 4; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); z0 = -3.75
    k.bmesh(me, PLAIN, 0xc01820, Matrix.Translation((0, 0, z0)))
    for s in range(4): M = Matrix.Translation((0, 0, z0)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Z'); d = 2.15 if s % 2 == 0 else 1.95; w = 1.35 if s % 2 == 0 else 1.5; k.box(w, .03, 1.0, 0, -d / 2 - .012, -.28, GLASS, 0x101820, M=M, cut=9, skip='b'); k.box(.04, .04, 1.0, 0, -d / 2 - .02, -.28, PLAIN, 0x202224, M=M, cut=9, skip='b'); k.box(w, .02, .10, 0, -d / 2 - .012, -.62, PLAIN, 0xf2f2ee, M=M, cut=9, skip='b')
    k.box(1.2, 1.3, .16, 0, 0, z0 + .96, SHEET); 
    for s in (-1, 1): k.rod((0, s * .45, z0 + 1.1), (0, s * .12, z0 + 1.9), .045, PLAIN, 0x5a6064)
    k.rod((0, 0, z0 + 1.8), (0, 0, -.1), .055, PLAIN, 0x5a6064); k.box(.22, .8, .2, 0, 0, -.12, SHEET); k.text('NIEDERHORN', .20, -.62, -1.10, z0 - .60 - .20, 0xffffff); k.done('cabin', 1)
def pylon():                                               # 20 m tube mast; its head sits 3 m under the origin rope line. x across the line
    k = Kit(); k.rod((0, 0, -26), (0, 0, .3), .62, PLAIN, 0x9aa49c, 16, .38); k.box(7.4, .42, .5, 0, 0, .2, PLAIN, 0x8a948c)
    for s in (-1, 1):
        k.box(.5, 3.2, .22, s * 3, 0, -.18, PLAIN, 0x707a74); [k.rod((s * 3 - .09, -1.3 + i * .52, -.12), (s * 3 + .09, -1.3 + i * .52, -.12), .21, PLAIN, 0x26282a, 12) for i in range(6)]; k.box(.7, 3.6, .05, s * 3.9, 0, -.4, SHEET); k.rod((s * 1, 0, .7), (s * 3.2, 0, 1.6), .06, PLAIN, 0x8a948c, 6); k.rod((s * 3.2, 0, 1.6), (s * 3.2, 0, .6), .06, PLAIN, 0x8a948c, 6)
    for i in range(60): k.box(.45, .035, .035, 0, -.62, -25 + i * .42, PLAIN, 0x70787a, cut=9)
    for s in (-1, 1): k.rod((s * .22, -.62, -25.2), (s * .22, -.56, .2), .022, PLAIN, 0x70787a, 5)
    k.done('pylon', 1)
def glider():                                              # paraglider, heading -y, the pilot at the origin
    k = Kit(); n = 26; prof = [(0, .0), (.05, .055), (.22, .10), (.5, .085), (1, .0), (.5, -.012), (.05, -.03)]; A = [(i / n - .5) * 2 for i in range(n + 1)]; C = [0xf06a10, 0xf06a10, 0xf4f0e6, 0x1d6fb8]
    def P(t, j): a = t * 1.05; ch = 2.7 * math.sqrt(max(.03, 1 - t * t * .93)); u, h = prof[j]; r = 5.6; c = Vector((math.sin(a) * r, (u - .32) * ch - .3, 7.4 - r * .95 + math.cos(a) * r * .95)); return c + Vector((math.sin(a), 0, math.cos(a))) * h * ch
    for i in range(n):
        t = C[0 if abs(A[i] + 1 / n) < .30 else 2 if abs(A[i] + 1 / n) < .5 else 3 if abs(A[i] + 1 / n) < .8 else 1]
        for j in range(len(prof)): q = (j + 1) % len(prof); k.quad(P(A[i], j), P(A[i], q), P(A[i + 1], q), P(A[i + 1], j), PLAIN, t, cut=9)
    for i in range(1, n, 2):
        for j in (1, 3): k.rod((.22 if A[i] > 0 else -.22, 0, .75), P(A[i], j), .007, PLAIN, 0x303030, 3)
    me = remesh([((0, .12, .25), (0, .05, .62), .17, .15), ((0, -.02, .80), (0, -.02, .84), .115, .115), ((-.17, .05, .60), (-.24, -.08, .82), .06, .05), ((.17, .05, .60), (.24, -.08, .82), .06, .05), ((-.10, .1, .2), (-.12, -.42, .22), .09, .075), ((.10, .1, .2), (.12, -.42, .22), .09, .075), ((-.12, -.42, .22), (-.12, -.62, -.1), .07, .05), ((.12, -.42, .22), (.12, -.62, -.1), .07, .05), ((0, .28, .22), (0, .30, .55), .17, .14)], .05, 900)
    k.bmesh(me, PLAIN, 0, Matrix(), [lin(0xf2f2ee) if v.co.z > .74 else lin(0x20242a) if v.co.y > .14 else lin(0x1d4f8a) if v.co.z > .32 else lin(0x30343a) for v in me.vertices]); k.done('glider', .5)
if __name__ == '__main__':
    reset(); only = sys.argv[1:]
    J = dict(berghaus=berghaus, chalet=lambda: chalet('chalet', 24.4, 21.4, 3, 0x2f5a3a), farm=lambda: chalet('farm', 13, 17, 2, 0x8c2a20), link=link, station=station, tower=tower, solar=solar, hut=hut, signpost=signpost, fence=fence, bench=bench, cow0=lambda: cow('cow0', 'graze', 1), cow1=lambda: cow('cow1', 'stand', 2), cow2=lambda: cow('cow2', 'lie', 4), cow3=lambda: cow('cow3', 'graze', 7), cabin=cabin, pylon=pylon, glider=glider)
    for n, f in J.items():
        if not only or n in only: f()
    head, blob, off = {}, [], 0
    for n, (r, F) in OUTM.items():
        q = [off, len(r)]; b = r.tobytes(); blob.append(b); off += len(b); i = F.astype('<u4').tobytes(); q += [off, F.size]; blob.append(i); off += len(i); head[n] = q + [float(np.abs(r['p']).max())]
    t = '' if not only else '_part'; import gzip; open(OUT + f'summit{t}.gz', 'wb').write(gzip.compress(b''.join(blob), 9)); json.dump(head, open(OUT + f'summit{t}.json', 'w')); print(off // 1024, 'KB')
