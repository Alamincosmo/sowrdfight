"""Prepares the rain courtyard for its 3D set. One painting goes in, four pictures come out:
  court-scene   floor, platform, hall and right wall, with everything that stands free taken out and filled in
  court-back    the end wall with gate, bamboo and sky, also where hall and right wall hide them
  court-hall    columns, beams, lanterns and roof, cut out
  court-bamboo  the bamboo in front, cut out
Run: python tools/build_court.py [folder for check pictures]"""
import cv2, numpy as np
from paint import HERE, H, W, blur, guided, patch, poly, save, spread, step, xx, yy
im = cv2.imread(HERE + '/../art/backgrounds/1-courtyard.jpg').astype(np.float32) / 255; assert im.shape[:2] == (H, W)
L = im @ np.array([.114, .587, .299], np.float32); green = im[..., 1] - (im[..., 0] + im[..., 2]) / 2
tint = blur(green, 1.5) / (blur(L, 1.5) + .03)
around = blur(cv2.morphologyEx(blur(L, 1.2), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))), 8)
dark = np.clip((around - L) / (around * .42 + .01), 0, 1)

# Bamboo in front: greener than anything behind it, with edges taken from the light.
zone = poly((1370, -5), (2005, -5), (2005, 900), (1880, 893), (1800, 880), (1755, 850), (1740, 800), (1800, 730), (1830, 690), (1640, 620), (1640, 560), (1700, 500), (1760, 520), (1800, 500), (1770, 420), (1590, 440), (1590, 330), (1440, 330), (1430, 250), (1390, 90), soft=5)
core = step(tint, .07, .115); near = np.maximum(core, dark * step(cv2.dilate(tint, np.ones((7, 7))), .062, .10))
near = np.clip(guided(L, near, 4, 4e-4) * 1.25 - .1, 0, 1) * zone
near = np.maximum(near, step(near, .35, .7))
near[(yy > 893) | (xx < 1395)] = 0
# The low branch against the pale wall is too thin for its colour, so there the dark lines alone decide.
low = poly((1650, 605), (1695, 535), (1740, 512), (1822, 540), (1850, 640), (1838, 665), (1808, 640), (1782, 590), (1760, 640), (1700, 628), soft=2)
near = np.maximum(near, step(np.clip((around - L) / (around + .01), 0, 1), .22, .45) * low)
# Loose specks are noise, not leaves.
n, lab, stat, _ = cv2.connectedComponentsWithStats((near > .2).astype(np.uint8)); keep = stat[:, cv2.CC_STAT_AREA] > 260; keep[0] = False
near = near * cv2.dilate(keep[lab].astype(np.uint8), np.ones((5, 5)))

# Everything in front at the hall: columns, beams, lanterns, eave and roof.
front = poly((-5, -5), (-5, 334), (120, 345), (185, 402), (172, 420), (172, 770), (161, 778), (161, 800), (232, 800), (232, 776), (217, 768), (217, 412), (232, 412), (262, 393), (395, 432), (424, 470), (424, 732), (414, 740), (416, 760), (466, 760), (467, 738), (457, 730), (457, 468), (510, 480), (530, 490), (540, 499), (540, 716), (531, 722), (533, 741), (573, 741), (575, 722), (567, 714), (567, 476), (585, 466), (600, 453), (612, 440), (698, 432), (692, 406), (722, 396), (738, 376), (746, 346), (758, 312), (750, 307), (735, 334), (700, 345), (650, 337), (577, 317), (584, 303), (565, 284), (551, 281), (549, 299), (500, 269), (450, 234), (400, 179), (380, 150), (376, 110), (362, 114), (355, 90), (342, 94), (340, 128), (270, 84), (200, 44), (130, -5))
for x, y, k in ((247, 448, 1), (480, 498, .74)): front = np.maximum(front, poly(*[(x + a * k, y + b * k) for a, b in ((-3, -64), (3, -64), (3, -40), (14, -39), (24, -28), (24, 24), (14, 33), (10, 40), (5, 44), (5, 92), (-5, 92), (-5, 44), (-10, 40), (-14, 33), (-24, 24), (-24, -28), (-14, -39), (-3, -40))]))
corner = poly((568, 478), (568, 440), (600, 425), (640, 418), (700, 408), (705, 445), (640, 470))
front_a = blur(front * (1 - corner * step(blur(L, 1), .15, .2)), .8); front = cv2.dilate(front, np.ones((7, 7)))

# The painter's lens: focal length in pixels, middle column and horizon. src/render/court.ts uses the same numbers.
F, CX, HZ = 1200, 1000, 632
ridge = lambda x: 506 - (x - 1490) * .3294
foot = lambda x: 752 + (x - 1490) * .2706
def patch_wall(img, hole):
    """The right wall is straightened first, so the rows follow its stones, then patched and bent back."""
    n = 1000; px = np.linspace(1480, W - 1, n); s = np.arange(560) / 559
    mx = np.repeat(px[None], 560, 0).astype(np.float32); my = (ridge(px) + (foot(px) - ridge(px)) * s[:, None]).astype(np.float32)
    flat, gap = cv2.remap(img, mx, my, cv2.INTER_CUBIC), cv2.remap(hole, mx, my, cv2.INTER_LINEAR)
    right = np.zeros_like(gap); right[:, int((1792 - 1480) / 520 * n):] = 1
    # Leaves are thin, so the plaster round them closes the gap. Behind the stems at the right the wall is repeated.
    thin = cv2.inpaint((np.clip(flat, 0, 1) * 255).astype(np.uint8), ((gap > .04) & (right == 0)).astype(np.uint8), 5, cv2.INPAINT_TELEA)
    done = patch(thin.astype(np.float32) / 255, right, 260)
    u = (xx - 1480) / (W - 1481) * (n - 1); v = (yy - ridge(xx)) / (foot(xx) - ridge(xx)) * 559
    back = cv2.remap(done, u.astype(np.float32), v.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    inside = (u >= 0) & (v >= 0) & (v <= 559); a = np.clip(np.maximum(hole * 3, step(xx, 1792, 1802)), 0, 1) * inside
    return img * (1 - a[..., None]) + back * a[..., None]
gone = np.maximum(cv2.dilate(near, np.ones((9, 9))), cv2.dilate(step(dark, .3, .5) * low, np.ones((13, 13))))
scene = patch_wall(im, gone)
scene = np.where(front[..., None] > 0, patch(scene, front, 120), scene)
# Between the beams only the dark under the roof can show.
under = blur(front * (yy < 452) * (xx < 560), 3)[..., None]; scene = scene * (1 - under) + np.array([.05, .06, .075], np.float32) * under
rest = gone * (yy > foot(xx)); scene = np.where(rest[..., None] > .04, patch(scene, rest, 90), scene)
# Reflections in the floor only fit the painter's own eye. The upright green streaks are taken out, stone and joints stay.
flat = cv2.GaussianBlur(scene, (0, 0), sigmaX=90, sigmaY=22); lines = cv2.GaussianBlur(scene, (0, 0), sigmaX=7, sigmaY=22)
grey = (flat @ np.array([.114, .587, .299], np.float32))[..., None] * np.array([1.13, 1.0, .86], np.float32)
m = (step(xx, 1290, 1420) * step(yy, 772, 800) * (1 - poly((1650, 780), (1760, 800), (1810, 830), (2005, 830), (2005, 935), (1880, 925), (1700, 880), (1640, 810), soft=8)))[..., None]
scene = scene * (1 - m) + np.clip(scene * (grey / (lines + .01)) ** .85, 0, 1) * m
pool = np.maximum(poly((1235, 925), (1560, 925), (1560, 1004), (1240, 1004), soft=9), poly((1640, 935), (2005, 930), (2005, 1062), (1840, 1062), (1640, 1000), soft=9) * .3)[..., None]
scene = scene * (1 - pool) + cv2.GaussianBlur(scene, (0, 0), sigmaX=26, sigmaY=1.4) * pool
scene = np.clip(scene + (scene - blur(scene, 1.6)) * .55, 0, 1)

# The end wall with gate, bamboo and sky on one sheet, without the hall and the right wall, and filled in behind them.
hide = np.maximum.reduce([front, poly((-5, 325), (455, 430), (458, 748), (632, 730), (640, 780), (-5, 1130)), cv2.dilate(near, np.ones((9, 9))), cv2.dilate(front, np.ones((9, 9))) * (yy < 505), poly((600, 290), (790, 290), (790, 350), (600, 350)), poly((1385, -5), (2005, -5), (2005, 345), (1700, 440), (1690, 330), (1600, 310), (1560, 250), (1530, 330), (1475, 300), (1500, 200), (1385, 170))]); wall = (yy > 502) & (xx < 800)
side = (xx > 1488) & (yy > ridge(xx) - 5)
sky = spread(im, 1 - np.maximum(np.clip(hide, 0, 1), side | (yy > 505)).astype(np.float32))
back = np.where((hide[..., None] > .02), sky, im); back = np.where(side[..., None], sky, back)
# Drops falling from the eave are painted as white dashes. Here they would hang still in the sky, so they go.
smooth = cv2.medianBlur((np.clip(back, 0, 1) * 255).astype(np.uint8), 15).astype(np.float32) / 255; drip = poly((430, 380), (770, 380), (770, 506), (430, 506), soft=3)[..., None]
back = back * (1 - drip) + smooth * drip
glow = step(blur(back[..., 2] - back[..., 0], 5), -.05, .0)[..., None] * (xx < 760)[..., None]
back = back * (1 - glow) + (back @ np.array([.114, .587, .299], np.float32))[..., None] * np.array([1.22, 1.0, .8], np.float32) * .8 * glow
hide = np.maximum(hide, poly((425, 395), (590, 395), (590, 440), (556, 512), (425, 512))); wall = (yy > 440) & (xx < 800)
rows = np.where(wall, hide, 0); back = np.where((rows > .04)[..., None], patch(im, rows, 400), back)
back = np.clip(back + (back - blur(back, 1.6)) * .4, 0, 1)

save('court-scene', scene); save('court-back', back, box=(0, 0, W, 850))
save('court-hall', im, front_a, (0, 0, 800, 850)); save('court-bamboo', im, near, (1380, 0, 2000, 900))
