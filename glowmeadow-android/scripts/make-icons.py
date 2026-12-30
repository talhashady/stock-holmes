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

# The cover: a real-looking night meadow with one firefly and its light trail (Recraft).
night = Image.open(os.path.join(ART, 'night-cover.jpg')).convert('RGB')
FX, FY = 0.49, 0.50   # where the firefly is, as a fraction of the image

def crop_square(side_frac):
    W, H = night.size; side = int(W * side_frac)
    cx, cy = int(W * FX), int(H * FY)
    x0 = max(0, min(W - side, cx - side // 2)); y0 = max(0, min(H - side, cy - side // 2))
    return night.crop((x0, y0, x0 + side, y0 + side))

def cover(w, h):
    """fill w x h with the night image, keeping the firefly in view"""
    W, H = night.size; k = max(w / W, h / H)
    im = night.resize((int(W * k + 1), int(H * k + 1)), Image.LANCZOS)
    x0 = int(min(max(im.width * FX - w / 2, 0), im.width - w)); y0 = int(min(max(im.height * FY - h / 2, 0), im.height - h))
    return im.crop((x0, y0, x0 + w, y0 + h))

icon_art = crop_square(0.62)
dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, k in dens.items():
    a = int(108 * k)  # adaptive layers: the photo is the background, the foreground is empty
    save(icon_art.resize((a, a), Image.LANCZOS), 'mipmap-' + d, 'ic_launcher_background.png')
    save(Image.new('RGBA', (a, a), (0, 0, 0, 0)), 'mipmap-' + d, 'ic_launcher_foreground.png')
    L = int(48 * k); big = L * 4
    base = crop_square(0.5).resize((big, big), Image.LANCZOS).convert('RGBA')
    mask = Image.new('L', (big, big), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, big - 1, big - 1], radius=big * 0.22, fill=255)
    sq = Image.new('RGBA', (big, big), (0, 0, 0, 0)); sq.paste(base, (0, 0), mask)
    save(sq.resize((L, L), Image.LANCZOS), 'mipmap-' + d, 'ic_launcher.png')
    mask = Image.new('L', (big, big), 0); ImageDraw.Draw(mask).ellipse([0, 0, big - 1, big - 1], fill=255)
    rd = Image.new('RGBA', (big, big), (0, 0, 0, 0)); rd.paste(base, (0, 0), mask)
    save(rd.resize((L, L), Image.LANCZOS), 'mipmap-' + d, 'ic_launcher_round.png')

xml = os.path.join(RES, 'mipmap-anydpi-v26')
for name in ('ic_launcher.xml', 'ic_launcher_round.xml'):
    with open(os.path.join(xml, name), 'w') as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@mipmap/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n')

# splash screens: the night photo, firefly in view
for folder in os.listdir(RES):
    p = os.path.join(RES, folder, 'splash.png'); q = os.path.join(RES, folder, 'splash.webp')
    if folder.startswith('drawable') and (os.path.exists(p) or os.path.exists(q)):
        w, h = Image.open(p if os.path.exists(p) else q).size
        cover(w, h).save(q, quality=80, method=6)   # a photo: WebP is a fraction of a PNG's size
        if os.path.exists(p): os.remove(p)
print('icons and splash screens written')
