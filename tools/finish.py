"""The last step for a fighter model. Replaces the hands with closed fists (four separate fingers and a thumb wrapped round a handle)
and splits the weights over more bones: an upper chest, ribs that breathe, collar bones, helper bones that go half the way at each shoulder and elbow,
twist bones in both halves of the arm, and feet that can stand flat.
python tools/finish.py <hero|warlord|wrestler|beast|redgiant|traveller>      reads art/models/built/<name>.glb, writes public/models/<name>.glb
A fist is made in "hand space": the wrist is the origin, the forearm comes down -y, the thumb side is +x and the palm faces -z.
The printed HAND line must match src/render/model.ts."""
import sys, os, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glb, pack
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
unit = lambda a: a / np.linalg.norm(a)
PHI = 1.05          # The handle crosses the palm at this angle from the line of the forearm.
MODELS = {
    'hero': dict(shoulder=[-.0528, 1.4227, .1728], soft=(9, .21, .026), collar=(1.24, 1.36), elbow=[-.0336, 1.2259, .3312], wrist=[.0288, 1.0339, .48], size=1.06, handle=.0165, cuff=[.031, .027, .008], cut=.03, skin=[191, 148, 135], tint=[1, 1, 1], crease=.42, spikes=False, chest=[1.13, 1.35], ankle=[.075, .15]),
    # The four from tools/build_villains.py. 'reach' is how long the old hand is. The beast has claws and keeps them.
    'wrestler': dict(shoulder=[-.048, 1.3944, .312], soft=(7, .25, .032), collar=(1.21, 1.33), elbow=[-.048, 1.1304, .4848], wrist=[0, .8616, .6336], size=1.5, handle=.0285, cuff=[.047, .041, 0], cut=.004, skin=None, band=dict(colour=[222, 212, 196], up=.085), tint=[1, 1, 1], crease=.4, spikes=False, chest=[1.09, 1.31], ankle=[.09, .18], reach=.6, round=.26),
    'beast': dict(shoulder=[-.0864, 1.3941, .3552], soft=(7, .28, .034), collar=(1.21, 1.33), elbow=[-.0432, 1.0965, .4656], wrist=[0, .8181, .576], size=1.5, handle=.0285, cuff=[.05, .044, 0], cut=.004, skin=[76, 66, 59], tint=[1, 1, 1], crease=.4, spikes=False, chest=[1.13, 1.35], ankle=[.085, .17], claws=True),
    'redgiant': dict(shoulder=[-.0288, 1.3839, .2592], soft=(7, .24, .03), collar=(1.20, 1.32), elbow=[-.0288, 1.1631, .4032], wrist=[.0288, .9423, .528], size=1.4, handle=.0275, cuff=[.043, .037, 0], cut=.032, skin=[168, 84, 77], band=dict(colour=[70, 54, 44], up=.0), tint=[1, 1, 1], crease=.4, spikes=False, chest=[1.16, 1.38], ankle=[.09, .18], reach=.5, round=.24),
    'traveller': dict(shoulder=[-.0432, 1.4406, .1968], soft=(9, .21, .026), collar=(1.26, 1.38), elbow=[-.0048, 1.2006, .3408], wrist=[.0576, 1.0038, .4589], size=1.06, handle=.0165, cuff=[.031, .027, 0], cut=.004, skin=[62, 60, 57], tint=[1, 1, 1], crease=.5, spikes=False, chest=[1.15, 1.37], ankle=[.085, .165]),
    'warlord': dict(shoulder=[-.0096, 1.2977, .2064], soft=(3, .15, .022), collar=(1.16, 1.26), elbow=[0, 1.0865, .3312], wrist=[.0576, .9425, .4656], size=1.62, handle=.0286, cuff=[.047, .04, .0], cut=.02, skin=[72, 64, 58], tint=[1.25, 1.2, 1.16], crease=.22, spikes=True, legs=dict(hip=[0, .8945, .096], knee=[0, .4625, .1104], ankle=[-.05, .11, .155]), chest=[1.10, 1.30], ankle=[.08, .16]),
}
JOINT = {1: [5, 19, 20, 21, 36], -1: [8, 22, 23, 24, 37]}     # hand, first finger bones, the rest, thumb, the wrist end of the forearm
BONES = 45; FIXED = [17, 18, 39, 40, 41, 42, 43, 44]; ARM = {1: dict(sh=3, el=4, hand=5, clav=28, cap=30, twist=32, bend=34, wrist=36), -1: dict(sh=6, el=7, hand=8, clav=29, cap=31, twist=33, bend=35, wrist=37)}; RIBS = 38     # FIXED: shoulder plates, trunk, tail and hair keep their weights.

class Part:
    def __init__(s): s.p, s.c, s.w, s.t, s.f = [], [], [], [], []
    def ring_tube(s, rings, colors, weights, close_end=True):
        """Rings of points joined into a tube, with a point at the far end."""
        n = len(rings[0]); base = len(s.p); first = len(s.f)
        for k, (r, col, w) in enumerate(zip(rings, colors, weights)):
            for q in range(n): s.p.append(r[q]); s.c.append(col[q]); s.w.append(w); s.t.append((q / n, k / len(rings)))
        for k in range(len(rings) - 1):
            for q in range(n):
                a, b = base + k * n + q, base + k * n + (q + 1) % n; s.f += [(a, b, b + n), (a, b + n, a + n)]
        if close_end:
            tip = len(s.p); s.p.append(np.mean(rings[-1], 0)); s.c.append(colors[-1].mean(0)); s.w.append(weights[-1]); s.t.append((.5, 1)); k = base + (len(rings) - 1) * n
            s.f += [(k + q, k + (q + 1) % n, tip) for q in range(n)]
        p = np.array(s.p); f = np.array(s.f[first:]); mid = p[base:].mean(0)
        # The signed volume tells whether the faces look outward.
        if np.einsum('ij,ij->', p[f[:, 0]] - mid, np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])) < 0: s.f[first:] = [q[::-1] for q in s.f[first:]]

SHADE = .52   # Vertex colours are stored this much darker so that metal can be brighter than the picture. rig.ts undoes it.
def fist(m):
    s, hr = m['size'], m['handle']; z = np.array([0, 0, 1.])
    a = np.array([np.sin(PHI), -np.cos(PHI), 0]); u = np.array([-np.cos(PHI), -np.sin(PHI), 0])
    thick = .0135 * s; rf = .0094 * s; sp = .0192 * s; rt = .0112 * s
    G = np.array([.006 * s, -.070 * s, -(thick + hr)])
    P = Part(); H = {0: 1.}
    def at(al, th, r): th = np.radians(th); return G + a * al + u * np.sin(th) * r + z * np.cos(th) * r
    # The palm: a loft from the wrist to the knuckles that turns as it goes, because the knuckles follow the handle.
    x = np.array([1., 0, 0]); cw, cd, cx = m['cuff']
    def oval(c, major, hw, hd, flat, n=14):
        t = np.arange(n) / n * 2 * np.pi; q = lambda v: np.sign(v) * np.abs(v) ** flat
        return np.array([c + major * hw * q(np.cos(k)) + z * hd * q(np.sin(k)) for k in t])
    C = lambda al, uu, zz: np.array([G[0], G[1], 0]) + a * al + u * uu + z * zz
    loft = [(np.array([cx, .07 * s, 0]), x, cw * .93, cd * .93, .9), (np.array([cx, .012 * s, 0]), x, cw * .92, cd * .85, .9), (np.array([cx + .001, -.012 * s, .001]), unit(x + a * .2), .033 * s, .0195 * s, .85),
            (C(-.002 * s, -.030 * s, .001), unit(x + a), .037 * s, .0165 * s, .75), (C(0, -.004 * s, .001), a, .0395 * s, thick * 1.05, .7), (C(0, .014 * s, 0), a, .0395 * s, thick * .98, .7), (C(0, .026 * s, -.003 * s), a, .037 * s, thick * .62, .75)]
    rings = [oval(*q) for q in loft]; sh = [np.array([[1, 1, 1]] * 14) * np.where(np.sin(np.arange(14) / 14 * 2 * np.pi) < -.3, .72, 1)[:, None] for _ in rings]
    P.ring_tube(rings, sh, [{4: 1.}, {4: .5, 0: .5}] + [{0: 1.}] * (len(rings) - 2))
    # The ball of the thumb.
    c = C(.016 * s, -.030 * s, -.010 * s); rr = []
    for k in np.linspace(-.95, .95, 6): w = np.sqrt(1 - k * k); rr.append(np.array([c + unit(a * .5 - u) * k * .030 * s + unit(a + u * .5) * np.cos(t) * w * .020 * s + z * np.sin(t) * w * .017 * s for t in np.arange(8) / 8 * 2 * np.pi]))
    P.ring_tube(rr, [np.ones((8, 3)) * .93] * 6, [{0: 1.}] * 6)
    def tube(path, radii, side, weights, n=8, squash=1.0, inner=None):
        rings, cols = [], []
        for k, (p, r) in enumerate(zip(path, radii)):
            d = unit(path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]); sd = unit(side - d * (side @ d)); nn = np.cross(d, sd)
            t = np.arange(n) / n * 2 * np.pi + np.pi / n
            rings.append(np.array([p + sd * np.cos(q) * r * squash + nn * np.sin(q) * r for q in t])); out = unit(p - (inner if inner is not None else G) - a * ((p - G) @ a))
            col = []
            for q in t:
                v = sd * np.cos(q) + nn * np.sin(q); face = v @ out
                shade = m['crease'] + (1 - m['crease']) * np.clip(face * .85 + .35, 0, 1) ** 1.2; red = np.clip(face, 0, 1) * .05
                col.append([shade * (1 + red * .4), shade * (1 - red * .5), shade * (1 - red * .7)])
            cols.append(np.array(col))
        P.ring_tube(rings, cols, weights)
    knuckles, mids = [], []
    for k in range(4):
        al = (1.5 - k) * sp; r = rf * [1.0, 1.05, 1.0, .88][k]; reach = [0, 4, 2, -4][k] * .0004 * s
        K = np.array([G[0], G[1], 0]) + a * al + u * (.021 * s + reach) + z * .002 * s
        A = at(al, 98, hr + r * 2.0 + reach); B = at(al, 172, hr + r * 1.28); T = at(al, 236 + [0, 4, 6, 0][k], hr + r * 1.12)
        knuckles.append(K); mids.append(A)
        bend = lambda p, q, t: p + (q - p) * t
        path = [K - u * r * 1.3, K, bend(K, A, .45), bend(K, A, .86), A, bend(A, B, .18), bend(A, B, .6), bend(B, A, .1), bend(B, T, .3), bend(B, T, .75), T]
        rad = np.array([.95, 1.14, .98, 1.02, 1.08, 1.02, .94, .98, .94, .86, .55]) * r
        one, two = {1: 1.}, {2: 1.}
        tube(path, rad, a, [{0: 1.}, {0: .5, 1: .5}, one, one, {1: .5, 2: .5}, two, two, two, two, two, two], squash=1.0)
        if m['spikes']:
            for p0, d, w in ((bend(K, A, .28), unit(u * .8 + z * .75), one), (A, unit(u - z * .25), {1: .5, 2: .5})):
                L = .021 * s if w is one else .012 * s; f = unit(np.cross(d, a)); ring = lambda r_, h: np.array([p0 + d * h + a * np.cos(q) * r_ + f * np.sin(q) * r_ for q in np.arange(5) / 5 * 2 * np.pi])
                P.ring_tube([ring(.0085 * s, .003 * s), ring(.0012 * s, L)], [np.ones((5, 3)) * 1.1, np.ones((5, 3)) * 1.9], [w, w])
    T0 = C(.018 * s, -.040 * s, -.010 * s); T1 = at(.040 * s, 262, hr + rt * 1.55); T2 = at(.041 * s, 214, hr + rf * .9 + rt * 1.25); T3 = at(.024 * s, 160, hr + rf * 2.05 + rt * 1.0)
    bend = lambda p, q, t: p + (q - p) * t
    path = [T0, bend(T0, T1, .55), bend(T0, T1, .9), bend(T1, T2, .2), bend(T1, T2, .8), bend(T2, T3, .15), bend(T2, T3, .6), bend(T2, T3, .88), T3]
    tube(path, np.array([1.25, 1.18, 1.08, 1.05, 1.0, 1.04, 1.02, .88, .5]) * rt, unit(a + z * .2), [{0: 1.}, {0: .5, 3: .5}] + [{3: 1.}] * 7)
    info = dict(grip=G, knuckle=np.mean(knuckles, 0), mid=np.mean(mids, 0), thumb=T0)
    return P, {k: np.round(v, 4).tolist() for k, v in info.items()}

def patch(im, colour, size=34):
    """The square of the picture closest to one plain colour, so the fist gets real skin or leather grain."""
    d = np.abs(im - colour).max(2); bad = np.minimum(d, 90) ** 1.5; c = np.pad(bad.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    s = c[size:, size:] - c[:-size, size:] - c[size:, :-size] + c[:-size, :-size]; y, x = np.unravel_index(s.argmin(), s.shape)
    print('patch', x, y, 'mean', im[y:y + size, x:x + size].mean((0, 1)).round(), 'off by', (s.min() / size ** 2) ** (1 / 1.5)); return x, y, size

name = sys.argv[1]; m = MODELS[name]; A, idx, note = glb.read(f'{root}/art/models/built/{name}.glb'); print('before', len(idx), 'tris')
im = np.asarray(Image.open(f'{root}/public/models/{name}.webp').convert('RGB')).astype(float); N = im.shape[0]
if m['skin'] is None:
    # Bare arms: the fist takes the colour the lower half of the forearm has in the picture.
    e_, w_ = np.array(m['elbow']), np.array(m['wrist']); t = (A['POSITION'] - e_) @ (w_ - e_) / ((w_ - e_) @ (w_ - e_)); near = (t > .55) & (t < .85) & (np.linalg.norm(A['POSITION'] - e_ - t[:, None] * (w_ - e_), axis=1) < .13)
    q = np.clip((A['TEXCOORD_0'][near] * N).astype(int), 0, N - 1); m['skin'] = np.median(im[q[:, 1], q[:, 0]], 0); print('forearm colour', m['skin'])
if 'band' in m: bx, by, bs = patch(im, np.array(m['band']['colour'], float), 26)
px, py, ps = patch(im, np.array(m['skin'], float))
P, info = fist(m); el, wr = np.array(m['elbow']), np.array(m['wrist'])
def turn(d):
    """The rotation that takes straight down onto d by the shortest way, like setFromUnitVectors."""
    D = np.array([0, -1., 0]); x = np.cross(D, d); c = D @ d; K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
pos, nor, uv, J, W = A['POSITION'], A['NORMAL'], A['TEXCOORD_0'], A['JOINTS_0'], A['WEIGHTS_0'] / 255.
keep = np.ones(len(pos), bool)
# More bones: spread the full weights out, move part of them, and keep the four largest.
full = np.zeros((len(pos), BONES)); np.add.at(full, (np.arange(len(pos))[:, None], J), W)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
up = step(*m['chest'], pos[:, 1]); full[:, 25] = full[:, 1] * up; full[:, 1] *= 1 - up
low = 1 - step(*m['ankle'], pos[:, 1])
for knee, foot in ((10, 26), (12, 27)): full[:, foot] = full[:, knee] * low; full[:, knee] *= 1 - low
# The arms. First the edge of each arm's weight is brushed soft along the surface, so the shoulder has no hard line and nothing leaks from the arm to the ribs beside it.
# The brush reaches over the cuts in the skin, where the two sides do not share corners, but not to a surface that faces the other way.
for side in (1, -1):
    b = ARM[side]; mir = np.array([1, 1, side]); s_, e_, w_ = (np.array(m[k]) * mir for k in ('shoulder', 'elbow', 'wrist')); ua, L = unit(e_ - s_), np.linalg.norm(e_ - s_); fa, LF = unit(w_ - e_), np.linalg.norm(w_ - e_)
    arm = full[:, [b['sh'], b['el'], b['hand']]].sum(1); rounds, wide, size = m['soft']; far = np.linalg.norm(pos - s_, axis=1); brush = 1 - step(wide * .55, wide, far)
    zone = np.nonzero(far < wide + 2 * size)[0]; q, nq = pos[zone], nor[zone]; near = np.exp(-((q[:, None] - q[None]) ** 2).sum(2) / size ** 2) * np.clip(nq @ nq.T * 1.5 + .2, 0, 1); near /= near.sum(1, keepdims=True)
    for _ in range(rounds): arm[zone] += brush[zone] * (near @ arm[zone] - arm[zone])
    was = np.maximum(full[:, [b['sh'], b['el'], b['hand']]].sum(1), 1e-9); now = arm; fixed = full[:, FIXED].sum(1); now = np.minimum(now, 1 - fixed)
    rest = np.maximum(1 - was - fixed, 1e-9); bare = was > 1 - 1e-4 - fixed        # inside the arm there is no chest weight to grow from, so it is made
    chest = step(*m['chest'], pos[:, 1]); others = [k for k in range(28) if k not in (b['sh'], b['el'], b['hand'], 17, 18)]
    scale = np.where(bare, 0, (1 - fixed - now) / rest); full[:, others] *= scale[:, None]; full[bare, 25] += ((1 - fixed - now) * chest)[bare]; full[bare, 1] += ((1 - fixed - now) * (1 - chest))[bare]
    part = full[:, [b['sh'], b['el'], b['hand']]] / was[:, None]; part[was < 1e-6] = [1, 0, 0]
    # The way from body to arm goes over a helper that turns half as far, like the bend of a curve. That is what keeps the shoulder round.
    a_, t_ = now * part[:, 0], 1 - fixed - now; cap = 2 * a_ * t_
    full[:, b['cap']] = cap; full[:, b['sh']] = np.maximum(a_ - cap * .5, 0); chestw = full[:, [1, 25]].sum(1); full[:, [1, 25]] *= (np.maximum(chestw - cap * .5, 0) / np.maximum(chestw, 1e-9))[:, None]
    # The upper arm does not twist at the shoulder and twists fully at the elbow. The forearm twists with the hand at the wrist.
    along_ = (pos - s_) @ ua / L; free = 1 - step(.1, .8, along_); full[:, b['twist']] = full[:, b['sh']] * free; full[:, b['sh']] *= 1 - free
    fore = now * part[:, 1]; lower = step(.35, .95, (pos - e_) @ fa / LF); both = 2 * now * part[:, 0] * fore / np.maximum(now * part[:, 0] + fore, 1e-9); full[:, b['bend']] = both
    up_ = full[:, [b['sh'], b['twist']]].sum(1); full[:, [b['sh'], b['twist']]] *= (np.maximum(up_ - both * .5, 0) / np.maximum(up_, 1e-9))[:, None]; fore = np.maximum(fore - both * .5, 0)
    full[:, b['el']] = fore * (1 - lower); full[:, b['wrist']] = fore * lower; full[:, b['hand']] = now * part[:, 2]
    # The collar bone carries the top of the chest beside the shoulder.
    col = step(.035, abs(s_[2]) * .85, pos[:, 2] * side) * step(*m['collar'], pos[:, 1]); take = full[:, 25] * col; full[:, 25] -= take; full[:, b['clav']] = take
# Ribs: the front and the sides of the chest, which swell with each breath.
swell = step(m['chest'][0] - .04, m['chest'][0] + .1, pos[:, 1]) * (1 - step(m['collar'][0] + .02, m['collar'][1] + .03, pos[:, 1])) * .8
take = full[:, [1, 25]] * swell[:, None]; full[:, [1, 25]] -= take; full[:, RIBS] = take.sum(1)
new, rims = [], np.zeros(len(pos), bool)
for side in (1, -1) if not m.get('claws') else ():
    mir = np.array([1, 1, side]); w_ = wr * mir; Q = turn(unit((wr - el) * mir)); h = (pos - w_) @ Q
    off = ((h[:, 1] < m['cut']) & (np.linalg.norm(h, axis=1) < m.get('reach', .32)) & (pos[:, 2] * side > abs(w_[2]) - .11) & (np.hypot(h[:, 0], h[:, 2]) < m.get('round', .17)))
    # Triangles across the cut keep their inner part, so the sleeve ends in a clean edge.
    edge = np.unique(np.sort(np.concatenate([idx[:, [0, 1]], idx[:, [1, 2]], idx[:, [2, 0]]]), 1), axis=0); edge = np.concatenate([edge, edge[:, ::-1]]); edge = edge[off[edge[:, 0]] & ~off[edge[:, 1]]]
    t = (m['cut'] - h[edge[:, 1], 1]) / np.minimum(h[edge[:, 0], 1] - h[edge[:, 1], 1], -1e-6); spot = pos[edge[:, 1]] + (pos[edge[:, 0]] - pos[edge[:, 1]]) * np.clip(t, 0, 1)[:, None]
    total, count = np.zeros_like(pos), np.zeros(len(pos)); np.add.at(total, edge[:, 0], spot); np.add.at(count, edge[:, 0], 1); rim = count > 0
    # Corners that share a place have to move to one place.
    _, same = np.unique(np.round(pos, 4), axis=0, return_inverse=True); same = same.reshape(-1); gt, gc = np.zeros((same.max() + 1, 3)), np.zeros(same.max() + 1); np.add.at(gt, same, total); np.add.at(gc, same, count)
    pos[rim] = (gt[same] / np.maximum(gc[same], 1)[:, None])[rim]; full[rim] = 0; full[rim, JOINT[side][4]] = 1; keep &= ~(off & ~rim); rims |= rim
    if 'band' in m:
        # A strip of cloth or leather wound round the wrist, from the forearm down onto the fist, over the place where the two were joined.
        n_ = 16; t = np.arange(n_) / n_ * 2 * np.pi; b_ = m['band']; cw, cd, cx = m['cuff']; ins = not b_['up']; rings = []
        mine = ~off & (np.hypot(h[:, 0], h[:, 2]) < .13) & (pos[:, 2] * side > abs(w_[2]) - .2); mid_ = np.median(h[mine & (np.abs(h[:, 1] - m['cut'] - .02) < .03)][:, [0, 2]], 0)
        def around(y, grow):
            # As wide as the arm is there in each direction.
            q = h[mine & (np.abs(h[:, 1] - y) < .024)][:, [0, 2]] - mid_; a_ = np.arctan2(q[:, 1], q[:, 0]); r = np.hypot(q[:, 0], q[:, 1])
            wide = np.array([np.max(r[np.abs(np.angle(np.exp(1j * (a_ - k)))) < .45], initial=np.median(r)) for k in t]); wide = (wide + np.roll(wide, 1) + np.roll(wide, -1)) / 3; wide = np.maximum(wide, np.median(r)) + grow
            return np.stack([mid_[0] + np.cos(t) * wide, np.full(n_, y), mid_[1] + np.sin(t) * wide], 1)
        rings = [around(m['cut'] + .014, -.016), around(m['cut'], -.02)] if ins else [around(m['cut'] + b_['up'] * k, g_) for k, g_ in ((1, -.004), (.97, .02), (.66, .025), (.33, .025), (.03, .02))]
        rings += [np.stack([cx + np.cos(t) * cw * k, np.full(n_, m['cut'] - d_ - .012 * ins), np.sin(t) * cd * k], 1) for d_, k in ((.024, 1.12), (.032, .96))]
        B = Part(); B.ring_tube(rings, [np.full((n_, 3), .9 if k % 2 else .78) for k in range(len(rings))], [{4: 1.}] * (len(rings) - 2) + [{4: .5, 0: .5}] * 2, close_end=False)
        p = np.array(B.p); f = np.array(B.f); fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); out_ = p[f].mean(1); out_[:, 1] = 0
        if (fn * out_).sum() < 0: f = f[:, ::-1]
        p = p * [1, 1, 1]; f = f[:, ::1]; vn = np.zeros_like(p); fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        for k in range(3): np.add.at(vn, f[:, k], fn)
        t2 = np.array(B.t); j4, w4 = np.zeros((len(p), 4), int), np.zeros((len(p), 4))
        for k, w in enumerate(B.w):
            for c, (b, v) in enumerate(w.items()): j4[k, c] = JOINT[side][b]; w4[k, c] = v
        new.append((p @ Q.T + w_, vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12) @ Q.T, np.stack([(bx + 2 + t2[:, 0] * (bs - 4)) / N, (by + 2 + t2[:, 1] * (bs - 4)) / N], 1), j4, w4, np.array(B.c), f))
    p = np.array(P.p) * mir; f = np.array(P.f)[:, ::side]
    fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); vn = np.zeros_like(p)
    for k in range(3): np.add.at(vn, f[:, k], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    t = np.array(P.t); q = np.stack([(px + 3 + t[:, 0] * (ps - 6)) / N, (py + 3 + t[:, 1] * (ps - 6)) / N], 1)
    j4, w4 = np.zeros((len(p), 4), int), np.zeros((len(p), 4))
    for k, w in enumerate(P.w):
        for c, (b, v) in enumerate(w.items()): j4[k, c] = JOINT[side][b]; w4[k, c] = v
    new.append((p @ Q.T + w_, vn @ Q.T, q, j4, w4, np.array(P.c) * m['tint'], f))
J = np.argsort(-full, 1)[:, :5]; W = np.take_along_axis(full, J, 1)
# Four bones a corner. The rest is taken off evenly, so corners that nearly touch keep nearly the same weights and no crack opens.
W = np.maximum(W[:, :4] - W[:, 4:], 0); J = J[:, :4]; W /= W.sum(1, keepdims=True)
# Legs under the cloth, for a model that was made without them.
if 'legs' in m:
    hip, knee, ankle = (np.array(m['legs'][k]) for k in ('hip', 'knee', 'ankle')); n = 10
    for side in (1, -1):
        mir = np.array([1, 1, side]); L = Part(); joints = [[9, 10], [11, 12]][side < 0]
        path = [hip, hip * .6 + knee * .4, knee + (hip - knee) * .12, knee, knee + (ankle - knee) * .15, knee * .55 + ankle * .45, ankle]; rad = [.07, .068, .054, .053, .05, .053, .04]; thick = [1.12, 1.12, 1.08, 1.1, 1.05, 1.1, 1.1]
        rings = [np.array([p + np.array([np.cos(t) * r * f, 0, np.sin(t) * r]) for t in np.arange(n) / n * 2 * np.pi]) for p, r, f in zip(path, rad, thick)]
        L.ring_tube(rings, [np.full((n, 3), .8)] * 7, [{0: 1.}] * 3 + [{0: .5, 1: .5}] + [{1: 1.}] * 3)
        p = np.array(L.p) * mir; f = np.array(L.f)[:, ::side]; fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); vn = np.zeros_like(p)
        for k in range(3): np.add.at(vn, f[:, k], fn)
        t = np.array(L.t); j4, w4 = np.zeros((len(p), 4), int), np.zeros((len(p), 4))
        for k, w in enumerate(L.w):
            for c, (b, v) in enumerate(w.items()): j4[k, c] = joints[b]; w4[k, c] = v
        new.append((p, vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12), np.stack([(px + 3 + t[:, 0] * (ps - 6)) / N, (py + 3 + t[:, 1] * (ps - 6)) / N], 1), j4, w4, np.array(L.c), f))
tri = idx[keep[idx].all(1) & ~rims[idx].all(1)]; used = np.unique(tri); back = np.full(len(pos), -1); back[used] = np.arange(len(used))
out = [[pos[used]], [nor[used]], [uv[used]], [J[used]], [W[used]], [np.ones((len(used), 3))], [back[tri]]]; n = len(used)
for part in new:
    for k in range(6): out[k].append(part[k])
    out[6].append(part[6] + n); n += len(part[0])
pos, nor, uv, J, W, col, idx = [np.concatenate(q) for q in out]
pack.write(f'{root}/public/models/{name}.glb', pos, nor, uv, idx, J, W, note, np.clip(col * SHADE, 0, 1))
print('fist', len(P.p), 'verts', len(P.f), 'tris each'); print('HAND', json.dumps(info), 'phi', PHI)
