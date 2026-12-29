"""Builds the warlord's mace from the painted side view: solid shapes traced over the picture, with the picture as their texture.
blender -b --factory-startup -P tools/build_mace.py -- <out folder>
Game space: the handle runs down -y from the hand, the wide side of the head lies in the x direction."""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import pack
out = sys.argv[sys.argv.index('--') + 1]
W, H, CY, HAND, K = 1344, 756, 378, 985, .00102
bm = bmesh.new(); uvl = bm.loops.layers.uv.new('uv')
def solid(poly, z0, z1, inset=.0, flip=False, top=None):
    """A traced outline pushed from depth z0 to z1; inset narrows the outer face."""
    p = np.array(poly, float); mid = p.mean(0); far = mid + (p - mid) * (1 - inset)
    a = [bm.verts.new((q[0], q[1], z0)) for q in p]; b = [bm.verts.new((q[0], q[1], z1)) for q in far]
    m = len(p); faces = [bm.faces.new(a), bm.faces.new(b)] + [bm.faces.new((a[k], a[(k + 1) % m], b[(k + 1) % m], b[k])) for k in range(m)]
    for f in faces:
        for l in f.loops:
            q = mid + (np.array(l.vert.co[:2]) - mid) * .93; l[uvl].uv = (q[0] / W, 1 - q[1] / H)
def tube(x0, x1, r0, r1, n=10, px=None):
    ring = lambda x, r: [bm.verts.new((x, CY + r * math.cos(k * math.tau / n), r * math.sin(k * math.tau / n))) for k in range(n)]
    a, b = ring(x0, r0), ring(x1, r1)
    faces = [bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])) for k in range(n)] + [bm.faces.new(a), bm.faces.new(b)]
    for f in faces:
        for l in f.loops:
            q = l.vert.co; l[uvl].uv = ((px or q.x) / W, 1 - (CY + (q.y - CY) * .85) / H)
def cone(base, tip, r, uv=(1212, 380)):
    base, tip = Vector(base), Vector(tip); q = (tip - base).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    g = bmesh.ops.create_cone(bm, segments=4, radius1=r, radius2=.5, depth=(tip - base).length, cap_ends=True, matrix=Matrix.Translation((base + tip) / 2) @ q)
    for vv in g['verts']:
        for l in vv.link_loops: l[uvl].uv = ((uv[0] + (vv.co.x - base.x) * .1) / W, 1 - (uv[1] + (vv.co.y - base.y) * .1) / H)
D = 108
block = [(143, 205), (160, 185), (350, 185), (368, 205), (368, 552), (350, 572), (160, 572), (143, 552)]
solid(block, -D + 18, D - 18)
mirror = lambda poly: [(a, H - b) for a, b in poly]
skull = [(172, 345), (200, 315), (262, 310), (300, 330), (350, 335), (405, 362), (408, 392), (370, 412), (300, 425), (262, 440), (200, 440), (172, 415)]
horn = [(78, 318), (110, 292), (150, 288), (190, 308), (205, 330), (180, 345), (150, 322), (110, 326)]
for s in (1, -1):
    solid(block, s * (D - 18), s * D, .07)
    solid(skull, s * D, s * (D + 30), .12); solid([tuple(np.array([285, 378]) + (np.array(q) - [285, 378]) * .88) for q in skull], s * (D + 30), s * (D + 58), .38)
    for h in (horn, mirror(horn)): solid(h, s * (D + 8), s * (D + 34), .15)
    for px, py in ((180, 225), (335, 225), (180, 530), (335, 530)): cone((px, py, s * (D - 4)), (px, py, s * (D + 72)), 17)
for sp in ([(173, 80), (205, 108), (222, 120), (232, 192), (192, 192)], [(336, 118), (332, 150), (318, 192), (288, 192), (300, 140)], [(65, 235), (108, 237), (152, 262), (152, 290), (110, 268)],
           [(446, 241), (405, 238), (356, 262), (356, 292), (410, 268)], [(38, 398), (72, 362), (146, 360), (146, 398)], [(72, 512), (110, 485), (152, 472), (152, 500), (118, 520)],
           [(450, 521), (425, 490), (356, 460), (356, 488), (400, 512)], [(177, 682), (186, 610), (200, 566), (235, 566), (222, 640)], [(340, 668), (300, 610), (292, 566), (328, 566), (342, 628)]):
    solid(sp, -11, 11); 
tube(355, 490, 40, 38, 12); tube(488, 1126, 28, 28, 10); tube(838, 876, 36, 36, 10); tube(1122, 1164, 38, 38, 10); tube(1160, 1190, 40, 57, 8); tube(1190, 1245, 57, 57, 8); tube(1245, 1272, 57, 34, 8)
cone((1262, 378, 0), (1306, 378, 0), 17)
for a in range(4): dy, dz = math.cos(a * math.pi / 2), math.sin(a * math.pi / 2); cone((1212, 378 + dy * 52, dz * 52), (1212, 378 + dy * 88, dz * 88), 17)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('mace'); bm.to_mesh(me)
vi, nor, uv, idx = pack.split(me); v = np.array([p.co for p in me.vertices])
spin = lambda p: np.stack([p[:, 1], p[:, 0], -p[:, 2]], -1)     # picture x to y, picture y to x
pack.write(f'{out}/mace.glb', spin(v - [HAND, CY, 0])[vi] * K, spin(nor), uv, idx, note='Built for this game from a generated picture')
