"""Turns the Meshy hero into a light, skinned model for the game.
blender -b --factory-startup -P tools/build_hero.py -- <in.glb> <out folder>
Game space: x forward, y up, z to his right. The joint list and rest positions must match src/render/model.ts."""
import bpy, sys, json, struct, heapq, os
import numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
S, TRIS, TEX = 0.96, 14000, 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.data.objects if o.type == 'MESH'); me = ob.data
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Blender units (front is -y, his right is -x). Rest joints, right side; the left is mirrored.
SH, EL, WR = np.array([-.18, .055, .53]), np.array([-.345, .035, .325]), np.array([-.50, -.03, .125])
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# Close the right hand round a grip that points forward: fingers roll up round a circle inside the palm.
v = np.array([p.co for p in me.vertices])
d = (WR - EL) / np.linalg.norm(WR - EL); fwd = np.array([0, -1., 0]); fwd -= d * (fwd @ d); fwd /= np.linalg.norm(fwd)
inn = np.cross(d, fwd); inn *= np.sign(inn[0])           # toward his body
r = v - WR; t, i, f = r @ d, r @ inn, r @ fwd
hand = (v[:, 0] < -.4) & (t > 0) & (v[:, 2] < .2)
print('hand', hand.sum(), 't', t[hand].max(), 'inn', i[hand].min(), i[hand].max(), 'fwd', f[hand].min(), f[hand].max())
KN, R = .085, .034
thumb = hand & (i > .022 + .25 * np.clip(t - .04, 0, 1)) & (t < .125) & (t > .03)
fing = hand & (t > KN) & ~thumb
base = np.median(i[hand & ~thumb & (t > KN - .02) & (t < KN)])
ang = np.minimum((t - KN) / R, 3.5); rad = R - np.clip(i - base, -.02, .02)
nt, ni = KN + np.sin(ang) * rad, base + R - np.cos(ang) * rad
v[fing] = (WR + np.outer(nt, d) + np.outer(ni, inn) + np.outer(f, fwd))[fing]
GRIP = WR + d * (KN) + inn * (base + R) + fwd * np.median(f[hand])
me.vertices.foreach_set('co', v.ravel()); me.update()

m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = TRIS / len(me.polygons); m.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='d')
me = ob.data; me.shade_smooth(); me.calc_loop_triangles()
v = np.array([p.co for p in me.vertices]); n = len(v); x, y, z = v.T; ax = np.abs(x)

# Robe skirt and legs touch nearly everywhere, so tell them apart by walking over the surface, not by distance.
adj = [[] for _ in range(n)]
for e in me.edges:
    a, b = e.vertices; w = float(np.linalg.norm(v[a] - v[b])); adj[a].append((b, w)); adj[b].append((a, w))
key = {}
for k in range(n):                                          # stitch split vertices
    q = tuple(np.round(v[k], 5)); 
    if q in key: adj[k].append((key[q], 0)); adj[key[q]].append((k, 0))
    else: key[q] = k
def walk(seeds):
    D = np.full(n, 1e9); h = []
    for s in np.nonzero(seeds)[0]: D[s] = 0; h.append((0., int(s)))
    heapq.heapify(h)
    while h:
        c, k = heapq.heappop(h)
        if c > D[k]: continue
        for b, w in adj[k]:
            if c + w < D[b]: D[b] = c + w; heapq.heappush(h, (c + w, b))
    return D
def radius(cx, cy, a, b): return np.hypot((x - cx) / a, (y - cy) / b)
hem = (z > -.33) & (z < -.22) & (radius(0, .01, .245, .15) > 1.0)
belt = (z > .06) & (z < .2) & (ax < .25)
knee = z < -.36
leg = walk(knee) < walk(hem | belt)
skirt = ~leg & (z < .12) & (ax < .36) & (z > -.4)
print('skirt', skirt.sum(), 'leg', leg.sum())

J = ['hips', 'torso', 'head', 'shR', 'elR', 'hand', 'shL', 'elL', 'handL', 'legR', 'kneeR', 'legL', 'kneeL', 'skirtF', 'skirtB']
W = np.zeros((n, len(J))); c = {k: q for q, k in enumerate(J)}
up = smooth(.08, .26, z); hd = smooth(.56, .66, z) * (ax < .5)
W[:, 0] = 1 - up; W[:, 1] = up * (1 - hd); W[:, 2] = up * hd
line = np.where(z > .36, .19 - (z - .36) * .19, np.where(z > .1, .19 + (.36 - z) * .25, .32))
arm = smooth(-.04, .05, ax - line) * (z > -.12) * (z < .66)
arm[skirt] = 0
for side, sg in (('R', -1), ('L', 1)):
    on = (x * sg > 0) * arm; mir = np.array([-sg, 1, 1.]) 
    s_, e_, w_ = SH * mir * [1, 1, 1], EL * mir, WR * mir
    ua = (e_ - s_) / np.linalg.norm(e_ - s_); fa = (w_ - e_) / np.linalg.norm(w_ - e_)
    lo = smooth(-.045, .045, (v - e_) @ (ua + fa) / np.linalg.norm(ua + fa)); ha = smooth(-.02, .015, (v - w_) @ fa)
    W *= (1 - on)[:, None]
    W[:, c['sh' + side]] += on * (1 - lo); W[:, c['el' + side]] += on * lo * (1 - ha); W[:, c['hand' if side == 'R' else 'handL']] += on * lo * ha
right = smooth(-.03, .03, -x)
hipw = 1 - smooth(-.06, .05, z); kn = 1 - smooth(-.53, -.41, z)
L = np.zeros_like(W); L[:, 0] = 1 - hipw
for s_, side in ((right, 'R'), (1 - right, 'L')): L[:, c['leg' + side]] = hipw * s_ * (1 - kn); L[:, c['knee' + side]] = hipw * s_ * kn
W[leg] = L[leg]
drop = 1 - smooth(-.07, .08, z); front = smooth(-.012, .012, .015 - y)
K = np.zeros_like(W); K[:, 0] = 1 - drop; K[:, 13] = drop * front; K[:, 14] = drop * (1 - front)
W[skirt] = K[skirt]
top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4 /= w4.sum(1, keepdims=True)

game = lambda p: np.stack([-p[..., 1], p[..., 2], -p[..., 0]], -1)
floor = v[:, 2].min()
place = lambda p: (game(np.asarray(p, float)) - [0, floor, 0]) * S
tri = np.array([[t_.loops[k] for k in range(3)] for t_ in me.loop_triangles])
lv = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
ln = np.array([q.vector for q in me.corner_normals]); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
rows = np.concatenate([lv[:, None], np.round(ln, 2), np.round(uv, 5)], 1); _, first, inv = np.unique(rows, axis=0, return_index=True, return_inverse=True)
vi = lv[first]
A = {'POSITION': place(v)[vi].astype('<f4'), 'NORMAL': game(ln)[first].astype('<f4'), 'TEXCOORD_0': np.stack([uv[first, 0], 1 - uv[first, 1]], 1).astype('<f4'),
     'JOINTS_0': top[vi].astype('u1'), 'WEIGHTS_0': np.round(w4[vi] * 255).astype('u1')}
# Byte weights have to add up to exactly 255.
A['WEIGHTS_0'][:, 0] += (255 - A['WEIGHTS_0'].astype(int).sum(1)).astype('u1')
idx = inv.reshape(-1)[tri].astype('<u2')
blob, views, acc = b'', [], []
def push(a, typ, comp, target, **kw):
    global blob
    views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); acc.append(dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if typ != 'SCALAR' else a.size, type=typ, **kw)); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
push(A['POSITION'], 'VEC3', 5126, 34962, min=A['POSITION'].min(0).tolist(), max=A['POSITION'].max(0).tolist()); push(A['NORMAL'], 'VEC3', 5126, 34962); push(A['TEXCOORD_0'], 'VEC2', 5126, 34962)
push(A['JOINTS_0'], 'VEC4', 5121, 34962); push(A['WEIGHTS_0'], 'VEC4', 5121, 34962, normalized=True); push(idx, 'SCALAR', 5123, 34963)
g = dict(asset=dict(version='2.0', copyright='Model made with Meshy (meshy.ai), CC BY 4.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)], buffers=[dict(byteLength=len(blob))], bufferViews=views, accessors=acc,
         meshes=[dict(primitives=[dict(attributes={k: q for q, k in enumerate(A)}, indices=5)])])
js = json.dumps(g).encode(); js += b' ' * (-len(js) % 4)
open(f'{out}/hero.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
rest = {k: np.round(place(p), 4).tolist() for k, p in dict(hip=[-.10, .02, 0], knee=[-.12, .03, -.46], ankle=[-.14, .06, -.85], torso=[0, .02, .15], shoulder=SH, elbow=EL, wrist=WR, grip=GRIP, head=[0, .02, .6]).items()}
print('REST', json.dumps(rest)); print('verts', len(vi), 'tris', len(idx), 'height', A['POSITION'][:, 1].max())
mat = me.materials[0]
for i_ in mat.node_tree.nodes:
    if i_.type == 'TEX_IMAGE': print(i_.image.name, [l.to_node.name + '.' + l.to_socket.name for o_ in i_.outputs for l in o_.links]); i_.image.filepath_raw = f'{os.environ.get("TEXTMP", out)}/{i_.image.name}.png'; i_.image.file_format = 'PNG'; i_.image.save()
