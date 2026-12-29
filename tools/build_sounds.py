"""Cuts the downloaded recordings into the sounds of the game.
  python tools/build_sounds.py [check picture]
Out: public/sounds/fight.mp3 (every short sound in one file), loop-*.mp3 (places and music) and src/sounds.json (where each sound starts).
Mp3 files begin with a little silence that differs between browsers. So the short sounds start with a tick the game looks for,
and the loops run on past both ends, so that the game can jump back from inside the sound."""
import json, os, shutil, subprocess, sys
import numpy as np

R = 44100
HERE = os.path.join(os.path.dirname(__file__), '..')
SRC, OUT = os.path.join(HERE, 'art/sounds/source'), os.path.join(HERE, 'public/sounds')
FOUND = ['C:/Users/user/Downloads/audioRefrence', 'C:/Users/user/Downloads/gaame refrences']
A = {  # short name: recording
    'bighit': '11325622-big-hit-sound-effect-241416', 'growls': '53439420-mental-animal-growls-and-packs-10-carnotaurus-roars-443732',
    'demon': 'alesiadavina-lurking-demon-growl-dark-cinematic-horror-drone-sfx-543183', 'woosh': 'alexis_gaming_cam-woosh-long-cartoon-370386',
    'monster': 'daviddumaisaudio-large-monster-roar-195717', 'swing': 'daviddumaisaudio-sword-slash-and-swing-185432',
    'cut': 'daviddumaisaudio-sword-slash-with-a-designed-impact-185434', 'shield': 'daviddumaisaudio-sword-slash-with-metal-shield-impact-185433',
    'metal': 'daviddumaisaudio-sword-slash-with-metallic-impact-185435', 'armor': 'dragon-studio-armor-impact-from-sword-393843',
    'dragon': 'dragon-studio-epic-dragon-roar-364481', 'gravel': 'dragon-studio-footsteps-on-gravel-1-397987', 'boom': 'dragon-studio-heavy-impact-loud-515259',
    'clatter': 'dragon-studio-sword-clattering-to-the-ground-393838', 'slash': 'dragon-studio-sword-slash-effect-636727', 'slice': 'dragon-studio-sword-slice-2-393845',
    'elephant': 'freesound_community-angry-elephant-40916', 'hurt': 'freesound_community-male-hurt-sound-95206', 'laugh': 'freesound_community-man-laughs-extensively-stuxer-30603',
    'pain': 'freesound_community-painful-grunts-boy-25617', 'snow': 'freesound_community-steps-on-snow-67646', 'grunts': 'jesuschristisgod-man-grunting-4-different-types-317865',
    'chime': 'universfield-achievement-unlock-243762', 'fastfall': 'universfield-fast-body-fall-impact-352725', 'thudfall': 'universfield-fatal-body-fall-thud-352716',
    'heavyfall': 'universfield-heavy-body-fall-636880', 'cinematic': 'universfield-powerful-cinematic-hit-454852', 'punch': 'universfield-punch-03-352040',
    'death': 'vinodadora-male-death-sound-128357', 'thud': 'virtual_vibes-thud-impact-sound-sfx-379990',
    'rain': 'eryliaa-gentle-rain-on-roof-with-birds-singing-643858', 'river': 'juliush-water-splashing-creek-river-stream-nature-sounds-8004',
    'blizzard': 'nickpanek-whiteout-valley-blizzard-ambient-loop-with-howling-hillside-winds-563822', 'cave': 'soundreality-scary-cave-392041', 'storm': 'dragon-studio-windstorm-ambience-372486',
    'elysium': 'lolivac-elysium-2-318327', 'ethnic': 'u_x2iocib7lr-enthnic-heaven-403535', 'celtic': 'lolivac-celtic-318326', 'epic': 'tatamusic-epic-epic-music-644601'}
# sound: takes of (recording, from, to, longest, how). 'hit' starts right at the blow, 'soft' at the first audible moment.
# A game answers a button at once, so no blow may wait behind the sound of the arm that leads up to it.
CUTS = {
    'swish': [('swing', 0, .8, .42, 'soft'), ('slash', 0, 1.0, .4, 'near'), ('slash', 1.05, 2.0, .4, 'near')],
    'whoosh': [('woosh', .55, 1.7, .55, 'near')],
    'cut': [('cut', .12, 1.4, .55, 'hit'), ('slice', .3, 1.2, .5, 'hit'), ('metal', .16, 1.0, .5, 'hit')],
    'body': [('punch', .2, 1.0, .4, 'hit'), ('thud', 0, .5, .3, 'hit'), ('fastfall', 0, .7, .4, 'hit')],
    'heavy': [('bighit', 0, 2, .9, 'hit'), ('boom', 0, 2, .9, 'hit')],
    'clash': [('shield', .15, 1.3, .7, 'hit'), ('armor', 0, 1.2, .7, 'hit'), ('metal', .16, 1.3, .7, 'hit')],
    'fall': [('heavyfall', 0, 1.6, .9, 'hit'), ('thudfall', 0, 1.2, .8, 'hit')],
    'boom': [('boom', 0, 3, 1.7, 'hit')], 'final': [('cinematic', 0, 3, 2.2, 'hit')],
    'clatter': [('clatter', 0, 1.6, 1.2, 'soft')], 'chime': [('chime', 0, 4.2, 3.2, 'soft')],
    'effort': [('grunts', .25, .75, .35, 'soft'), ('grunts', 1.75, 2.2, .3, 'soft'), ('hurt', .1, .7, .32, 'soft')],
    'pain': [('pain', a, a + .75, .5, 'soft') for a in (1.3, 3.3, 5.4, 10.6, 18.55)] + [('grunts', 4.9, 5.7, .55, 'soft')],
    'die': [('death', .1, 1.05, .8, 'soft'), ('grunts', 10.05, 11.9, 1.5, 'soft')],
    'strain': [('grunts', 7.65, 9.6, 1.3, 'soft')], 'laugh': [('laugh', .2, 2.6, 2.3, 'soft')],
    'growl': [('growls', .2, 1.3, .8, 'near'), ('growls', 9.0, 10.2, .8, 'near'), ('growls', 55.0, 56.4, .8, 'near')],
    'snarl': [('growls', 3.1, 7.0, 2.2, 'soft')], 'roar': [('monster', 0, 2.2, 1.9, 'soft')], 'dragon': [('dragon', 0, 3.4, 3.0, 'soft')], 'demon': [('demon', 0, 8, 3.4, 'soft')],
    'trumpet': [('elephant', 1.4, 6.0, 2.6, 'soft')], 'toot': [('elephant', 1.4, 3, .65, 'near'), ('elephant', 4.6, 6, .7, 'soft')],
    'step': [('gravel', .4, 1.2, .24, 'hit'), ('gravel', 1.25, 1.7, .22, 'hit'), ('gravel', 2.7, 3.38, .24, 'hit'), ('gravel', 3.4, 4.05, .24, 'hit')],
    'crunch': [('snow', a, a + .5, .3, 'hit') for a in (2.0, 2.7, 3.45, 4.15, 8.15)]}
CUTOFF = {'step': 70, 'crunch': 90, 'pain': 90, 'effort': 90, 'laugh': 90, 'die': 90, 'strain': 90, 'swish': 160, 'whoosh': 110, 'clash': 90, 'cut': 60}
# loop: recording, shortest and longest length, where to look, kilobits, channels, loudness in dB
LOOPS = {'court': ('rain', 20, 24, (5, 185), 56, 1, -27), 'bridge': ('river', 20, 24, (2, 57), 64, 1, -27), 'snow': ('blizzard', 24, 30, (1, 38), 56, 1, -25),
         'mine': ('cave', 24, 30, (6, 42), 56, 1, -26), 'peak': ('storm', 24, 30, (10, 200), 56, 1, -24),
         'title': ('elysium', 26, 60, (2, 125), 96, 2, -20), 'east': ('ethnic', 36, 60, (20, 170), 96, 2, -20), 'road': ('celtic', 36, 60, (12, 165), 96, 2, -20), 'boss': ('epic', 36, 60, (28, 112), 96, 2, -20)}

def path(k):
    to = os.path.join(SRC, A[k] + '.mp3')
    if not os.path.exists(to):
        os.makedirs(SRC, exist_ok=True)
        shutil.copy2(next(p for d in FOUND if os.path.exists(p := os.path.join(d, A[k] + '.mp3'))), to)
    return to
_held = {}
def load(k, ch=1):
    if (k, ch) not in _held:
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', path(k), '-ac', str(ch), '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        _held[k, ch] = np.frombuffer(b, np.float32).reshape(-1, ch).astype(np.float64)
    return _held[k, ch]
def save(name, x, kbps):
    p = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', str(x.shape[1]), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', p], input=x.astype(np.float32).tobytes(), check=True)
    return os.path.getsize(p)
def envelope(x, ms):
    n = int(R * ms / 1000); m = len(x) // n
    return np.sqrt((x[:m * n].reshape(m, n) ** 2).mean(1) + 1e-14), n
def highpass(x, hz):
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / R); r = (f / hz) ** 4
    return np.fft.irfft(F * r / (1 + r), len(x))
def limit(x): return np.where(abs(x) > .8, np.sign(x) * (.8 + .19 * np.tanh((abs(x) - .8) / .19)), x)

def cut(name, take):
    k, a, b, most, how = take
    x = load(k)[int(a * R):int(b * R), 0]; x = highpass(x, CUTOFF.get(name, 30)); e, n = envelope(x, 2); db = 20 * np.log10(e)
    top = int(e.argmax())
    if how == 'hit':
        # The steepest rise into something nearly as loud as the loudest moment.
        rise = np.array([db[i:i + 4].max() - db[max(0, i - 8):i].mean() if i > 1 and db[i:i + 4].max() > db[top] - 8 else -99 for i in range(top + 1)])
        first = int(rise.argmax()) if rise.max() > 6 else top
        first = max(0, first - 1)
    else:
        first = int(np.argmax(db > db[top] - 22))
        if how == 'near':
            # Slow starters: only a tenth of a second is left before the loudest part.
            w = np.convolve(e, np.ones(20) / 20, 'same'); first = max(first, int(w.argmax()) - 50)
    x = x[max(0, first * n - 66):][:int(most * R)].copy(); e, n = envelope(x, 5); db = 20 * np.log10(e)
    last = len(e) - int(np.argmax(db[::-1] > db.max() - 38)); x = x[:min(len(x), (last + 2) * n)]
    f = min(int(.25 * len(x)), int(.35 * R)); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2; x[:66] *= np.linspace(0, 1, min(66, len(x)))
    loud, _ = envelope(x, 40); return limit(x * (10 ** (-13 / 20) / loud.max()))

def seam(k, lo, hi, where):
    """Two moments of a recording that sound alike, so that the end can run into the beginning."""
    m = load(k).mean(1); h = R // 20; N = 4096; w = np.hanning(N); ed = np.geomspace(4, 700, 33).astype(int)
    fr = [np.abs(np.fft.rfft(m[i:i + N] * w)) for i in range(int(where[0] * R), min(len(m) - N, int(where[1] * R)), h)]
    F = np.log(np.array([[f[a:b + 1].mean() for a, b in zip(ed, ed[1:])] for f in fr]) + 1e-4)
    W = 50; best = (1e9, 0, 0)
    for L in range(lo * 20, min(hi * 20, len(F) - W - 1)):
        d = ((F[L:] - F[:-L]) ** 2).mean(1); c = np.convolve(d, np.ones(W) / W, 'valid'); i = int(c.argmin())
        if c[i] < best[0]: best = (float(c[i]), i, L)
    s = int(where[0] * R) + (best[1] + W // 2) * h; e = s + best[2] * h; q = R // 3; g = R // 25
    # Fine setting, to the sample, so that a beat falls exactly on a beat.
    a = m[s:s + q]; b = m[e - g:e + q + g]; n = len(b) + q; c = np.fft.irfft(np.fft.rfft(b, n) * np.conj(np.fft.rfft(a, n)), n)[:2 * g]
    return s, e - g + int(c.argmax()), best[0]

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); info = {'cuts': {}, 'loops': {}}; shown = []
    parts = [np.zeros(int(.1 * R)), np.full(44, .9), np.zeros(int(.1 * R))]; at = sum(map(len, parts))
    tick = int(.1 * R)
    for name, takes in CUTS.items():
        info['cuts'][name] = []
        for t in takes:
            x = cut(name, t); shown.append((name, x)); info['cuts'][name].append([round((at - tick) / R, 4), round(len(x) / R, 3)]); parts += [x, np.zeros(int(.06 * R))]; at += len(x) + int(.06 * R)
    print('fight', round(at / R, 1), 's', save('fight', np.concatenate(parts)[:, None], 96) // 1024, 'KB')
    for name, (k, lo, hi, where, kbps, ch, loud) in LOOPS.items():
        s, e, miss = seam(k, lo, hi, where); x = load(k, ch); n = e - s; f = int((.12 if ch == 2 else 1.5) * R); lead = R // 5
        body = x[s:e].copy(); u = np.linspace(0, np.pi / 2, f)[:, None]
        body[-f:] = body[-f:] * np.cos(u) ** (2 if ch == 2 else 1) + x[s - f:s] * np.sin(u) ** (2 if ch == 2 else 1)
        body = np.concatenate([body[-lead:], body, body[:lead]]); body *= 10 ** (loud / 20) / np.sqrt((body ** 2).mean())
        info['loops'][name] = [round(lead / R, 4), round(n / R, 5)]
        j = lead; jump = abs(body[j + n - 1] - body[j]).max()
        print(name, k, f'{s / R:.2f}-{e / R:.2f}s, {n / R:.1f}s, unlike {miss:.2f}, step at the seam {jump:.3f},', save('loop-' + name, limit(body), kbps) // 1024, 'KB')
    json.dump(info, open(os.path.join(HERE, 'src/sounds.json'), 'w'), separators=(',', ':'))
    if len(sys.argv) > 1:
        from PIL import Image, ImageDraw
        W, H, c = 290, 84, 6; im = Image.new('RGB', (W * c, H * -(-len(shown) // c)), (16, 24, 31)); d = ImageDraw.Draw(im)
        for i, (name, x) in enumerate(shown):
            X, Y = i % c * W, i // c * H; px = np.array_split(abs(x), 280); scale = 1.0
            for q, v in enumerate(px): m = v.max() * 33; d.line((X + q, Y + 50 - m, X + q, Y + 50 + m), fill=(80, 200, 180))
            d.text((X + 2, Y + 1), f'{name} {len(x) / R:.2f}s loudest at {abs(x).argmax() / R * 1000:.0f} ms', fill=(255, 200, 90))
        im.save(sys.argv[1])
