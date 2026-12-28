"""quick look at a packed mesh with its atlas"""
import sys; from kit import *; import json
def load(f, k): h = json.load(open(OUT + f + '.json'))[k]; b = open(OUT + f + '.bin', 'rb').read(); r = np.frombuffer(b, [('p', '<f4', 3), ('n', 'i1', 4), ('t', '<u2', 2)], h[1], h[0]); return r, np.frombuffer(b, '<u4', h[3], h[2]).reshape(-1, 3)
