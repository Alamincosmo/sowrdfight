"""Prepares four paintings for their 3D sets: the ground without what stands on it, the view behind, and everything that stands free cut out.
What stood in front of something is filled in, so the camera can move. The numbers are pixels of the painting at 2000 x 1125.
Run: python tools/build_places.py <folder for check pictures, or -> [bridge snow mine peak]"""
import sys, cv2, numpy as np
import paint
from paint import HERE, H, W, blur, graft, guided, light, patch, poly, save, spread, step, xx, yy
if len(sys.argv) > 1 and sys.argv[1] == '-': paint.CHECK = None
ART = HERE + '/../art/backgrounds/'
def load(name):
    a = cv2.imread(ART + name, cv2.IMREAD_UNCHANGED); assert a is not None, name
    return cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA if a.shape[1] > W else cv2.INTER_LANCZOS4).astype(np.float32).clip(0, 255) / 255
def cut(name): a = load(name); return a[..., :3], step(a[..., 3], .15, .85)
grow = lambda m, n: cv2.dilate(m, np.ones((n, n)))
def crisp(a, k=.45): return np.clip(a + (a - blur(a, 1.5)) * k, 0, 1)
def no_mirror(img, m):
    """Reflections in a floor only fit the painter's own eye. The upright streaks go, stones and joints stay."""
    flat = cv2.GaussianBlur(img, (0, 0), sigmaX=110, sigmaY=20); lines = cv2.GaussianBlur(img, (0, 0), sigmaX=9, sigmaY=24)
    return img * (1 - m[..., None]) + np.clip(img * (flat / (lines + .01)) ** .85, 0, 1) * m[..., None]

def bridge():
    im, (near, a), far = load('2-bridge.jpg')[..., :3], cut('2-bridge-cut.png'), load('2-bridge-far.jpg')
    # The little tower of stones on the right is a sign of prayer in some places, so it is left out.
    a = a * (1 - poly((1592, 721), (1592, 590), (1700, 590), (1706, 703), (1694, 711), soft=.8))
    top = poly((1586, 722), (1694, 710), (1718, 716), (1718, 742), (1600, 744), (1586, 738)); im = np.where((blur(grow(top, 3), 1) > .05)[..., None], patch(im, grow(top, 5), 60), im)
    ink = np.zeros((H, W), np.float32); cv2.polylines(ink, [np.array([(1580, 723), (1604, 720), (1640, 717), (1672, 715), (1697, 710)], np.int32)], False, 1, 3, cv2.LINE_AA); im = im * (1 - .8 * blur(ink, .7)[..., None])
    save('bridge-left', crisp(im, .3), a, (0, 200, 660, 805), q=84); save('bridge-right', crisp(im, .3), a, (1400, 170, 2000, 805), q=84)
    save('bridge-back', far, q=82)
    m = np.maximum(poly((60, 828), (440, 828), (440, 940), (60, 940), soft=14), poly((1560, 828), (1900, 828), (1900, 950), (1560, 950), soft=14)) * step(yy, 822, 836)
    save('bridge-scene', crisp(no_mirror(im, m)), box=(0, 780, W, H), q=88)

def snow():
    im = load('3-snow.jpg')[..., :3]; L = light(im)
    lamp = poly((1880, 596), (1908, 596), (1912, 622), (1950, 648), (1970, 662), (1964, 676), (1930, 684), (1930, 712), (1942, 722), (1938, 742), (1916, 748), (1914, 800), (1930, 815), (1948, 836), (1972, 872), (1972, 890), (1880, 900), (1812, 884), (1820, 866), (1838, 846), (1846, 818), (1868, 800), (1866, 748), (1848, 740), (1846, 720), (1860, 712), (1858, 682), (1826, 678), (1818, 664), (1840, 646), (1874, 622))
    lamp = np.clip(guided(L, lamp, 5, 1e-3) * 1.3 - .15, 0, 1) * grow(lamp, 7); gone = grow(lamp, 11)
    # Behind the lantern: upright boards run down from above it, and below the ledge the wall goes on from the right.
    fold = lambda v, n: np.where(v % (2 * n) < n, v % (2 * n), 2 * n - v % (2 * n)); lower = yy > 700
    edge = np.where(yy < 812, 1948, 1978).astype(np.float32); wide = W - 2 - edge; snow = yy > 846
    # On the ground the snow in front of it runs on behind.
    ax = np.where(lower & ~snow & (xx < edge), edge + fold(edge - xx, wide), xx); ay = np.where(~lower & (yy > 566), 566 + fold(yy - 566, 26), np.where(snow & (yy < 912), 912 + fold(912 - yy, 60), yy))
    clean = graft(im, cv2.remap(im, ax.astype(np.float32), ay.astype(np.float32), cv2.INTER_LINEAR), gone, 14)
    left = poly((-5, -5), (170, -5), (240, 30), (300, 72), (400, 146), (470, 197), (545, 247), (558, 274), (553, 296), (520, 305), (470, 326), (468, 344), (492, 344), (600, 402), (700, 462), (766, 505), (764, 518), (728, 516), (728, 538), (745, 538), (800, 566), (864, 600), (864, 608), (842, 616), (878, 634), (878, 700), (878, 1130), (-5, 1130))
    right = poly((2005, 55), (1900, 100), (1745, 192), (1722, 200), (1710, 236), (1600, 300), (1520, 355), (1464, 398), (1462, 416), (1420, 404), (1300, 402), (1290, 402), (1284, 420), (1262, 470), (1240, 540), (1230, 545), (1205, 510), (1180, 540), (1160, 575), (1150, 700), (1150, 1130), (2005, 1130))
    houses = np.maximum(left, right); fine = np.clip(guided(L, houses, 5, 6e-4) * 1.25 - .12, 0, 1); solid = cv2.erode(houses, np.ones((15, 15))); houses = np.maximum(fine * grow(houses, 9), solid)
    # The rows of houses end at x 795 and 1202, where the furthest sheet begins. They melt into it.
    near = np.where(xx < 1010, 1 - step(xx, 735, 785), step(xx, 1212, 1262)); houses *= near
    save('snow-houses', crisp(clean, .3), houses, q=82); save('snow-lantern', im, lamp, (1800, 580, 1990, 910), q=86)
    hide = grow(np.maximum(left, right), 13) * near
    # Behind the houses the sky and the hills run on.
    sky = spread(im, 1 - np.maximum(hide, (yy > 470).astype(np.float32))); hills = patch(im, hide, 330); t = step(yy, 430, 500)[..., None]
    save('snow-back', (lambda m: im * (1 - m) + (sky * (1 - t) + hills * t) * m)(np.maximum(step(hide, 0, .9), blur(grow(hide, 41), 16) * (yy < 440) * (near > .5))[..., None]), box=(0, 0, W, 720), q=82)
    save('snow-scene', crisp(clean), box=(0, 680, W, H), q=88)

def mine():
    im, (_, a), far = load('4-mine.jpg')[..., :3], cut('4-mine-cut.png'), load('4-mine-far.jpg')
    diff = blur(np.abs(im - far).mean(2), 1.2); L = light(im)
    zone = poly((-5, 460), (22, 455), (28, 398), (62, 396), (66, 300), (104, 300), (125, 420), (175, 392), (212, 396), (212, 432), (185, 480), (252, 456), (262, 482), (240, 510), (290, 462), (318, 468), (314, 500), (290, 545), (312, 548), (332, 508), (354, 512), (346, 560), (358, 572), (336, 640), (372, 628), (392, 646), (380, 695), (418, 628), (444, 636), (430, 700), (474, 716), (478, 748), (440, 782), (524, 764), (530, 792), (492, 812), (566, 792), (586, 830), (650, 868), (640, 890), (520, 960), (-5, 960), soft=1)
    # Behind the heap the rock is the same in both pictures, so what differs is the heap. Lower down the other picture has mist, and the drawn outline decides.
    found = cv2.morphologyEx(step(diff, .035, .075), cv2.MORPH_CLOSE, np.ones((9, 9))); heap = zone * a * np.maximum(found, step(yy, 600, 640)); core = cv2.erode(zone, np.ones((41, 41))) * a; heap = np.maximum(heap, core)
    oven = poly((1588, 890), (1580, 782), (1600, 744), (1612, 690), (1630, 600), (1656, 500), (1648, 462), (1668, 440), (1745, 370), (1762, 300), (1736, 270), (1728, 232), (1800, 206), (1900, 206), (1942, 226), (1944, 266), (1936, 310), (1955, 372), (2005, 430), (2005, 935), (1860, 925), (1800, 912), (1660, 900)); oven = np.clip(guided(L, oven, 4, 8e-4) * 1.2 - .1, 0, 1) * grow(oven, 5)
    save('mine-heap', crisp(im, .3), heap, (0, 290, 660, 970), q=84); save('mine-oven', crisp(im, .3), oven, (1560, 190, W, 930), q=84)
    hide = grow(np.maximum(heap, oven), 11); rock = graft(im, far, hide)
    solid = np.maximum(a, np.maximum(((xx < 470) & (yy > 640)), ((xx > 1560) & (yy > 640))).astype(np.float32))
    save('mine-rock', crisp(rock, .3), solid, (0, 0, W, 900), q=82)
    gone = grow(a, 9); back = graft(im, far, np.maximum(gone, hide))
    save('mine-back', back, box=(0, 0, W, 850), q=82)
    feet = grow(np.maximum(a * (yy > 740), hide * (yy > 740)), 9); # Bare soil from nearer by, folded back and forth.
    f = np.mod(xx - 680, 1500); soil = cv2.remap(im, np.where(f < 750, f, 1500 - f) + 680, np.clip(yy * .55 + 440, 0, H - 1), cv2.INTER_CUBIC); ground = graft(im, soil, feet, 14)
    save('mine-scene', crisp(ground), box=(0, 740, W, H), q=88)

def peak():
    im, (near, a), far = load('5-peak.jpg')[..., :3], cut('5-peak-cut.png'), load('5-peak-far.jpg')
    wood = a * (xx > 1460); save('peak-wood', crisp(im, .3), wood, (1460, 70, W, 970), q=84); save('peak-tower', near, a * (xx < 470), (80, 80, 460, 850), q=84)
    save('peak-back', far, q=82)
    # The stone rail is what differs from the clouds behind it, apart from tower and wood.
    diff = blur(np.abs(im - far).mean(2), 1); rail = step(diff, .05, .10) * step(yy, 704, 708) * (1 - a)
    rail = np.maximum(rail * (1 - poly((170, 690), (400, 690), (395, 815), (255, 815), (180, 770))), poly((132, 732), (160, 724), (180, 738), (182, 782), (240, 800), (262, 830), (130, 832), soft=1)); rail[:, :132] *= (yy[:, :132] > 732)
    n, lab, stat, _ = cv2.connectedComponentsWithStats((rail > .3).astype(np.uint8)); keep = stat[:, cv2.CC_STAT_AREA] > 350; keep[0] = False; rail *= grow(keep[lab].astype(np.float32), 5)
    # Lit stone is as bright as the clouds behind it, which leaves small holes and bites in the outline.
    rail = cv2.morphologyEx(rail, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); n, lab, stat, _ = cv2.connectedComponentsWithStats((rail < .5).astype(np.uint8)); small = stat[:, cv2.CC_STAT_AREA] < 500; small[0] = False; rail = np.maximum(rail, small[lab])
    # On the far left the tower's mist hides the outline, so it is drawn by hand.
    rail[:, :136] = 0; rail = np.maximum(rail, poly((-5, 737), (142, 737), (142, 757), (-5, 757)))
    for c in (39, 96): rail = np.maximum(rail, poly(*[(c + dx, y) for dx, y in ((-13, 755), (13, 755), (10, 768), (13, 790), (8, 812), (-8, 812), (-13, 790), (-10, 768))]))
    rail[(yy < 738) & (xx > 400) & (xx < 445)] = 0
    rail = np.maximum(rail, poly((415, 752), (418, 745), (432, 738), (450, 738), (450, 757), (432, 757), (420, 756)))
    rail = np.maximum(rail, step(yy, 808, 811) * ((xx < 640) | (xx > 1360)) * ((xx < 250) | (xx > 350))); rail = np.maximum(rail, step(yy, 824, 828) * (np.abs(xx - 1000) > 105))
    # The wood hides much of the right end. The rail from the left, turned round, stands there instead.
    x = np.arange(1485, W); stone = im.copy(); stone[:, x] = im[:, 790 - (x - 1485)]; rail[:, x] = rail[:, 790 - (x - 1485)]
    rail = blur(cv2.erode(rail, np.ones((3, 3))), .6)
    save('peak-rail', stone, rail, (0, 690, W, 840), q=86)
    feet = grow(wood * (yy > 815), 13); feet = np.maximum(feet, poly((1700, 838), (2005, 838), (2005, 1000), (1840, 1000), (1700, 900)))
    # The painter stood in the middle, so the left half of the pavement, turned round, fits under what is taken away on the right.
    ground = graft(im, im[:, ::-1], feet, 30, .5, 1.8)
    save('peak-scene', crisp(ground), box=(0, 815, W, H), q=88)

for n in sys.argv[2:] or ['bridge', 'snow', 'mine', 'peak']: globals()[n]()
