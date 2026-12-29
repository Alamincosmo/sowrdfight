"""Builds the villains' weapons from their painted side views. Every weapon is turned round its long axis, as thick as the picture shows it, with the picture as its texture.
blender -b --factory-startup -P tools/build_weapons.py -- <refs folder> <out folder>
Game space: the handle runs down -y from the hand. The numbers GRIP are where the hand holds it, K is metres for a pixel of the picture."""
import bpy, sys, os, glob, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import pack
refs, out = sys.argv[sys.argv.index('--') + 1:][:2]
def outline(pattern):
    """Top and bottom edge of the weapon for each column of its picture."""
    im = bpy.data.images.load(glob.glob(f'{refs}/{pattern}')[0]); w, h = im.size; a = np.array(im.pixels[:], 'f4').reshape(h, w, -1)[::-1, :, :3]
    back = np.median(np.concatenate([a[:20].reshape(-1, 3), a[-20:].reshape(-1, 3)]), 0); on = np.abs(a - back).max(2) > .11
    top, bot = np.full(w, np.nan), np.full(w, np.nan)
    for x in range(w):
        y = np.nonzero(on[:, x])[0]
        if len(y) > 6: top[x], bot[x] = np.percentile(y, 1), np.percentile(y, 99)
    print(pattern, w, h, 'from', np.nanargmin(np.where(np.isnan(top), np.nan, np.arange(w))), 'to', w - 1 - np.isnan(top)[::-1].argmin()); return w, h, top, bot
class Mesh:
    def __init__(s, w, h): s.v, s.f, s.uv, s.w, s.h = [], [], [], w, h
    def add(s, p, u): s.v.append(p); s.uv.append((u[0] / s.w, 1 - u[1] / s.h)); return len(s.v) - 1
    def loft(s, rings, uvs, close=True):
        n = len(rings[0]); ids = [[s.add(p, u) for p, u in zip(r, q)] for r, q in zip(rings, uvs)]
        for a, b in zip(ids, ids[1:]): s.f += [(a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]) for k in range(n)]
        if close: s.f += [tuple(ids[0]), tuple(ids[-1])]
    def write(s, name, grip, cy, K, flat=False):
        """Picture x becomes -y in the game with the hand at zero, picture y becomes x."""
        me = bpy.data.meshes.new(name); me.from_pydata([(p[0], p[1], p[2]) for p in s.v], [], s.f); uv = me.uv_layers.new(name='uv')
        for l in me.loops: uv.data[l.index].uv = s.uv[l.vertex_index]
        import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        if not flat: me.polygons.foreach_set('use_smooth', [len(p.vertices) == 4 for p in me.polygons])
        vi, nor, uvs, idx = pack.split(me); v = np.array(s.v, float)
        side = grip[1]; turn = lambda p: np.stack([-p[:, 1] * side, -p[:, 0] * side, p[:, 2]], -1); w = turn((v - [grip[0], cy, 0]) * K)
        print(name, 'end', w[:, 1].min().round(3), 'pommel', w[:, 1].max().round(3), 'wide', np.abs(w[:, 0]).max().round(3))
        pack.write(f'{out}/{name}.glb', w[vi], turn(nor), uvs, idx, note='Built for this game from a generated picture')
def at(arr, x, wide): q = arr[max(0, int(x - wide)):int(x + wide) + 1]; return np.nanmedian(q)

# The wrestler's club: one knotted root. The knots stand out on all sides, not only where the picture shows them.
w, h, top, bot = outline('Wooden_club*'); M = Mesh(w, h); n = 12; cy = 378; K = .00086; rings, uvs = [], []; xs = np.r_[80, 96, np.linspace(120, 1240, 30), 1256, 1266]; rng = np.random.RandomState(4)
lump = rng.rand(len(xs), n) * .3 + .86
for k, x in enumerate(xs):
    t, b = at(top, x, 5), at(bot, x, 5); mid, r = (t + b) / 2, (b - t) / 2; thin = .52 + .48 * np.clip((x - 420) / 420, 0, 1); end = [.72, 1][x > 90] * [1, .8][x > 1260]
    rough = np.where(x < 470, 1, lump[k]); ang = np.arange(n) / n * 2 * np.pi
    rr = np.array([(0 + x + (rng.rand() - .5) * (20 if x > 500 else 0), cy + (mid - cy) * thin + math.cos(a) * r * thin * end * (1 if abs(math.sin(a)) < .3 else q), math.sin(a) * r * thin * end * q * .95) for a, q in zip(ang, np.broadcast_to(rough, n))])
    rings.append(rr); uvs.append([(x, mid + math.cos(a) * r * .86) for a in ang])
M.loft(rings, uvs); M.write('club', (330, 1), cy, K)

# The red giant's iron club: eight flat sides with a row of studs on each, and a ring at the end of the handle.
w, h, top, bot = outline('Heavy_iron_club*'); M = Mesh(w, h); n = 8; K = .00098; cy = 378; ang = (np.arange(n) + .5) / n * 2 * np.pi
prof = [(150, 36, .7), (168, 36, .7), (170, 27, .9), (500, 29, .9), (512, 34, .9), (545, 50, .9), (1180, 74, .9), (1222, 76, .9), (1226, 92, .9), (1276, 92, .9), (1286, 80, .9)]
M.loft([[(x, cy + math.cos(a) * r, math.sin(a) * r) for a in ang] for x, r, _ in prof], [[(x, cy + math.cos(a) * r * q) for a in ang] for x, r, q in prof])
for x in np.linspace(592, 1192, 10):
    r = np.interp(x, [545, 1180], [50, 74]) * math.cos(math.pi / n)
    for k in range(n):
        a = k / n * 2 * np.pi; o, t = np.array([0, math.cos(a), math.sin(a)]), np.array([0, -math.sin(a), math.cos(a)]); X = np.array([1., 0, 0]); c = np.array([x, cy, 0]) + o * r
        ring = lambda s, d: [tuple(c + o * d + X * s * i + t * s * j) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; u = [(x + i * 9, 378 + j * 9) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        M.loft([ring(13, -3), ring(12, 9), ring(7, 14)], [u] * 3)
R0, r0, m0 = 40, 9, 100
rr = [[(m0 + math.cos(p) * (R0 + r0 * math.cos(q)), cy + math.sin(p) * (R0 + r0 * math.cos(q)), r0 * math.sin(q)) for q in np.arange(6) / 6 * 2 * np.pi] for p in np.linspace(0, 2 * np.pi, 15)]
M.loft(rr, [[(p[0], p[1]) for p in r] for r in rr], close=False); M.write('studs', (320, 1), cy, K, flat=True)

# The traveller's sword: a thin straight blade with a ridge, no guard, cloth round the handle. In the picture the point is on the left.
w, h, top, bot = outline('Long_thin*'); M = Mesh(w, h); cy = 377; K = .00100
blade = [(58, .6), (120, 17), (180, 21), (700, 23), (985, 24)]
M.loft([[(x, cy - r, 0), (x, cy - r * .15, 5.5 * min(1, r / 17)), (x, cy + r * .15, 5.5 * min(1, r / 17)), (x, cy + r, 0), (x, cy + r * .15, -5.5 * min(1, r / 17)), (x, cy - r * .15, -5.5 * min(1, r / 17))] for x, r in blade], [[(x, cy - r * .9), (x, cy - r * .2), (x, cy + r * .3), (x, cy + r * .9), (x, cy + r * .3), (x, cy - r * .2)] for x, r in blade])
n = 10; ang = np.arange(n) / n * 2 * np.pi; grip = [(980, 15), (984, 21), (1000, 21), (1002, 16.5), (1282, 16.5), (1284, 20), (1304, 20), (1308, 15)]
M.loft([[(x, cy + math.cos(a) * r, math.sin(a) * r) for a in ang] for x, r in grip], [[(x, cy + math.cos(a) * 22) for a in ang] for x, r in grip]); M.write('frost', (1090, -1), cy, K)
