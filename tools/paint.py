"""Picture tools shared by build_court.py and build_places.py: soft masks, filling holes, and saving for the web."""
import sys, os, cv2, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/../public/places/'; CHECK = sys.argv[1] if len(sys.argv) > 1 else None
W, H = 2000, 1125
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
step = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))
light = lambda a: a @ np.array([.114, .587, .299], np.float32)
def poly(*pts, soft=0):
    m = np.zeros((H, W), np.float32); cv2.fillPoly(m, [np.array(pts, np.int32)], 1); return blur(m, soft) if soft else m
def guided(guide, a, r, eps):
    box = lambda v: cv2.blur(v, (r * 2 + 1, r * 2 + 1)); mg, ma = box(guide), box(a)
    k = (box(guide * a) - mg * ma) / (box(guide * guide) - mg * mg + eps); return box(k) * guide + box(ma - k * mg)
def spread(img, known, passes=9):
    """Fills unknown parts smoothly from what is known round them, from coarse to fine."""
    pyr = [(img * known[..., None], known)]
    for _ in range(passes):
        c, w = pyr[-1]
        if min(w.shape) < 3: break
        pyr.append((cv2.pyrDown(c), cv2.pyrDown(w)))
    full = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-4)[..., None]
    for c, w in pyr[-2::-1]:
        up = cv2.pyrUp(full, dstsize=(w.shape[1], w.shape[0])); a = np.clip(w, 0, 1)[..., None]; full = c + up * (1 - a)
    return full
def patch(img, hole, reach):
    """Fills gaps along each row with what lies left and right of them, folded back and forth, so the grain of the painting stays."""
    out, base = img.copy(), spread(img, 1 - np.clip(hole, 0, 1)); h = hole > .04
    edges = lambda r: np.flatnonzero(np.diff(np.concatenate([[0], r.astype(int), [0]])))
    for y in np.where(h.any(1))[0]:
        r = h[y].copy()
        # A sliver between two gaps is too short to copy from, so it counts as gap.
        for a, b in zip(edges(~r)[::2], edges(~r)[1::2]):
            if b - a < 40: r[a:b] = True
        ends = np.concatenate([[0], edges(r), [len(r)]])
        for i in range(1, len(ends) - 1, 2):
            a, b = ends[i], ends[i + 1]; x = np.arange(a, b); t = (x - a + .5) / (b - a); col = np.zeros((len(x), 3)); wt = np.zeros(len(x))
            for size, near, w in ((min(reach, a - ends[i - 1]), x - a, 1 - t), (min(reach, ends[i + 2] - b), b - 1 - x, t)):
                if size < 12: continue
                f = near % (2 * size); f = np.where(f < size, f, 2 * size - 1 - f); s = a - 1 - f if w[0] > .5 or len(x) == 1 and w is not t else b + f
                w = w ** 1.5 + .001; col += img[y, s] * w[:, None]; wt += w
            out[y, a:b] = col / wt[:, None] if wt.any() else base[y, a:b]
    return out
def graft(img, src, hole, s=22, lo=.25, hi=2.5):
    """Fills gaps with another picture, brought to the brightness and colour of what lies round each gap."""
    k = 1 - (hole > .02).astype(np.float32); mean = lambda v: blur(v * k[..., None], s) / np.maximum(blur(k, s), 1e-3)[..., None]
    near = (blur(k, s) > .12).astype(np.float32); tone = spread(np.clip((mean(img) + .01) / (mean(src) + .01), lo, hi), near)
    t = np.clip(blur(cv2.dilate(hole, np.ones((5, 5))), 1.6), 0, 1)[..., None]; return img * (1 - t) + np.clip(src * tone, 0, 1) * t
def save(name, img, alpha=None, box=None, scale=1, q=90):
    """Writes a picture for the game. box is left, top, right, bottom."""
    x0, y0, x1, y1 = box or (0, 0, img.shape[1], img.shape[0]); c = np.clip(img[y0:y1, x0:x1], 0, 1)
    if alpha is not None:
        # Colour is carried past the edge, so no dark or light rim appears when the picture is scaled.
        al = alpha[y0:y1, x0:x1]; solid = (al > .6).astype(np.float32); c = np.clip(np.where(al[..., None] > .6, c, spread(c, solid)), 0, 1); c = np.dstack([c, al])
    if scale != 1: c = cv2.resize(c, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LANCZOS4)
    c = (np.clip(c, 0, 1) * 255 + .5).astype(np.uint8); p = Image.fromarray(cv2.cvtColor(c, cv2.COLOR_BGRA2RGBA if c.shape[2] == 4 else cv2.COLOR_BGR2RGB))
    p.save(OUT + name + '.webp', quality=q, method=5, exact=True); print(name, p.size, os.path.getsize(OUT + name + '.webp') // 1024, 'KB')
    if CHECK:
        if p.mode == 'RGBA': b = Image.new('RGBA', p.size, (200, 60, 160, 255)); b.alpha_composite(p); p = b.convert('RGB')
        Image.eval(p, lambda v: min(255, int(v * 1.6))).save(CHECK + '/' + name + '.png')
