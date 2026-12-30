"""Glowmeadow audio: renders the game's music and sound files.

The music is original (composed here, note by note) and played with real recorded instruments
from the VSCO-2 Community Edition sample library (CC0). The sound effects are CC0 recordings by
Kenney, OpenGameArt and Freesound authors, from the `game-sound-effects` npm package.

Usage: python3 render.py <vsco-dir> <sfx-dir> <out-dir>
  vsco-dir: folder holding VSCO-2-CE (from the @minicut/music-samples-1 and -2 npm packages)
  sfx-dir:  game-sound-effects/public/sounds
Needs numpy and ffmpeg.
"""
import glob, math, os, re, subprocess, sys
import numpy as np

SR = 44100
VSCO, SFXD, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def load(path, ch=2):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()


def save(x, name, kbps=96, mono=False):
    x = np.asarray(x, np.float32)
    if mono and x.ndim == 2: x = x.mean(1, keepdims=True)
    ch = 1 if x.ndim == 1 else x.shape[1]
    p = os.path.join(OUT, name)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-',
                    '-codec:a', 'libmp3lame', '-b:a', f'{kbps}k', p], input=x.tobytes(), check=True)
    print(f'{name:22s} {len(x) / SR:5.2f}s {os.path.getsize(p) // 1024:4d} KB')


def norm(x, peak=0.9):
    m = np.abs(x).max()
    return x * (peak / m) if m > 0 else x


def trim(x, thr=0.01):
    a = np.where(np.abs(x).max(1) > thr * np.abs(x).max())[0]
    return x[max(0, a[0] - 64):a[-1] + 1] if len(a) else x


def fade(x, fin=0.0, fout=0.0):
    x = x.copy()
    if fin: n = int(fin * SR); x[:n] *= np.linspace(0, 1, n)[:, None]
    if fout: n = min(len(x), int(fout * SR)); x[-n:] *= np.linspace(1, 0, n)[:, None] ** 2
    return x


def resample(x, rate):
    """pitch shift by playing faster or slower (rate 2 = an octave up)"""
    n = int(len(x) / rate)
    t = np.arange(n) * rate
    i = t.astype(int); f = (t - i)[:, None]
    i = np.minimum(i, len(x) - 2)
    return x[i] * (1 - f) + x[i + 1] * f


# ---------- instruments ----------
NOTE = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


def sampler(pattern, midi_of):
    bank = {}
    for p in glob.glob(os.path.join(VSCO, pattern), recursive=True):
        m = midi_of(os.path.basename(p))
        if m is not None and m not in bank: bank[m] = p
    cache = {}

    def get(midi):
        best = min(bank, key=lambda m: abs(m - midi))
        if best not in cache: cache[best] = trim(load(bank[best]), 0.002)
        return cache[best], best
    return get


def name_midi(off):
    def f(b):
        m = re.search(r'_([A-G]#?)(\d)_', b)
        return NOTE[m.group(1)] + 12 * (int(m.group(2)) + 1) + off if m else None
    return f


piano = sampler('**/Upright Piano/Player_dyn2_rr1_*.wav', lambda b: 21 + 2 * int(b[-7:-4]))  # sampled every 4 keys: file 000 is A0, 002 is C#1...
violins = sampler('**/Violin Section/susVib/*_v1.wav', name_midi(24))  # files are named two octaves low
cellos = sampler('**/Cello Section/susvib/*_v1_1.wav', name_midi(12))  # named an octave low
timp = trim(load(glob.glob(os.path.join(VSCO, '**/Timpani1_Hit_v3_rr1_Sum.wav'), recursive=True)[0]), 0.002)



def play_note(buf, at, inst, midi, vel, dur, attack=0.0, release=0.6):
    x, base = inst(midi)
    x = resample(x, 2 ** ((midi - base) / 12))
    n = min(len(x), int((dur + release) * SR))
    x = x[:n] * vel
    env = np.ones(n)
    if attack: a = min(n, int(attack * SR)); env[:a] = np.linspace(0, 1, a) ** 1.5
    r0 = int(dur * SR)
    if r0 < n: env[r0:] *= np.linspace(1, 0, n - r0) ** 2
    s = int(at * SR)
    if s + n > len(buf): n = len(buf) - s; x = x[:n]; env = env[:n]
    buf[s:s + n] += x * env[:, None]


def reverb(x, secs=2.6, wet=0.32, damp=3500):
    """a soft night-air reverb: decaying filtered noise, a little different in each ear"""
    n = int(secs * SR); t = np.arange(n) / SR
    out = np.zeros((len(x) + n, 2), np.float32)
    for c in range(2):
        ir = rng.standard_normal(n) * np.exp(-t * 6.9 / secs)
        k = np.fft.rfftfreq(n, 1 / SR); IR = np.fft.rfft(ir); IR[k > damp] *= np.exp(-(k[k > damp] - damp) / 2500)
        ir = np.fft.irfft(IR, n); ir[:int(0.012 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum())
        L = 1 << int(np.ceil(np.log2(len(x) + n)))
        y = np.fft.irfft(np.fft.rfft(x[:, c], L) * np.fft.rfft(ir, L), L)[:len(x) + n]
        out[:, c] = y * wet
    out[:len(x)] += x * (1 - wet * 0.5)
    return out


def loop_render(bars, bar_len, write, tail=3.0):
    """render a seamless loop: play the pattern twice and keep the second pass, so the reverb
    and long notes from the end ring into the start just as they would when looping"""
    L = int(bars * bar_len * SR)
    buf = np.zeros((2 * L + int(tail * SR), 2), np.float32)
    write(buf, 0); write(buf, bars * bar_len)
    wet = reverb(buf)
    return wet[L:2 * L]


# ---------- music 1: the jar (suspense, A minor) ----------
def intro(buf, t0):
    beat = 60 / 76; bar = beat * 4
    roots = [45, 41, 38, 40]                      # A2 F2 D2 E2: cellos, one bar each
    high = [76, 77, 77, 80]                       # violins creep up: E5 F5 F5 G#5
    box = [[81, 84, 88, 84, 83, 86, 89, 86], [81, 84, 89, 84, 81, 84, 89, 84],
           [81, 86, 89, 86, 81, 86, 89, 86], [80, 83, 88, 83, 80, 83, 86, 83]]  # music box (piano, high)
    for b in range(4):
        tb = t0 + b * bar
        play_note(buf, tb, cellos, roots[b], 0.55, bar, attack=0.5, release=0.9)
        play_note(buf, tb, violins, high[b], 0.16, bar, attack=1.2, release=1.0)
        for i, m in enumerate(box[b]):
            play_note(buf, tb + i * beat / 2, piano, m, 0.30 if i % 4 else 0.42, beat * 0.5, release=0.8)
        for k in (0, 2):                          # heartbeat: lub-dub on the timpani
            s = int((tb + k * beat) * SR)
            for d, v in ((0, 0.5), (0.28, 0.32)):
                a = s + int(d * SR); n = min(len(timp), len(buf) - a, int(1.2 * SR))
                buf[a:a + n] += timp[:n] * v


# ---------- music 2: the meadow (lullaby waltz, F major) ----------
CHORDS = ['F', 'Am', 'Bb', 'F', 'Dm', 'Bb', 'C', 'C', 'F', 'Am', 'Bb', 'Gm', 'F', 'C', 'F', 'F']
TRIAD = {'F': (53, 57, 60), 'Am': (57, 60, 64), 'Bb': (58, 62, 65), 'Dm': (50, 53, 57), 'C': (48, 52, 55), 'Gm': (55, 58, 62)}
TUNE = [[(69, 2), (72, 1)], [(76, 2), (74, 1)], [(74, 1), (72, 1), (70, 1)], [(69, 3)],
        [(65, 1), (69, 1), (74, 1)], [(74, 2), (72, 1)], [(70, 1), (69, 1), (67, 1)], [(67, 2), (72, 1)],
        [(77, 2), (76, 1)], [(76, 2), (72, 1)], [(74, 1), (72, 1), (70, 1)], [(70, 2), (74, 1)],
        [(72, 2), (69, 1)], [(67, 1), (69, 1), (70, 1)], [(69, 3)], [(65, 3)]]


def lullaby(buf, t0):
    beat = 60 / 72; bar = beat * 3
    for b, ch in enumerate(CHORDS):
        tb = t0 + b * bar; r, m3, m5 = TRIAD[ch]
        play_note(buf, tb, piano, r - 12, 0.30, bar, release=1.2)                # bass
        play_note(buf, tb + beat, piano, m3, 0.16, beat * 2, release=1.0)        # soft waltz chords
        play_note(buf, tb + beat * 2, piano, m5, 0.14, beat, release=1.0)
        play_note(buf, tb, violins, m5 + 12, 0.07, bar, attack=1.0, release=1.2)  # string pad
        play_note(buf, tb, cellos, r - 12, 0.12, bar, attack=0.8, release=1.2)
        t = tb
        for m, d in TUNE[b]:                                                     # the tune, an octave up: music-box bright
            play_note(buf, t, piano, m + 12, 0.36, d * beat, release=0.9); t += d * beat


# ---------- short pieces ----------
def one_shot(write, length, wet=0.3):
    buf = np.zeros((int(length * SR), 2), np.float32); write(buf)
    return trim(reverb(buf, 2.0, wet), 0.002)


def sfx(name, ch=2):
    return trim(load(os.path.join(SFXD, name + '.mp3'), ch), 0.003)


def mix_in(buf, x, at, vol=1.0):
    s = int(at * SR); n = min(len(x), len(buf) - s)
    buf[s:s + n] += x[:n] * vol


def win(buf):
    for i, m in enumerate((72, 76, 79, 84)):
        play_note(buf, i * 0.1, piano, m, 0.5, 0.3, release=1.0)
    for m in (72, 76, 79, 84, 88):
        play_note(buf, 0.45, piano, m, 0.33, 1.4, release=1.2)
    play_note(buf, 0.42, violins, 79, 0.22, 1.4, attack=0.15, release=1.0)
    play_note(buf, 0.42, cellos, 48, 0.3, 1.4, attack=0.1, release=1.0)
    mix_in(buf, sfx('opengameart/magic-1'), 0.4, 0.35)


def release(buf):
    mix_in(buf, sfx('opengameart/pop-3'), 0, 0.9)                        # the cork
    for i, m in enumerate((69, 71, 73, 76, 78, 81, 83, 85, 88, 93)):    # firefly flies up: A major pentatonic run
        play_note(buf, 0.12 + i * 0.05, piano, m, 0.34, 0.25, release=0.9)
    for m in (69, 73, 76, 81):
        play_note(buf, 0.65, piano, m, 0.3, 1.2, release=1.2)
    play_note(buf, 0.6, violins, 81, 0.2, 1.3, attack=0.2, release=1.0)
    mix_in(buf, sfx('opengameart/magic-3'), 0.3, 0.4)


def place_sprite():
    """ten rising notes, one every 1.5 s: firefly k plays note k (offset k * 1.5 s)"""
    PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    buf = np.zeros((int(15.5 * SR), 2), np.float32)
    for k, st in enumerate(PENTA):
        play_note(buf, k * 1.5, piano, 84 + st, 0.55, 0.25, release=1.0)
        play_note(buf, k * 1.5 + 0.04, piano, 96 + st, 0.12, 0.15, release=0.6)  # a sparkle an octave up
    return reverb(buf, 1.6, 0.28)[:int(15 * SR)]


if __name__ == '__main__':
    beat = 60 / 76
    save(norm(loop_render(4, beat * 4, intro), 0.8), 'music-intro.mp3', 112)
    save(norm(loop_render(16, 60 / 72 * 3, lullaby), 0.7), 'music-play.mp3', 112)
    save(norm(one_shot(win, 3.2)), 'sfx-win.mp3')
    save(norm(one_shot(release, 3.0)), 'sfx-release.mp3')
    save(norm(place_sprite(), 0.8), 'sfx-place.mp3', 80)

    # crickets: a seamless loop, crossfading the end into the start
    c = load(os.path.join(SFXD, 'opengameart/crickets-1.mp3'))
    # the steady middle of the recording: 8 chirp cycles (0.75 s each) from 0.75 s, crossfaded over 0.5 s
    A, B, X = int(0.75 * SR), int(6.75 * SR), int(0.5 * SR)
    body = c[A:B].copy(); w = np.linspace(0, 1, X)[:, None]
    body[-X:] = body[-X:] * (1 - w) + c[A - X:A] * w
    save(norm(body, 0.6), 'night-crickets.mp3', 64, mono=True)

    # recorded effects, trimmed and evened out
    one = {
        'sfx-tink-1': 'interface-sounds/glass_002', 'sfx-tink-2': 'interface-sounds/glass_003',
        'sfx-tink-3': 'interface-sounds/glass_005', 'sfx-tink-4': 'interface-sounds/glass_006',
        'sfx-wiggle': 'interface-sounds/glass_004', 'sfx-grass': 'opengameart/leaves-2',
        'sfx-clear': 'opengameart/pop-4', 'sfx-clash': 'interface-sounds/error_006',
        'sfx-bloom': 'opengameart/chime-1', 'sfx-undo': 'interface-sounds/back_002',
        'sfx-reset': 'opengameart/whoosh-4', 'sfx-hint': 'opengameart/magic-2',
        'sfx-pick': 'interface-sounds/select_003', 'sfx-locked': 'interface-sounds/error_004',
        'sfx-tap': 'interface-sounds/pluck_001', 'sfx-open': 'opengameart/pop-1',
    }
    for out, src in one.items():
        x = sfx(src)
        if out == 'sfx-grass': x = fade(x[:int(0.35 * SR)], 0, 0.15)
        save(norm(x, 0.85), out + '.mp3', 80, mono=True)
