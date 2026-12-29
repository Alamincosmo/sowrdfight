"""Reads back the small one-mesh glb files that pack.py and build_hero.py write."""
import json, struct
import numpy as np
def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); blob = b[28 + n:]
    kind = {5126: '<f4', 5121: 'u1', 5123: '<u2'}; width = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
    def get(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = width[a['type']]
        q = np.frombuffer(blob, kind[a['componentType']], a['count'] * w, v['byteOffset']); return q.reshape(-1, w).copy() if w > 1 else q.copy()
    p = g['meshes'][0]['primitives'][0]
    return {k: get(i) for k, i in p['attributes'].items()}, get(p['indices']).reshape(-1, 3), g['asset'].get('copyright', '')
