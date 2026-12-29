"""Turns the four Meshy villains into skinned models for the game.
blender -b --factory-startup -P tools/build_villains.py -- <name> <in.glb> <out folder> <texture folder> [picture of the bones]
Then tools/finish.py adds the hands and the finer bones. The printed REST positions must match BODIES in src/render/model.ts.
Blender units: front is -y, his right is -x. Joints are given for the right side, the left mirrors x."""
import bpy, bmesh, sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import pack
name, src, out, tex, *extra = sys.argv[sys.argv.index('--') + 1:]
S = 0.96
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
unit = lambda a: a / np.linalg.norm(a)
V = dict(
    wrestler=dict(tris=15000, SH=(-.325, .05, .50), EL=(-.505, .05, .225), WR=(-.66, .0, -.055), hip=(-.15, .0, -.13), knee=(-.21, .015, -.50), ankle=(-.225, .03, -.82), torso=(0, .02, .08), chest=(0, .02, .30), head=(0, -.02, .62),
        waist=(-.04, .14), neck=(.60, .67), line=[(-.4, .34), (.2, .31), (.3, .285), (.45, .272), (.62, .30)], top=(.56, .64), mouth=(0, -.24, .665), split=.035),
    beast=dict(tris=18000, SH=(-.37, .09, .50), EL=(-.485, .045, .19), WR=(-.60, .0, -.10), hip=(-.16, .03, -.12), knee=(-.245, .02, -.48), ankle=(-.265, .07, -.83), torso=(0, .05, .12), chest=(0, .06, .34), head=(0, -.03, .72),
        waist=(.02, .16), neck=(.66, .78), line=[(-.4, .42), (.2, .34), (.3, .30), (.45, .285), (.7, .32)], top=(.58, .72), mouth=(0, -.24, .66), eye=(-.065, -.255, .825), split=.035, belt=-.09, hem=-.30),
    redgiant=dict(tris=17000, SH=(-.27, .03, .49), EL=(-.42, .03, .26), WR=(-.55, -.03, .03), hip=(-.14, .0, -.07), knee=(-.205, .0, -.46), ankle=(-.225, .0, -.82), torso=(0, .02, .20), chest=(0, .03, .37), head=(0, .0, .60),
        waist=(.10, .24), neck=(.585, .645), line=[(-.4, .34), (.2, .26), (.36, .222), (.48, .20), (.62, .19)], top=(.56, .63), mouth=(0, -.20, .655), eye=(-.04, -.195, .722), split=.035, belt=-.0, hem=-.20),
    traveller=dict(tris=15000, SH=(-.205, .045, .55), EL=(-.355, .005, .30), WR=(-.478, -.06, .095), hip=(-.09, .03, -.04), knee=(-.135, .05, -.46), ankle=(-.145, .055, -.83), torso=(0, .03, .18), chest=(0, .03, .36), head=(0, .02, .665),
        waist=(.10, .26), neck=(.68, .735), line=[(-.4, .34), (.2, .24), (.38, .20), (.5, .182), (.64, .16)], top=(.60, .68), mouth=(0, -.10, .74), split=.03, belt=.06, hem=-.14),
)[name]
J = ['hips', 'torso', 'head', 'shR', 'elR', 'hand', 'shL', 'elL', 'handL', 'legR', 'kneeR', 'legL', 'kneeL', 'skirtF', 'skirtB', 'sideR', 'sideL', 'padR', 'padL'] + [f'-{k}' for k in range(19, 39)] + ['trunkA', 'trunkB', 'trunkC', 'tailA', 'tailB', 'hair']
c = {k: q for q, k in enumerate(J)}
SH, EL, WR = (np.array(V[k]) for k in ('SH', 'EL', 'WR'))

# Making the model lighter takes most of the time, so the light model is kept beside the textures.
light = f"{tex}/{name}-{V['tris']}.blend"
if os.path.exists(light): bpy.ops.wm.open_mainfile(filepath=light); ob = next(o for o in bpy.data.objects if o.type == 'MESH')
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
    ob = next(o for o in bpy.data.objects if o.type == 'MESH'); me = ob.data
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = V['tris'] / len(me.polygons); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=light)
me = ob.data; v = np.array([p.co for p in me.vertices]); n = len(v); x, y, z = v.T; ax = np.abs(x)

# The colour of the picture at each corner tells cloth, hair and armour from skin and trousers.
im = next(i for i in bpy.data.images if i.name.startswith('Image_0')); w_, h_ = im.size; px = np.array(im.pixels[:], 'f4').reshape(h_, w_, -1)[..., :3]
lv = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
q = px[np.clip((uv[:, 1] * h_).astype(int), 0, h_ - 1), np.clip((uv[:, 0] * w_).astype(int), 0, w_ - 1)]
C = np.zeros((n, 3)); k_ = np.zeros(n); np.add.at(C, lv, q); np.add.at(k_, lv, 1); C /= np.maximum(k_, 1)[:, None]
R, G, B = C.T; hi, lo = C.max(1), C.min(1); sat = (hi - lo) / np.maximum(hi, .02)

adj = [[] for _ in range(n)]
for e in me.edges: a, b = e.vertices; adj[a].append(b); adj[b].append(a)
key = {}
for k in range(n):
    p = tuple(np.round(v[k], 5))
    if p in key: adj[k].append(key[p]); adj[key[p]].append(k)
    else: key[p] = k
def settle(sel, where, rounds=4, small=60):
    """Lets every corner agree with most of its neighbours, then gives small islands to whatever surrounds them."""
    s = sel & where
    for _ in range(rounds):
        t = s.copy()
        for k in np.nonzero(where)[0]:
            b = [i for i in adj[k] if where[i]]
            if b: f = (s[b].sum() + s[k] * 1.0) / (len(b) + 1); t[k] = f > .5
        s = t
    for _ in range(2):
        seen = np.zeros(n, bool)
        for k in np.nonzero(where)[0]:
            if seen[k]: continue
            seen[k] = True; part, st, other = [k], [k], 0
            while st:
                a = st.pop()
                for b in adj[a]:
                    if not where[b]: continue
                    if s[b] == s[k]:
                        if not seen[b]: seen[b] = True; part.append(b); st.append(b)
                    else: other += 1
            if len(part) < small and other: s[part] = ~s[part]
    return s
none = np.zeros(n, bool); low = z < V.get('belt', -9) + .03
armside = (ax > np.interp(z, *np.array(V['line']).T)) & ~((ax < .42) & (z < 0))
cloth = hair = pad = tail = trunk = none
if name == 'beast':
    tail = (y > .19) & (z < 0) & (ax < .055) & (lo < .16) & (y > .235 - (z + .1) * .1)
    trunk = (y < -.245) & (ax < .13) & (z > .5) & ~((z > .8) & (y > -.3))
    # The end curls back until it touches the chest, so there only what lies close to its middle line belongs to it.
    line_ = np.array([(0, -.385, .52), (.003, -.33, .47), (.008, -.27, .435), (.018, -.205, .41)]); near = np.full(n, 9.)
    for a, b in zip(line_, line_[1:]): t = np.clip(((v - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); near = np.minimum(near, np.linalg.norm(v - a - t[:, None] * (b - a), axis=1))
    trunk |= (z <= .5) & (near < np.interp(z, [.4, .46, .5], [.034, .036, .06]))
    cloth = settle((hi > .30) & (R - B > .07), low & ~armside & ~tail & (z > -.70), 5, 90)
if name == 'redgiant':
    # Only the two loose points of the tiger skin hang free. The rest lies close on the thighs and goes with them.
    flap = np.interp(z, [-.38, -.26, -.08, .05], [.03, .075, .125, .135]); cloth = low & (ax < flap) & (((y < -.10) & (z > -.38)) | ((y > .10) & (z > -.36))) & (np.abs(y) > .10 + np.clip(-.12 - z, 0, 1) * .35)
    hair = settle((sat < .22) & (hi > .42), (z > .36) & (ax < .27) & ((y > -.12) | (ax > .06)) & ~((x > .16) & (z < .62) & (y < .1)), 3, 40)
    armour = (x > .165) & (z > .33) & (z < .68) & ~hair; print('armour', armour.sum(), [np.round(np.percentile(q_[armour], [10, 30, 50, 70, 90]), 2).tolist() for q_ in (R, G, B, sat)])
    pad = settle(R - B < .06, armour, 4, 60)
if name == 'wrestler': hair = settle((R > .5) & (R - B > .16) & (G - B > .1), (z > .56) & (ax < .24), 3, 30)
if name == 'traveller': cloth = settle((hi > .33) & (R >= B - .01), low & ~armside & (z > -.50), 5, 150)
print('cloth', cloth.sum(), 'hair', hair.sum(), 'pad', pad.sum(), 'tail', tail.sum(), 'trunk', trunk.sum())

W = np.zeros((n, len(J)))
def put(sel, parts):
    K = np.zeros((n, len(J)))
    for who, val in parts: K[:, c[who]] += val
    W[sel] = K[sel]
up = smooth(*V['waist'], z); hd = smooth(*V['neck'], z - np.clip(-y - .02, 0, .2) * -.25) * (ax < .21 + np.clip(z - .6, 0, 1) * .3)
W[:, 0] = 1 - up; W[:, 1] = up * (1 - hd); W[:, 2] = up * hd
line = np.interp(z, *np.array(V['line']).T); arm = smooth(-.04, .045, ax - line) * (1 - .75 * smooth(*V['top'], z - np.clip(ax - line, 0, .2) * .9))
arm[(ax < .42) & (z < .02)] = 0
for sd, sg in (('R', -1), ('L', 1)):
    on = (x * sg > 0) * arm; mir = np.array([-sg, 1, 1.]); s_, e_, w_ = SH * mir, EL * mir, WR * mir
    ua, fa = unit(e_ - s_), unit(w_ - e_)
    l2 = smooth(-.04, .04, (v - e_) @ unit(ua + fa)); ha = smooth(-.02, .02, (v - w_) @ fa)
    W *= (1 - on)[:, None]
    W[:, c['sh' + sd]] += on * (1 - l2); W[:, c['el' + sd]] += on * l2 * (1 - ha); W[:, c['hand' if sd == 'R' else 'handL']] += on * l2 * ha
hz, kz = V['hip'][2], V['knee'][2]
legs = (z < hz + .13) & ~armside & ~cloth & ~tail
right = smooth(-V['split'], V['split'], -x); hipw = 1 - smooth(hz - .07, hz + .1, z); kn = 1 - smooth(kz - .06, kz + .06, z)
if name == 'redgiant': legs |= cloth
put(legs, [('hips', 1 - hipw), ('legR', hipw * right * (1 - kn)), ('kneeR', hipw * right * kn), ('legL', hipw * (1 - right) * (1 - kn)), ('kneeL', hipw * (1 - right) * kn)])
if cloth.any():
    drop = 1 - smooth(V['hem'], V['belt'], z); turn = np.arctan2(ax, -(y - .01))        # 0 in front, pi behind
    f, b = 1 - smooth(.75, 1.35, turn), smooth(1.8, 2.4, turn); s = 1 - f - b
    was = W.copy(); put(cloth, [('hips', 1 - drop), ('skirtF', drop * f), ('skirtB', drop * b), ('sideR', drop * s * (x < 0)), ('sideL', drop * s * (x >= 0))])
    if name == 'redgiant':
        # The loose points grow out of the skin round the thighs, so high up the one turns softly into the other.
        soft = np.where(cloth, 1 - smooth(-.05, .012, ax - flap) * smooth(-.27, -.19, z), 0)[:, None]; W = W * soft + was * (1 - soft); legs &= ~cloth
if hair.any():
    if name == 'redgiant': hang = (1 - smooth(.52, .70, z)) * smooth(-.02, .06, y); put(hair, [('head', 1 - hang), ('hair', hang)])
    else: put(hair, [('head', np.ones(n))])
if pad.any(): put(pad, [('padL', np.ones(n))])
if tail.any(): t = smooth(-.42, -.24, z); put(tail, [('tailA', t), ('tailB', 1 - t)])
if trunk.any():
    # Three pieces along the curve of the trunk, measured by the angle round the middle of its bend.
    a = np.arctan2(z - .60, -y - .22); one, two = smooth(.25, .75, a), smooth(-.95, -.4, a); grow = 1 - smooth(.76, .84, z - np.clip(-y - .30, 0, .1))
    put(trunk, [('head', 1 - grow), ('trunkA', grow * one), ('trunkB', grow * (1 - one) * two), ('trunkC', grow * (1 - one) * (1 - two))])

# The hips and the chest blend a little along the surface, so no edge shows where two parts meet on bare skin.
W0 = W.copy(); free = ~(cloth | tail | pad | hair | trunk)
for _ in range(3):
    N = np.array([W[[k] + [b for b in adj[k] if free[b]]].mean(0) if free[k] else W[k] for k in range(n)]); W = N

# Cut the skin where cloth, armour or a tail was fused to something that moves differently, or it would stretch between them.
edge = -.235 if name == 'redgiant' else V.get('hem', -.2) + .06
group = np.where(cloth & (z < edge), 1, np.where(tail & (z < -.08), 2, np.where(legs & (z < edge), 3, 0)))
if name == 'beast': group = np.where(trunk & (z < .6), 4, np.where((group == 0) & (z < .6) & (z > .3) & (ax < .2) & (y < -.08), 5, group))
bm = bmesh.new(); bm.from_mesh(me); cut = [f_ for f_ in bm.faces if len({int(group[p.index]) for p in f_.verts} - {0}) > 1]
print('cut', len(cut)); rim = sorted({p.index for f_ in cut for p in f_.verts if group[p.index] == 5}) if name == 'beast' else []
bmesh.ops.delete(bm, geom=cut, context='FACES_ONLY'); bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = True
# Corners that share a place share their weights too, or a crack opens between them. Not across a cut.
_, same = np.unique(np.c_[np.round(v, 4), group], axis=0, return_inverse=True); same = same.reshape(-1); total = np.zeros((same.max() + 1, len(J))); np.add.at(total, same, W); W = total[same]; W /= W.sum(1, keepdims=True)
# Legs under a long coat are made thinner, so the coat has room.
if name == 'traveller':
    under = legs & (z < -.02) & (z > -.52); f_ = (smooth(-.52, -.44, z) * (1 - smooth(-.12, -.02, z)) * .2)[:, None]; mid_ = np.stack([np.interp(z, [-.83, -.46, -.04], [.145, .135, .09]) * np.sign(x), np.interp(z, [-.83, -.46, -.04], [.055, .05, .03]), z], 1); v = np.where(under[:, None], v + (mid_ - v) * f_, v)
game = lambda p: np.stack([-p[..., 1], p[..., 2], -p[..., 0]], -1); floor = v[:, 2].min(); place = lambda p: (game(np.asarray(p, float)) - [0, floor, 0]) * S
vi, nor, uv2, idx = pack.split(me); weights = W
if rim:
    # The place where the trunk touched the chest is closed with a small dark patch, a little under the skin.
    r_ = v[rim]; c_ = r_.mean(0); a_ = np.arctan2(r_[:, 2] - c_[2], r_[:, 0] - c_[0]); out_ = [r_[(np.abs(np.angle(np.exp(1j * (a_ - t)))) < .5)] for t in np.arange(12) / 12 * 2 * np.pi]; far = max(np.linalg.norm((q_ - c_)[:, [0, 2]], axis=1).max() for q_ in out_ if len(q_))
    ring_ = np.array([(c_[0] + np.cos(t) * far * 1.15, 0, c_[2] + np.sin(t) * far * 1.15) for t in np.arange(12) / 12 * 2 * np.pi]); skin_ = np.nonzero((group == 5))[0]
    for q_ in ring_: d_ = np.hypot(v[skin_, 0] - q_[0], v[skin_, 2] - q_[2]); near = skin_[np.argsort(d_)[:6]]; q_[1] = np.median(v[near, 1]) + .008
    new = np.vstack([ring_, [c_[0], np.median(ring_[:, 1]) - .004, c_[2]]]); n0, k0 = len(v), len(vi); v = np.vstack([v, new]); weights = np.vstack([W, np.repeat(W[rim].mean(0)[None], 13, 0)])
    plain = skin_[np.argmin(np.abs(C[skin_] - np.median(C[skin_], 0)).sum(1) + sat[skin_] * .5)]; dark = uv2[np.nonzero(vi == plain)[0][0]]; vi = np.r_[vi, n0 + np.arange(13)]; nor = np.vstack([nor, np.repeat([[0, -1., 0]], 13, 0)]); uv2 = np.vstack([uv2, np.repeat(dark[None], 13, 0)])
    fan = np.array([(k0 + 12, k0 + k, k0 + (k + 1) % 12) for k in range(12)]); a3 = v[vi[fan[0]]]; fan = fan if np.cross(a3[1] - a3[0], a3[2] - a3[0])[1] < 0 else fan[:, ::-1]; idx = np.vstack([np.asarray(idx).reshape(-1, 3), fan]).astype(np.asarray(idx).dtype); print('patch over', len(rim), 'corners, half as wide as', round(float(far), 3))
top = np.argsort(-weights, 1)[:, :4]; w4 = np.take_along_axis(weights, top, 1); w4 /= w4.sum(1, keepdims=True)
pack.write(f'{out}/{name}.glb', place(v)[vi], game(nor), uv2, idx, top[vi], w4[vi], 'Model made with Meshy (meshy.ai), CC BY 4.0')
v = v[:n]; ax = np.abs(v[:, 0])
points = dict(hip=V['hip'], knee=V['knee'], ankle=V['ankle'], torso=V['torso'], chest=V['chest'], head=V['head'], shoulder=SH, elbow=EL, wrist=WR, mouth=V['mouth'], **({'eye': V['eye']} if 'eye' in V else {}))
print('REST', name, json.dumps({k: np.round(place(p), 4).tolist() for k, p in points.items()}))
hands = (ax > abs(WR[0]) + .02) & (z < WR[2] - .03); print('HANDCOLOUR', (C[hands].mean(0) * 255).round().tolist(), 'toe', round(float((-v[(z < floor + .04), 1]).max() + V['ankle'][1]) * S, 3), 'height', round(float((v[:, 2].max() - floor) * S), 3))
for i in bpy.data.images:
    if i.size[0] and i.name.split('.')[0] in ('Image_0', 'Image_2'): i.filepath_raw = f"{tex}/{name}-{i.name.split('.')[0]}.png"; i.file_format = 'PNG'; i.save()
if extra:
    # A picture of which bone owns what, to check by eye.
    import colorsys, math
    from mathutils import Vector
    pal = np.array([colorsys.hsv_to_rgb((k * .381) % 1, .75, .55 + .45 * ((k * 7) % 5) / 4) for k in range(len(J))]); col = W @ pal
    at = me.color_attributes.new('w', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[col, np.ones(n)].ravel().astype('f4')); me.color_attributes.active_color = at
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'VERTEX'; sc.render.resolution_x = 620; sc.render.resolution_y = 720
    wo = bpy.data.worlds.new('w'); sc.world = wo; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.0; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    for nm, a in dict(front=0, side=-90, back=180).items():
        a = math.radians(a); d = Vector((math.sin(a), -math.cos(a), 0)); co.location = d * 5; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{extra[0]}-{name}-{nm}.png'; bpy.ops.render.render(write_still=True)
