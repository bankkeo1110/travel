"""Ten tiling materials for the props, 512 px each: height and colour fields -> data/kit/mat.jpg, mat_n.jpg (stacked)"""
from kit import *
S = 512; g = np.random.default_rng(3); y, x = np.mgrid[0:S, 0:S] / S
def nz(fx, fy, oct=4, seed=0):
    r = np.random.default_rng(seed); o = np.zeros((S, S)); a = 1; t = 0
    for k in range(oct):
        w, h = min(S, fx << k), min(S, fy << k); q = r.random((h, w)).astype(np.float32); q = np.tile(q, (3, 3)); q = cv2.resize(q, (S * 3, S * 3), interpolation=cv2.INTER_CUBIC)[S:2 * S, S:2 * S]; o += a * q; t += a; a *= .55
    return np.clip(o / t, 0, 1)
def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
def rnd(i, k=1.): return np.modf(np.abs(np.sin((i + 1) * 12.9898 * k) * 43758.5453))[0]
def out(h, c, k): # height in tile units
    H = np.pad(h, 1, mode='wrap'); dx = (H[1:-1, 2:] - H[1:-1, :-2]) * S / 2; dy = (H[2:, 1:-1] - H[:-2, 1:-1]) * S / 2; n = np.dstack([-dx * k, -dy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2)[..., None]
    ao = np.ones_like(h); T = np.tile(h, (3, 3)).astype(np.float32)
    for s in (3, 9, 22): ao *= np.clip(1 - 16 * k * np.maximum(cv2.GaussianBlur(T, (0, 0), s)[S:2 * S, S:2 * S] - h, 0), .35, 1)
    return srgb(c * ao[..., None]), n * .5 + .5
def boards(n, gap, dark, light, vertical, seed, beam=0):
    u = y if vertical else x; v = x if vertical else y; i = np.floor(v * n); f = v * n - i; off = rnd(i + seed); joint = np.abs(((u + off) % 1) - .5) < .0025
    gr = nz(5, 90, 4, seed) if not vertical else nz(90, 5, 4, seed); kn = nz(26, 34, 1, seed + 5); e = np.minimum(f, 1 - f) * 2; prof = np.clip(e / gap, 0, 1); prof = prof ** .5 if beam else np.minimum(prof * 1.6, 1)
    h = prof * .012 * (1 + beam) + gr * .0022 - joint * .006; c = mix(lin(dark), lin(light), np.clip(gr * .9 + (rnd(i + seed, 2.3) - .5) * .55, 0, 1)); c = mix(c, lin(0x1c130c), np.clip((kn - .93) * 9, 0, .55)); return h, c * (.35 + .65 * np.clip(prof * 1.5, 0, 1))[..., None]
L = []
n1 = nz(8, 8, 6, 1); L.append(out(n1 * .004, np.ones((S, S, 3)) * (.82 + .3 * n1)[..., None], 1))                                     # 0 plain: paint, hide, cloth
L.append(out(*boards(12, .10, 0x6b5137, 0xb39a78, True, 7), 1))                                                                        # 1 larch boards, half silvered
L.append(out(*boards(7, .22, 0x2f1c10, 0x74492a, False, 21, 1), 1))                                                                     # 2 sunburnt squared beams
k = 14; row = np.floor(y * k); fx = x * 16 + (row % 2) * .5 + rnd(row) * .3; i = np.floor(fx); f = fx - i; fy = y * k - row; r = rnd((i % 16) + row * 31, 1.7); gp = np.minimum(f, 1 - f) < .05; gr = nz(70, 6, 4, 9)
c = mix(lin(0x57504a), lin(0xa09788), np.clip(gr * .8 + (r - .5) * .7, 0, 1)); c = mix(c, lin(0x6b5a45), np.clip(r * 2 - 1.4, 0, 1)); L.append(out(fy * .022 + r * .004 + gr * .002 - gp * .012, c * (1 - .6 * gp)[..., None] * (.55 + .45 * np.clip(fy * 5, 0, 1))[..., None], 1.0))   # 3 shingles
f = np.minimum((x * 4) % 1, 1 - (x * 4) % 1); d = nz(4, 20, 5, 31); L.append(out(np.exp(-(f / .035) ** 2) * .03 + d * .0012, mix(lin(0x3c4246), lin(0x5c6468), d) , 1))                                   # 4 standing-seam sheet
pts = g.random((46, 2)); q = np.concatenate([pts + [a, b] for a in (-1, 0, 1) for b in (-1, 0, 1)]); wx, wy = x + (nz(14, 14, 3, 4) - .5) * .05, y + (nz(14, 14, 3, 6) - .5) * .05; D = np.hypot((wx[..., None] - q[:, 0]) * .8, (wy[..., None] - q[:, 1]) * 1.5); o = np.sort(D, 2); idx = D.argmin(2) % 46; m = np.clip((o[..., 1] - o[..., 0]) / .035, 0, 1); n2 = nz(24, 24, 4, 8)
c = mix(lin(0x6f685c), lin(0xb7ad9b), np.clip(rnd(idx) * .8 + n2 * .5 - .15, 0, 1)); L.append(out(m ** .5 * .035 + n2 * .008, mix(np.ones((S, S, 3)) * lin(0x8b8374) * .6, c, m), .8))   # 5 rubble masonry
n3 = nz(40, 40, 4, 12); n4 = nz(3, 3, 4, 13); L.append(out(n3 * .006, np.ones((S, S, 3)) * lin(0xd9d2c3) * (.78 + .2 * n4 + .14 * n3)[..., None], 1))                                     # 6 roughcast
L.append(out(*boards(9, .07, 0x7c6a55, 0xb8a58c, False, 40), 1))                                                                       # 7 decking, planks, rails (grain along u)
f1, f2 = np.minimum((x * 12) % 1, 1 - (x * 12) % 1), np.minimum((y * 12) % 1, 1 - (y * 12) % 1); fr = np.minimum(np.minimum((x * 2) % 1, 1 - (x * 2) % 1), np.minimum((y * 1) % 1, 1 - y)); c = np.ones((S, S, 3)) * lin(0x0e1a30); c = np.where((np.minimum(f1, f2) < .05)[..., None], lin(0x2a3850), c); c = np.where((fr < .02)[..., None], lin(0xa8adb0), c); L.append(out((fr < .02) * .004 * 1., c, 1))   # 8 solar cells
L.append(out(nz(10, 10, 6, 50) * .012, mix(lin(0x7a766c), lin(0xb4aea0), nz(6, 6, 6, 51)), 1))                                           # 9 concrete
col, nor = (np.concatenate([l[i] for l in L]) for i in (0, 1)); cv2.imwrite(OUT + 'mat.jpg', (np.clip(col, 0, 1)[..., ::-1] * 255).astype(np.uint8), [1, 86]); cv2.imwrite(OUT + 'mat_n.jpg', (nor[..., ::-1] * 255).astype(np.uint8), [1, 86])
cv2.imwrite('/tmp/m.jpg', np.concatenate([np.concatenate([(np.clip(L[i + j][0], 0, 1)[..., ::-1] * 255).astype(np.uint8) for j in range(5)], 1) for i in (0, 5)])[::2, ::2])
