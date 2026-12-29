"""Writes a small glb with one mesh and no textures. Used by the build scripts for the warlord and his mace."""
import json, struct
import numpy as np
def split(me):
    """Corner data of a Blender mesh, merged where corners are equal: vertex index, normal, uv, triangles."""
    me.calc_loop_triangles()
    lv = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
    ln = np.array([q.vector for q in me.corner_normals]); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    rows = np.concatenate([lv[:, None], np.round(ln, 2), np.round(uv, 5)], 1); _, first, inv = np.unique(rows, axis=0, return_index=True, return_inverse=True)
    tri = np.array([list(t.loops) for t in me.loop_triangles])
    return lv[first], ln[first], np.stack([uv[first, 0], 1 - uv[first, 1]], 1), inv.reshape(-1)[tri]
def write(path, pos, nor, uv, idx, joints=None, weights=None, note='', color=None):
    A = {'POSITION': pos.astype('<f4'), 'NORMAL': nor.astype('<f4'), 'TEXCOORD_0': uv.astype('<f4')}
    if joints is not None:
        w = np.round(weights * 255).astype(int); w[:, 0] += 255 - w.sum(1)   # byte weights have to add up to 255
        A['JOINTS_0'] = joints.astype('u1'); A['WEIGHTS_0'] = w.astype('u1')
    if color is not None: A['COLOR_0'] = np.round(np.clip(np.c_[color, np.ones(len(color))], 0, 1) * 255).astype('u1')
    blob, views, acc = b'', [], []
    for k, a in [*A.items(), ('i', idx.astype('<u2'))]:
        one = k == 'i'
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=34963 if one else 34962))
        d = dict(bufferView=len(views) - 1, componentType=5123 if one else 5121 if k in ('JOINTS_0', 'WEIGHTS_0', 'COLOR_0') else 5126, count=a.size if one else len(a), type='SCALAR' if one else f'VEC{a.shape[1]}')
        if k == 'POSITION': d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        if k in ('WEIGHTS_0', 'COLOR_0'): d['normalized'] = True
        acc.append(d); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
    g = dict(asset=dict(version='2.0', copyright=note), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)], buffers=[dict(byteLength=len(blob))], bufferViews=views, accessors=acc,
             meshes=[dict(primitives=[dict(attributes={k: q for q, k in enumerate(A)}, indices=len(A))])])
    js = json.dumps(g).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(path, len(pos), 'verts', len(idx), 'tris')
