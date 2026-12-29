"""Shrinks the villains' pictures for the web. python tools/build_skins.py <folder with <name>-Image_0.png and <name>-Image_2.png> <refs folder>"""
import sys, os, glob, numpy as np
from PIL import Image
tex, refs = sys.argv[1:3]; pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'models')
# How much each one is lifted out of the dark: a power for the shadows, then a factor.
LIFT = dict(wrestler=(.86, 1.08), beast=(.72, 1.12), redgiant=(.86, 1.08), traveller=(.92, 1.0))
for name, (power, factor) in LIFT.items():
    a = np.asarray(Image.open(f'{tex}/{name}-Image_0.png').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float) / 255
    Image.fromarray((np.clip(a ** power * factor, 0, 1) * 255).astype('u1')).save(f'{pub}/{name}.webp', quality=84)
    Image.open(f'{tex}/{name}-Image_2.png').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'{pub}/{name}-normal.webp', quality=84)
for name, p in dict(club='Wooden_club*', frost='Long_thin*', studs='Heavy_iron_club*').items():
    im = Image.open(glob.glob(f'{refs}/{p}')[0]).convert('RGB'); im.resize((1024, 512), Image.LANCZOS).save(f'{pub}/{name}.webp', quality=82)
for f in sorted(glob.glob(f'{pub}/*.webp')): print(os.path.getsize(f) // 1024, 'KB', os.path.basename(f))
