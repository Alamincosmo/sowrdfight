"""Turns the Meshy warlord into a skinned model for the game.
blender -b --factory-startup -P tools/build_warlord.py -- <in.glb> <out folder> <texture folder>
The printed rest positions must match WARLORD in src/render/model.ts."""
import bpy, sys, os, json, heapq
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import pack
src, out, tex = sys.argv[sys.argv.index('--') + 1:][:3]
S, TRIS = 0.96, 17000
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.data.objects if o.type == 'MESH'); me = ob.data
bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
unit = lambda a: a / np.linalg.norm(a)

# Blender units: front is -y, his right is -x.
SH, EL, WR = np.array([-.215, .01, .40]), np.array([-.345, .0, .18]), np.array([-.485, -.06, .03])
v = np.array([p.co for p in me.vertices])
# Close the right hand round the handle.
d = unit(WR - EL); fwd = np.array([0, -1., 0]); fwd = unit(fwd - d * (fwd @ d)); inn = np.cross(d, fwd); inn *= np.sign(inn[0])
r = v - WR; t, i, f = r @ d, r @ inn, r @ fwd
hand = (v[:, 0] < -.4) & (t > 0) & (v[:, 2] < .05)
KN, R = .068, .036
thumb = hand & (i > .035) & (t < .15)
fing = hand & (t > KN) & ~thumb
base = np.median(i[hand & ~thumb & (t > KN - .02) & (t < KN + .01)])
ang = np.minimum((t - KN) / R, 3.4); rad = R - np.clip(i - base, -.018, .018)
v[fing] = (WR + np.outer(KN + np.sin(ang) * rad, d) + np.outer(base + R - np.cos(ang) * rad, inn) + np.outer(f, fwd))[fing]
GRIP = WR + d * KN + inn * (base + R) + fwd * np.median(f[hand])
print('hand', hand.sum(), 'fing', fing.sum(), 'thumb', thumb.sum(), 'base', base)
me.vertices.foreach_set('co', v.ravel()); me.update()
m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = TRIS / len(me.polygons); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
me = ob.data; v = np.array([p.co for p in me.vertices]); n = len(v); x, y, z = v.T; ax = np.abs(x)

# Which vertices are leg, side plates, front cloth or back cloth: walk over the surface from sure seeds.
adj = [[] for _ in range(n)]
for e in me.edges:
    a, b = e.vertices; w = float(np.linalg.norm(v[a] - v[b])); adj[a].append((b, w)); adj[b].append((a, w))
key = {}
for k in range(n):
    q = tuple(np.round(v[k], 5))
    if q in key: adj[k].append((key[q], 0)); adj[key[q]].append((k, 0))
    else: key[q] = k
def walk(seeds):
    D = np.full(n, 1e9); h = [(0., int(s)) for s in np.nonzero(seeds)[0]]
    for _, s in h: D[s] = 0
    while h:
        c, k = heapq.heappop(h)
        if c > D[k]: continue
        for b, w in adj[k]:
            if c + w < D[b]: D[b] = c + w; heapq.heappush(h, (c + w, b))
    return D
out_x = .155 + np.clip(-.25 - z, 0, .4) * .09
side_seed = (ax > out_x + .02) & (z < -.05) & (z > -.7) & (ax < .33)
flap = (ax < .045) & (z < -.12) & (z > -.55) & (np.abs(y) > .085)
leg_seed = (z < -.72) | ((z < -.3) & (ax > .09) & (ax < .14)) | ((z < -.55) & (ax > .05) & (ax < .14)) | ((z < -.1) & (ax > .04) & (ax < .12) & (np.abs(y) < .085))
D = np.stack([walk(leg_seed), walk(side_seed), walk(flap & (y < 0)), walk(flap & (y > 0))])
kind = D.argmin(0); low = z < .02
kind[leg_seed] = 0
kind[low & (ax < .33) & (ax > out_x + .02) & (z > -.7)] = 1
# Small islands take the group of whatever surrounds them.
for _ in range(3):
    seen = np.zeros(n, bool)
    for k in np.nonzero(low)[0]:
        if seen[k]: continue
        seen[k] = True; part, st, touch = [k], [k], {}
        while st:
            q = st.pop()
            for b, _w in adj[q]:
                if not low[b]: continue
                if kind[b] == kind[k]:
                    if not seen[b]: seen[b] = True; part.append(b); st.append(b)
                else: touch[kind[b]] = touch.get(kind[b], 0) + 1
        if len(part) < 70 and touch: kind[part] = max(touch, key=touch.get)
print('leg', (low & (kind == 0)).sum(), 'side', (low & (kind == 1)).sum(), 'front', (low & (kind == 2)).sum(), 'back', (low & (kind == 3)).sum())

J = ['hips', 'torso', 'head', 'shR', 'elR', 'hand', 'shL', 'elL', 'handL', 'legR', 'kneeR', 'legL', 'kneeL', 'skirtF', 'skirtB', 'sideR', 'sideL', 'padR', 'padL']
c = {k: q for q, k in enumerate(J)}; W = np.zeros((n, len(J)))
up = smooth(.06, .2, z); neck = smooth(.50, .56, z - np.clip(y, 0, 1) * .4) * (ax < .19 + np.clip(z - .6, 0, 1) * .4) * (1 - (ax > .115) * (z < .62))
W[:, 0] = 1 - up; W[:, 1] = up * (1 - neck); W[:, 2] = up * neck
armline = np.where(z > .3, .2, np.where(z > .1, .2 + (.3 - z) * .22, .3))
arm = smooth(-.03, .03, ax - armline) * (z > -.26) * (z < .3)
arm[(z < .1) & (ax < .33) & (z < .1 - (ax - .24) * 1.2)] = 0
pad = smooth(.15, .185, ax) * smooth(.255, .30, z + np.clip(ax - .3, 0, 1) * .5) * (1 - neck)
for sd, sg in (('R', -1), ('L', 1)):
    on = (x * sg > 0) * arm; mir = np.array([-sg, 1, 1.]); s_, e_, w_ = SH * mir, EL * mir, WR * mir
    ua, fa = unit(e_ - s_), unit(w_ - e_)
    lo = smooth(-.035, .035, (v - e_) @ unit(ua + fa)); ha = smooth(-.015, .02, (v - w_) @ fa)
    W *= (1 - on)[:, None]
    W[:, c['sh' + sd]] += on * (1 - lo); W[:, c['el' + sd]] += on * lo * (1 - ha); W[:, c['hand' if sd == 'R' else 'handL']] += on * lo * ha
    pd = (x * sg > 0) * pad; W *= (1 - pd)[:, None]; W[:, c['pad' + sd]] += pd
right = smooth(-.03, .03, -x); hipw = 1 - smooth(-.08, .03, z); kn = 1 - smooth(-.53, -.43, z); drop = 1 - smooth(-.12, .03, z)
def put(sel, parts):
    K = np.zeros_like(W)
    for name, val in parts: K[:, c[name]] += val
    W[sel] = K[sel]
put(low & (kind == 0), [('hips', 1 - hipw), ('legR', hipw * right * (1 - kn)), ('kneeR', hipw * right * kn), ('legL', hipw * (1 - right) * (1 - kn)), ('kneeL', hipw * (1 - right) * kn)])
put(low & (kind == 1) & (x < 0), [('hips', 1 - drop), ('sideR', drop)]); put(low & (kind == 1) & (x >= 0), [('hips', 1 - drop), ('sideL', drop)])
put(low & (kind == 2), [('hips', 1 - drop), ('skirtF', drop)]); put(low & (kind == 3), [('hips', 1 - drop), ('skirtB', drop)])

# Bulk: a deep chest and thick limbs, so he is heavy from the side as well.
def bulk(p):
    p = p.copy(); px, py, pz = p.T
    trunk = smooth(-.3, .1, pz) * (np.abs(px) < np.where(pz > .29, 1, .24))
    deep = 1 + .42 * trunk * (1 - smooth(.5, .6, pz)) + .14 * smooth(.5, .6, pz) * (np.abs(px) < .19)
    legs = (pz < 0) & (np.abs(px) < .33); deep = np.where(legs, np.maximum(deep, 1.16), deep)
    p[:, 1] = py * deep
    return p
ln_scale = bulk(v); 
for sd, sg in (('R', -1), ('L', 1)):
    mir = np.array([-sg, 1, 1.]); s_, e_, w_ = SH * mir, EL * mir, WR * mir
    for a, b, names in ((s_, e_, ['sh' + sd]), (e_, w_, ['el' + sd])):
        u = unit(b - a); wgt = W[:, [c[q] for q in names]].sum(1)[:, None]; o = ln_scale - a; rad = o - np.outer(o @ u, u); ln_scale = ln_scale + rad * .22 * wgt
v = ln_scale; me.vertices.foreach_set('co', v.ravel()); me.update()

# A spine of bone vertebrae down the back. They take their colour from one spot on the skull.
import bmesh
skull = np.argmin(np.linalg.norm(v - np.array([0, .16, .63]), axis=1)); bone_uv = next(me.uv_layers[0].data[l.index].uv.copy() for l in me.loops if l.vertex_index == skull)
bm = bmesh.new(); bm.from_mesh(me); uvl = bm.loops.layers.uv.active
from mathutils import Matrix, Vector
for k, zz in enumerate(np.linspace(.46, .10, 9)):
    near = (np.abs(v[:, 0]) < .035) & (np.abs(v[:, 2] - zz) < .025); yy = v[near, 1].max() + .004; s = 1.15 - .05 * k
    for loc, size, rot in ((( 0, yy + .004, zz), (.034 * s, .03, .026 * s), 0), ((0, yy + .03 * s, zz - .008), (.012 * s, .055 * s, .013), -.5), ((-.03 * s, yy + .002, zz), (.045 * s, .016, .012), .3), ((.03 * s, yy + .002, zz), (.045 * s, .016, .012), -.3)):
        mt = Matrix.Translation(Vector(loc)) @ Matrix.Rotation(rot, 4, 'X' if abs(rot) == .5 else 'Y') @ Matrix.Diagonal((*size, 1))
        g = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=.62, matrix=mt)
        for vv in g['verts']:
            for lp in vv.link_loops: lp[uvl].uv = bone_uv
bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = True
new = len(me.vertices) - n; v = np.array([p.co for p in me.vertices]); add = np.zeros((new, len(J))); u2 = smooth(.06, .2, v[n:, 2]); add[:, 0] = 1 - u2; add[:, 1] = u2; W = np.vstack([W, add])

# Cut the skin where cloth was fused to a leg, or it would stretch between them.
group = np.concatenate([np.where(z < -.1, kind, -1), np.full(new, -1)])
bm = bmesh.new(); bm.from_mesh(me); cut = []
for fc in bm.faces:
    g = {int(group[q.index]) for q in fc.verts} - {-1}
    if len(g) > 1: cut.append(fc)
print('cut', len(cut)); bmesh.ops.delete(bm, geom=cut, context='FACES_ONLY'); bm.to_mesh(me); bm.free()
top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4 /= w4.sum(1, keepdims=True)
game = lambda p: np.stack([-p[..., 1], p[..., 2], -p[..., 0]], -1); floor = v[:, 2].min(); place = lambda p: (game(np.asarray(p, float)) - [0, floor, 0]) * S
vi, nor, uv, idx = pack.split(me)
pack.write(f'{out}/warlord.glb', place(v)[vi], game(nor), uv, idx, top[vi], w4[vi], 'Model made with Meshy (meshy.ai), CC BY 4.0')
print('REST', json.dumps({k: np.round(place(p), 4).tolist() for k, p in dict(hip=[-.10, 0, -.02], knee=[-.115, 0, -.47], torso=[0, .01, .12], shoulder=SH, elbow=EL, wrist=WR, grip=GRIP, head=[0, .02, .52], eye=[-.036, -.135, .636], mouth=[0, -.15, .57]).items()}))
for q in bpy.data.images:
    if q.size[0]: q.filepath_raw = f'{tex}/{q.name}.png'; q.file_format = 'PNG'; q.save()
