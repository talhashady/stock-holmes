"""Makes the Android launcher icons and splash screens from the game art.
Run: python3 scripts/make-icons.py   (from glowmeadow-android/)"""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ART = os.path.join(ROOT, '..', 'glowmeadow', 'assets')
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
fly = Image.open(os.path.join(ART, 'firefly-face.png')).convert('RGBA')

def sky(w, h, seed=3):
    im = Image.new('RGB', (w, h)); px = im.load()
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(int(a + (b - a) * t) for a, b in zip((10, 18, 48), (34, 52, 108)))
        for x in range(w): px[x, y] = c
    d = ImageDraw.Draw(im); r = random.Random(seed)
    for _ in range(int(w * h / 3200)):
        x, y, s = r.random() * w, r.random() * h, r.choice([1, 1, 1, 2]) * w / 512
        d.ellipse([x - s, y - s, x + s, y + s], fill=(255, 255, 255, 255) if r.random() < .5 else (200, 210, 255))
    return im.convert('RGBA')

def glow(size, cx, cy, rad, alpha=200):
    g = Image.new('RGBA', size, (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(30, 0, -1):
        rr = rad * i / 30; a = int(alpha * (1 - i / 30) ** 1.6)
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(255, 210, 90, a))
    return g.filter(ImageFilter.GaussianBlur(rad / 12))

def foreground(px, scale=0.6):
    """firefly + glow on transparent, centred in the adaptive-icon safe zone"""
    im = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    im.alpha_composite(glow((px, px), px / 2, px * 0.55, px * 0.36, 190))
    f = fly.resize((int(px * scale), int(px * scale)), Image.LANCZOS)
    im.alpha_composite(f, ((px - f.width) // 2, (px - f.height) // 2))
    return im

def save(im, *parts):
    p = os.path.join(RES, *parts); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p, optimize=True)

dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, k in dens.items():
    a = int(108 * k)  # adaptive layers
    save(sky(a, a).convert('RGB'), 'mipmap-' + d, 'ic_launcher_background.png')
    save(foreground(a, 0.52), 'mipmap-' + d, 'ic_launcher_foreground.png')
    L = int(48 * k)  # legacy icons for old launchers
    big = L * 4
    base = sky(big, big); base.alpha_composite(foreground(big, 0.74))
    mask = Image.new('L', (big, big), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, big - 1, big - 1], radius=big * 0.22, fill=255)
    sq = Image.new('RGBA', (big, big), (0, 0, 0, 0)); sq.paste(base, (0, 0), mask)
    save(sq.resize((L, L), Image.LANCZOS), 'mipmap-' + d, 'ic_launcher.png')
    mask = Image.new('L', (big, big), 0); ImageDraw.Draw(mask).ellipse([0, 0, big - 1, big - 1], fill=255)
    rd = Image.new('RGBA', (big, big), (0, 0, 0, 0)); rd.paste(base, (0, 0), mask)
    save(rd.resize((L, L), Image.LANCZOS), 'mipmap-' + d, 'ic_launcher_round.png')

# adaptive icon uses the starry background image instead of a flat colour
xml = os.path.join(RES, 'mipmap-anydpi-v26')
for name in ('ic_launcher.xml', 'ic_launcher_round.xml'):
    with open(os.path.join(xml, name), 'w') as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@mipmap/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
                '    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n')

# splash screens: same night sky with the firefly in the middle, at the template's sizes
for folder in os.listdir(RES):
    p = os.path.join(RES, folder, 'splash.png')
    if folder.startswith('drawable') and os.path.exists(p):
        w, h = Image.open(p).size
        im = sky(w, h, 7); s = int(min(w, h) * 0.34)
        im.alpha_composite(glow((w, h), w / 2, h / 2, s * 0.9, 170))
        f = fly.resize((s, s), Image.LANCZOS); im.alpha_composite(f, ((w - s) // 2, (h - s) // 2))
        im.convert('RGB').save(p, optimize=True)
print('icons and splash screens written')
