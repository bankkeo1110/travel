"""Norway spruce boughs with every needle modelled, rendered to one card atlas: data/kit/spruce.webp"""
from kit import *
import sys
rng = np.random.default_rng(4)
def needles(A, B, dens, L, up, wood, young):
    """A->B twig axes (n,3); returns verts, faces, colours of thin needle blades all round the twig"""
    ln = np.linalg.norm(B - A, axis=1); k = np.maximum(2, (ln * dens).astype(int)); i = np.repeat(np.arange(len(A)), k); n = len(i); t = rng.random(n)[:, None]
    d = (B - A)[i] / ln[i][:, None]; p = A[i] + (B - A)[i] * t; r = rng.normal(size=(n, 3)); r -= (r * d).sum(1)[:, None] * d; r /= np.linalg.norm(r, axis=1)[:, None]; r[:, 2] += up; r /= np.linalg.norm(r, axis=1)[:, None]
    q = r * .78 + d * .62; q /= np.linalg.norm(q, axis=1)[:, None]; l = L * (.75 + .4 * rng.random(n))[:, None]; s = np.cross(q, rng.normal(size=(n, 3))); s /= np.linalg.norm(s, axis=1)[:, None]; w = .0017
    v = np.stack([p - s * w, p + s * w, p + q * l + s * w * .45, p + q * l - s * w * .45], 1).reshape(-1, 3); f = np.arange(n * 4).reshape(-1, 4)
    a, b, c = lin(0x2c4a22), lin(0x4d7034), lin(0x8a9a4a); h = rng.random(n)[:, None]; col = a + (b - a) * h; tip = np.clip((t - .55) * 2.2, 0, 1) * young[i][:, None]; col = col * (1 - tip) + c * tip; dead = rng.random(n)[:, None] < .025; col = np.where(dead, lin(0x7a5a34), col)
    # the twig itself, three-sided
    e = np.cross(d_ := (B - A) / ln[:, None], [0, .3, 1.]); e /= np.linalg.norm(e, axis=1)[:, None]; g = np.cross(d_, e); R = wood[:, None]; tw = np.concatenate([np.stack([A + R * (e * math.cos(x) + g * math.sin(x)) for x in (0, 2.09, 4.19)], 1), np.stack([B + R * .6 * (e * math.cos(x) + g * math.sin(x)) for x in (0, 2.09, 4.19)], 1)], 1).reshape(-1, 3)
    o = np.arange(len(A))[:, None] * 6 + len(v); tf = np.concatenate([o + np.array([[j, (j + 1) % 3, (j + 1) % 3 + 3, j + 3]]) for j in range(3)])
    return np.concatenate([v, tw]), np.concatenate([f, tf]), np.concatenate([np.repeat(col, 4, 0), np.tile(lin(0x5a4330), (len(tw), 1))])
def bough(side, seed, full):
    """bough along +x, one unit long. side: seen from the side with its twigs hanging (z down), else from above"""
    global rng; rng = np.random.default_rng(seed); A, B, W, Y = [], [], [], []
    def seg(p, d, L, bend, wood, young, parts=5):
        for j in range(parts):
            q = p + d * L / parts; A.append(p); B.append(q); W.append(wood * (1 - .7 * j / parts)); Y.append(young * (j / parts)); p = q; d = d + bend / parts + rng.normal(size=3) * .05; d /= np.linalg.norm(d)
    ax = [np.array([x, .012 * math.sin(x * 7 + seed), (.02 * math.sin(x * 4) if side else 0)]) for x in np.linspace(0, .97, 15)]
    for a, b in zip(ax, ax[1:]): A.append(a); B.append(b); W.append(.011 * (1.05 - a[0])); Y.append(a[0])
    n = 34 if full else 26
    for i in range(n):
        x = .05 + .9 * i / n + rng.random() * .01; o = ax[0] + (ax[-1] - ax[0]) * x; o[1] = .012 * math.sin(x * 7 + seed); sg = 1 if i % 2 else -1; env = (math.sin(min(1, x * 1.9) * math.pi / 2) ** .8) * (1 - x) ** .62 * 1.12 + .05
        if side:
            L = (.235 if full else .165) * env * (.6 + .7 * rng.random()); seg(o, np.array([.42, rng.normal() * .3, -.8]), L, np.array([.05, 0, -.45]), .0045, .8)
            for _ in range(2): seg(o + [rng.random() * .02, 0, 0], np.array([.8, rng.normal() * .5, .1 - rng.random() * .5]), L * .45, np.array([.1, 0, -.5]), .003, 1, 3)
        else:
            L = .215 * env * (.8 + .4 * rng.random()); d = np.array([.62, sg * .78, 0]); seg(o, d, L, np.array([.35, 0, 0]), .005, .9)
            m = int(3 + L * 26)
            for j in range(m):
                t = (j + .6) / m; b = o + d * L * t * .95 + np.array([.10 * t * t * L, 0, 0]); s2 = 1 if j % 2 else -1; seg(b, np.array([.62 + .3 * s2, sg * (.62 - .55 * s2 * .6), 0]) , L * .42 * (1 - t * .75) * (.7 + .5 * rng.random()), np.array([.2, 0, 0]), .0025, 1, 3)
    A, B = np.array(A), np.array(B); d = 1500 if not side else 1700
    return needles(A, B, d, .021, .25, np.array(W), np.array(Y))
if __name__ == '__main__':
    rows = [(0, 1, 1, 256), (0, 2, 0, 256), (1, 3, 1, 224), (1, 4, 0, 160)]; out = []
    for i, (side, seed, full, h) in enumerate(rows):
        s = reset(40); v, f, c = bough(side, seed, full); o = mesh('b', v, f, c); print(len(f), 'needles', v.min(0), v.max(0)); hh = h / 1024
        if side: ortho(.5, -hh / 2 + .035, 1, 1024, h, 'side')
        else: ortho(.5, 0, 1, 1024, h)
        im = shoot(f'b{i}', flat('c', 'col', .05, .85)); out.append(im)
    # bark strip: plates of grey-brown
    g = np.random.default_rng(9); n = lambda a, b: cv2.resize(g.random((b, a)).astype(np.float32), (1024, 128), interpolation=cv2.INTER_CUBIC); k = n(16, 12) * .5 + n(60, 40) * .35 + n(200, 100) * .25; k = np.clip((k - .3) * 1.6, 0, 1)[..., None]; bark = lin(0x3a2f28)[::-1] * (1 - k) + lin(0x8d7e70)[::-1] * k; out.append(np.dstack([bark, np.ones((128, 1024))]).astype(np.float32))
    a = np.concatenate(out); a = bleed(a); a[..., :3] = srgb(a[..., :3]); print(a.shape); import os; os.makedirs(OUT, exist_ok=True); cv2.imwrite(OUT + 'spruce.webp', (a * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
    b = np.full_like(a[..., :3], .75); cv2.imwrite('/tmp/b.png', ((a[..., :3] * a[..., 3:] + b * (1 - a[..., 3:])) * 255).astype(np.uint8)); print(a[..., :3][a[..., 3] > .5].mean(0)[::-1])
