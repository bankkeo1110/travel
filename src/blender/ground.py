"""Alpine turf, trail gravel (tiles seen from above) and plant cards (seen from the side): data/tex/turf*, trail*, data/kit/plants.webp"""
from kit import *
g = np.random.default_rng(12); TAU = 2 * math.pi
def ribbon(P, dirs, H, bend, W, cols, n=4, fold=.0, tipw=.12):
    """bent blades: root P (m,3), heading, height, sideways reach, width, colours root and tip"""
    m = len(P); t = np.linspace(0, 1, n + 1)[None, :, None]; d = np.stack([np.cos(dirs), np.sin(dirs), 0 * dirs], 1)[:, None]; s = np.stack([-np.sin(dirs), np.cos(dirs), 0 * dirs], 1)[:, None]
    c = P[:, None] + d * (t ** 1.7) * bend[:, None, None] + np.array([0, 0, 1.]) * (H[:, None, None] * (t - .22 * (bend / np.maximum(H + bend, .001))[:, None, None] * t ** 3)); w = W[:, None, None] * (1 - (1 - tipw) * t ** 1.6)
    v = np.stack([c - s * w, c + s * w], 2).reshape(-1, 3); k = np.arange(m)[:, None, None] * (2 * (n + 1)) + np.arange(n)[None, :, None] * 2; f = (k + np.array([0, 1, 3, 2])).reshape(-1, 4)
    a, b = cols; col = (a[:, None] * (1 - t) + b[:, None] * t)[:, :, None].repeat(2, 2).reshape(-1, 3); return v, f, col
def leaves(C, N, heading, R, asp, col, lobes=0):
    """flat rounded leaves of 8 corners as two quads and a middle one"""
    m = len(C); N = N / np.linalg.norm(N, axis=1)[:, None]; h = np.stack([np.cos(heading), np.sin(heading), 0 * heading], 1); x = h - (h * N).sum(1)[:, None] * N; x /= np.linalg.norm(x, axis=1)[:, None]; y = np.cross(N, x); a = np.linspace(0, TAU, 12, endpoint=False) + TAU / 24
    r = 1 + (lobes and .16 * np.cos(a * lobes)); q = C[:, None] + R[:, None, None] * (x[:, None] * (np.cos(a) * r)[None, :, None] + y[:, None] * (np.sin(a) * r)[None, :, None] * asp + N[:, None] * (.12 * np.cos(2 * a))[None, :, None])
    k = np.arange(m)[:, None] * 12; f = np.concatenate([k + np.array([[i, i + 1, 10 - i, (11 - i) % 12]]) for i in range(5)]); return q.reshape(-1, 3), f, np.repeat(col, 12, 0) * np.tile(.85 + .3 * np.cos(a) ** 2, m)[:, None]
def join(parts):
    V, F, C, o = [], [], [], 0
    for v, f, c in parts: V.append(v); F.append(f + o); C.append(c); o += len(v)
    return np.concatenate(V), np.concatenate(F), np.concatenate(C)
def mixc(m, *hx): p = np.array([lin(h) for h in hx]); i = g.integers(0, len(p), m); j = g.integers(0, len(p), m); t = g.random(m)[:, None]; return (p[i] * t + p[j] * (1 - t)) * (.75 + .5 * g.random(m))[:, None]
def wrap(v, f, c, T, pad=.16):
    out = [(v, f, c)]; cen = v[f[:, 0]]
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            if dx or dy:
                q = cen + [dx * T, dy * T, 0]; k = (np.abs(q[:, 0] - T / 2) < T / 2 + pad) & (np.abs(q[:, 1] - T / 2) < T / 2 + pad)
                if k.any(): u, i = np.unique(f[k], return_inverse=True); out.append((v[u] + [dx * T, dy * T, 0], i.reshape(-1, 4), c[u]))
    return join(out)
def tile(name, parts, T, px, soil, ao, nk):
    s = reset(36); v, f, c = wrap(*join(parts), T); mesh('g', v, f, c); a = np.linspace(-.2, T + .2, 200); X, Y = np.meshgrid(a, a); n = 200; k = np.arange((n - 1) * n).reshape(n - 1, n)[:, :-1].ravel()[:, None]
    z = sum(.004 / q * np.sin(TAU * (q * X / T + p)) * np.sin(TAU * (q * Y / T + p * 1.7)) for q, p in ((2, .1), (3, .5), (7, .3))); mesh('s', np.c_[X.ravel(), Y.ravel(), z.ravel()], k + np.array([[0, 1, n + 1, n]]), np.tile(soil, (n * n, 1)))
    ortho(T / 2, T / 2, T, px, px); c = shoot(name, flat('c', 'col', .07, ao))[..., :3]; nn = shoot(name + 'n', flat('n', 'nor'), 16)[..., :3]
    lo = cv2.GaussianBlur(np.tile(c, (3, 3, 1)), (0, 0), px / 9)[px:2 * px, px:2 * px]; c = c / lo * lo.mean((0, 1))     # even out what would show as a repeating pattern
    # layer convention: mean colour stands in the shader; normals: r = x, g = z of the map (south)
    q = nn[..., ::-1] * 2 - 1; q[..., 2] = np.abs(q[..., 2]); q = q * [nk, nk, 1]; q /= np.linalg.norm(q, axis=2)[..., None]; print(name, 'mean linear rgb', c.mean((0, 1))[::-1].round(4))
    nm = np.dstack([q[..., 2], -q[..., 1], q[..., 0]]) * .5 + .5; T_ = OUT + '../tex/'
    cv2.imwrite(T_ + name + '.jpg', (srgb(c) * 255).astype(np.uint8), [1, 86]); cv2.imwrite(T_ + name + '_n.jpg', (np.clip(nm, 0, 1) * 255).astype(np.uint8), [1, 84])
def at(m, T): return np.c_[g.random((m, 2)) * T, np.zeros(m)]
def turf():
    T = 2.3; m = 120000; P = at(m, T); cl = np.sin(P[:, 0] * TAU * 3 / T) * np.sin(P[:, 1] * TAU * 4 / T + 1) + np.sin(P[:, 0] * TAU * 7 / T + 2) * np.sin(P[:, 1] * TAU * 6 / T); H = (.035 + .05 * g.random(m)) * (1 + .3 * cl); dry = g.random(m) < .10
    a = mixc(m, 0x3e5220, 0x4c6428, 0x35491d); b = mixc(m, 0x6d8a38, 0x7f9a44, 0x5b7a30, 0x93a552); b[dry] = mixc(dry.sum(), 0xb8a468, 0xa08c52); parts = [ribbon(P, g.random(m) * TAU, H, H * (.5 + 1.1 * g.random(m)), .0016 + .0013 * g.random(m), (a, b))]
    m = 700; C = at(m, T); C[:, 2] = .035 + .03 * g.random(m); hd = g.random(m) * TAU                    # clover
    for k in range(3): h = hd + k * TAU / 3; parts.append(leaves(C + np.c_[np.cos(h), np.sin(h), 0 * h] * .0085, np.c_[g.normal(size=(m, 2)) * .25, np.ones(m)], h, .0085 + .003 * g.random(m), .85, mixc(m, 0x4d7a35, 0x5f8d44, 0x3f682c)))
    m = 110; C = at(m, T); C[:, 2] = .045 + .02 * g.random(m); parts.append(leaves(C, np.c_[g.normal(size=(m, 2)) * .2, np.ones(m)], g.random(m) * TAU, .017 + .012 * g.random(m), .95, mixc(m, 0x5a8040, 0x6b9150), 7))   # lady's mantle
    m = 60; C = at(m, T)                                                                                  # dandelion and plantain rosettes
    for k in range(8): h = g.random(m) * TAU; parts.append(ribbon(C + [0, 0, .02], h, .025 + .02 * g.random(m), .06 + .05 * g.random(m), .006 + .005 * g.random(m), (mixc(m, 0x47682b), mixc(m, 0x6e9440)), tipw=.35))
    tile('turf', parts, T, 1024, lin(0x2e2a18), .8, .8)
def rock(m, T, r0, r1, pw, cols, z):
    C = at(m, T); R = r0 + (r1 - r0) * g.random(m) ** pw; o = np.argsort(R); C, R = C[o], R[o]; b = np.array([[x, y, zz] for zz in (-.6, .1, .62) for x, y in [(math.cos(a), math.sin(a)) for a in np.linspace(0, TAU, 8, endpoint=False)]]); b[16:, :2] *= .58; b[:8, :2] *= .9; col = mixc(m, *cols)
    sc = np.c_[1 + .5 * g.random(m), np.ones(m), .55 + .4 * g.random(m)]; v = b[None] * (1 + .3 * (g.random((m, 24, 1)) - .5)) * sc[:, None] * R[:, None, None]; a = g.random(m) * TAU; c, s = np.cos(a)[:, None], np.sin(a)[:, None]; v = np.stack([v[..., 0] * c - v[..., 1] * s, v[..., 0] * s + v[..., 1] * c, v[..., 2] + v[..., 0] * .25 * np.sin(a)[:, None]], 2) + C[:, None] + [0, 0, z]
    k = np.arange(m)[:, None] * 24; f = np.concatenate([k + np.array([[l + j, l + (j + 1) % 8, l + 8 + (j + 1) % 8, l + 8 + j]]) for l in (0, 8) for j in range(8)] + [k + np.array([[16, 17, 18, 19]]), k + np.array([[16, 19, 20, 23]]), k + np.array([[20, 21, 22, 23]])]); return v.reshape(-1, 3), f, np.repeat(col, 24, 0) * (.85 + .3 * g.random((m * 24, 1)))
def trail():
    T = 1.9; grey = (0xb5aa98, 0x9c9384, 0xc7bfae, 0x8b8072, 0xa3937c); parts = [rock(26000, T, .0015, .006, 1.5, grey + (0x8a7456,), .001), rock(1900, T, .006, .017, 2, grey, .001), rock(90, T, .016, .036, 2, grey, -.003)]
    m = 900; P = at(m, T); parts.append(ribbon(P, g.random(m) * TAU, .01 + .02 * g.random(m), .03 + .03 * g.random(m), .0012 + .001 * g.random(m), (mixc(m, 0x5a5a30), mixc(m, 0x8a9450, 0xb8a468)))); tile('trail', parts, T, 1024, lin(0x7d6a50), .8, .75)
def flower(P, R, petals, n, asp, eye, er, tilt=.5):
    m = len(P); out = []; N = np.c_[g.normal(size=m) * .35, -np.ones(m) * tilt, np.ones(m) * .8]; N /= np.linalg.norm(N, axis=1)[:, None]; hd = g.random(m) * TAU
    for k in range(n): h = hd + k * TAU / n; x = np.c_[np.cos(h), np.sin(h), 0 * h]; x -= (x * N).sum(1)[:, None] * N; x /= np.linalg.norm(x, axis=1)[:, None]; out.append(leaves(P + x * R[:, None] * .55, N + x * -.25, h, R * .5, asp, mixc(m, *petals)))
    out.append(leaves(P + N * .003, N, hd, R * er, 1, mixc(m, *eye))); return out
def stems(P, top, col): d = top - P; h = np.arctan2(d[:, 1], d[:, 0]); m = len(P); return ribbon(P, h, d[:, 2] * 1.08, np.hypot(d[:, 0], d[:, 1]), np.full(m, .0012), (mixc(m, col), mixc(m, col)), tipw=.8)
def disc(m, r): a, q = g.random(m) * TAU, np.sqrt(g.random(m)) * r; return np.c_[np.cos(a) * q, np.sin(a) * q, np.zeros(m)]
def tuft(m, r, h, dry=.12, w=.0016, lean=.5):
    P = disc(m, r); H = h * (.45 + .6 * g.random(m)) * (1 - .45 * np.hypot(P[:, 0], P[:, 1]) / r); hd = np.arctan2(P[:, 1], P[:, 0]) + g.normal(size=m) * .9; b = mixc(m, 0x6d8a38, 0x86a04a, 0x5f8034, 0x9aab58); k = g.random(m) < dry; b[k] = mixc(k.sum(), 0xc4b27a, 0xa89458); return ribbon(P, hd, H, H * lean * (.3 + g.random(m)), w * (.8 + .7 * g.random(m)), (mixc(m, 0x3e5220, 0x4a6126), b))
def heads(m, r, h): b = disc(m, r); t = b * 1.5 + np.c_[g.normal(size=(m, 2)) * .03, h * (.7 + .35 * g.random(m))]; return b, t
def plants():
    """eight cells, .36 m wide each, .36 m high"""
    W = .36; cells = []
    def grass_heads():
        b, t = heads(34, .07, .30); o = [stems(b, t, 0x9aa05a)]
        for i in range(34): k = 26; z = np.linspace(-.035, .012, k); o.append(ribbon(t[i] + np.c_[np.zeros((k, 2)), z], g.random(k) * TAU, np.full(k, .010), np.full(k, .006), np.full(k, .0011), (mixc(k, 0x9a8a5a), mixc(k, 0xc9b685, 0xa8926a)), 2))
        return o
    cells.append([tuft(520, .15, .13)]); cells.append([tuft(420, .13, .20, .2)] + grass_heads())
    b, t = heads(17, .10, .22); cells.append([tuft(330, .15, .11), stems(b, t, 0x5f7a38)] + flower(t, np.full(17, .0125), (0xf2c414, 0xe8b010, 0xf7d630), 5, .95, (0xc09018,), .35))
    b, t = heads(11, .10, .25); cells.append([tuft(330, .15, .11), stems(b, t, 0x5f7a38)] + flower(t, np.full(11, .018), (0xf4f2ea, 0xe8e6de), 14, .34, (0xe2a818, 0xc88c10), .34))
    b, t = heads(12, .09, .085); cells.append([tuft(360, .15, .085), stems(b, t, 0x4f6a30)] + flower(t, np.full(12, .020), (0x3a4a9c, 0x4a5cb0, 0x323e88), 5, .8, (0x20285a,), .3, .8))
    b, t = heads(20, .11, .17); o = [tuft(330, .15, .10), stems(b, t, 0x5f7a38)]
    for i in range(20): k = 60; q = g.normal(size=(k, 3)); q /= np.linalg.norm(q, axis=1)[:, None]; q[:, 2] = np.abs(q[:, 2]) - .15; o.append(ribbon(t[i] + q * .006, np.arctan2(q[:, 1], q[:, 0]), q[:, 2] * .008 + .002, np.full(k, .005), np.full(k, .0012), (mixc(k, 0xe0b0c0), mixc(k, 0xc0447c, 0xd86c9c, 0xb03a70)), 2))
    m = 44; C = disc(m, .13); C[:, 2] = .03 + .07 * g.random(m); hd = g.random(m) * TAU
    for k in range(3): h = hd + k * TAU / 3; o.append(leaves(C + np.c_[np.cos(h), np.sin(h), 0 * h] * .010, np.c_[g.normal(size=m) * .4, -np.ones(m) * .6, np.ones(m)], h, np.full(m, .011), .8, mixc(m, 0x4d7a35, 0x5f8d44)))
    cells.append(o)
    m = 40; C = disc(m, .13); C[:, 2] = .04 + .09 * g.random(m); cells.append([tuft(240, .15, .10), stems(disc(m, .05), C, 0x5a7a3c), leaves(C, np.c_[g.normal(size=m) * .4, -np.ones(m) * .6, np.ones(m)], g.random(m) * TAU, .02 + .012 * g.random(m), .95, mixc(m, 0x5a8040, 0x6b9150, 0x7ba05c), 7)])
    o = [tuft(200, .15, .09)]; st = disc(5, .06)                                                            # white hellebore: pleated leaves up a stout stem
    for p in st:
        k = 13; z = np.linspace(.02, .24, k); o.append(ribbon(p + np.c_[np.zeros((k, 2)), z], np.arange(k) * 2.4 + g.random() * 6, .075 - z * .12, .085 - z * .2, .021 - z * .045, (mixc(k, 0x4a6a2c, 0x56783a), mixc(k, 0x86a45a, 0x789850)), 6, tipw=.05)); o.append(ribbon(np.array([p]), np.array([0.]), np.array([.3]), np.array([.01]), np.array([.004]), (mixc(1, 0x6a8a48), mixc(1, 0xb0b878))))
    cells.append(o); ims = []
    for i, p in enumerate(cells):
        reset(48); v, f, c = join(p); mesh('p', v, f, c); ortho(0, W / 2 - .004, W, 512, 512, 'side'); ims.append(shoot(f'p{i}', flat('c', 'col', .06, .8)))
    a = np.concatenate([np.concatenate(ims[:4], 1), np.concatenate(ims[4:], 1)]); a = bleed(a); a[..., :3] = srgb(a[..., :3]); cv2.imwrite(OUT + 'plants.webp', (a * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84]); cv2.imwrite('/tmp/p.png', ((a[..., :3] * a[..., 3:] + .8 * (1 - a[..., 3:])) * 255).astype(np.uint8)[::2, ::2])
if __name__ == '__main__':
    import sys
    for f in sys.argv[1:] or ('turf', 'trail', 'plants'): globals()[f]()
