"""Shrinks the generated art for the web. python tools/build_images.py <refs folder> <folder with Image_0/2.png>"""
import sys, glob, os, numpy as np
from PIL import Image
refs, tex = sys.argv[1:3]; pub = os.path.join(os.path.dirname(__file__), '..', 'public')
os.makedirs(f'{pub}/places', exist_ok=True)
i = Image.open(f'{tex}/Image_0.png').convert('RGB').resize((1024, 1024), Image.LANCZOS)
a = np.asarray(i).astype(float) / 255; mx, mn = a.max(2), a.min(2); sat = (mx - mn) / np.maximum(mx, .01)
# The generator left the back colder and cleaner than the front: warm up the dark cloth.
cloth = np.clip((.35 - mx) / .15, 0, 1) * np.clip((.45 - sat) / .2, 0, 1); a *= 1 + cloth[..., None] * (np.array([1.03, 1.0, .96]) - 1)
a = np.clip(a, 0, 1) ** .92
teal = np.clip((np.minimum(a[..., 1], a[..., 2]) - a[..., 0] - .03) / .06, 0, 1)[..., None]
Image.fromarray((a * 255).astype('u1')).save(f'{pub}/models/hero.webp', quality=84)
g = a.mean(2, keepdims=True); rust = np.clip(g * np.array([2.0, .82, .4]), 0, 1)
# The rival's straw hat is burnt dark, so the two are easy to tell apart. Skin is pinker than straw and stays.
straw = (np.clip((mx - .42) / .12, 0, 1) * np.clip((a[..., 1] - a[..., 2] - .06) / .05, 0, 1))[..., None]
a = a * (1 - straw) + a * np.array([.42, .27, .24]) * straw
Image.fromarray(((a * (1 - teal) + rust * teal) * 255).astype('u1')).save(f'{pub}/models/rival.webp', quality=84)
Image.open(f'{tex}/Image_2.png').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'{pub}/models/hero-normal.webp', quality=86)
one = lambda p: glob.glob(f'{refs}/{p}')[0]
def pic(p, name, size, q=80): Image.open(one(p)).convert('RGBA' if p.endswith('png') else 'RGB').resize(size, Image.LANCZOS).save(f'{pub}/places/{name}.webp', quality=q)
W = (1344, 756)
for p, n in [('Modify_image_background*', 'court-far'), ('Editing_image_scenery*', 'bridge-far'), ('Editing_image_background*', 'mine-far'), ('Image_modification*', 'peak-far')]: pic(p, n, W)
pic('Fighters_battling*', 'snow-far', (1600, 900))
for p, n in [('Isolating_image_edges*b69a839a.png', 'court-near'), ('Editing_image_to_keep*.png', 'bridge-near'), ('Isolate_image_edges*31fe20c4.png', 'mine-near'), ('Isolate_image_edges*df08a8bb.png', 'peak-near')]: pic(p, n, W, 82)
for p, n in [('Wet_slate*', 'court-floor'), ('Granite_blocks*', 'bridge-floor'), ('Snow_over*', 'snow-floor'), ('Dark_packed*', 'mine-floor'), ('Black_stone*', 'peak-floor')]: pic(p, n, (1024, 1024), 72)
for f in sorted(glob.glob(f'{pub}/*/*')): print(os.path.getsize(f) // 1024, 'KB', os.path.basename(f))
