"""kit container: a JSON list of meshes and one buffer. Vertex = pos f32x3, normal s8x3 + occlusion s8, uv u16x2 (20 bytes); index u32"""
import numpy as np, json
def save(path, meshes):
    """meshes: {name: (pos, nor, ao, uv, tri)}"""
    head, blob, off = {}, [], 0
    def add(b):
        nonlocal off; o = off; blob.append(b); off += len(b); return o
    for k, (p, n, a, t, i) in meshes.items():
        m = len(p); r = np.zeros(m, [('p', '<f4', 3), ('n', 'i1', 4), ('t', '<u2', 2)]); r['p'] = p; n = np.asarray(n) / np.maximum(np.linalg.norm(n, axis=1), 1e-6)[:, None]
        r['n'] = np.round(np.c_[n, np.clip(a, 0, 1)] * 127); r['t'] = np.round(np.clip(t, 0, 1) * 65535); i = np.asarray(i, '<u4').ravel(); head[k] = [add(r.tobytes()), m, add(i.tobytes()), len(i)]; print(k, m, 'vertices', len(i) // 3, 'triangles')
    open(path + '.bin', 'wb').write(b''.join(blob)); json.dump(head, open(path + '.json', 'w'))
