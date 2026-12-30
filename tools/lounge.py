"""Render the optional night score locally. No audio leaves the machine.

Run with Python 3.12, numpy, scipy, soxr and soundfile. The regular soundtrack
books stay unchanged. One independent file per cue lets the game load just the
selected arrangement, including from file://.
"""
import argparse
import base64
import gzip
import io
import json
from pathlib import Path

import numpy as np
import soundfile as sf
import soxr
from scipy import signal
from scipy.ndimage import gaussian_filter1d

DOCS = Path(__file__).resolve().parents[1] / 'docs'
RATE = 32000
TAU = np.pi * 2
# Pulse (BPM), downbeat in source beats, loop length in bars, groove.
# Slow triple-metre themes use the dotted pulse or a 3:2 cross-rhythm.
CUES = {
    'map': (108, .47, 36, 'silk'),
    'battle': (120, 0, 24, 'steel'),
    'castle': (90, 0, 18, 'silk'),
    '02': (126.005, 1.38, 58, 'steel'),
    '03': (120.015, 1.22, 58, 'steel'),
    '04': (120.015, 1.28, 54, 'steel'),
    '05': (112.565, .95, 78, 'silk'),
    '06': (102.035, 1.09, 66, 'night'),
    '07': (120.055, 3.05, 76, 'night'),
    '08': (108.070, 4.23, 64, 'silk'),
    '09': (120.085, 1.35, 75, 'steel'),
    '10': (105.055, 2.67, 75, 'silk'),
    '05s': (100.05, 1.65, 103, 'silk'),
    '06s': (111.075, 1.35, 53, 'night'),
    '07s': (110.065, 1.51, 64, 'night'),
    '08s': (112.735, .95, 69, 'silk'),
    '09s': (124.105, 1.02, 64, 'steel'),
    '10s': (108.030, 5.87, 54, 'silk'),
    '11': (119.99, 11.35, 56, 'night'),
    '12': (108.125, 4.55, 56, 'night'),
    '13': (115.465, 5.70, 54, 'silk'),
    '14': (102.045, 10.17, 51, 'silk'),
    '15': (84.015, 5.00, 50, 'night'),
    '16': (89.350, 1.07, 40, 'silk'),
    '17': (106.740, 6.29, 52, 'night'),
    '18': (99.785, 10.62, 51, 'silk'),
    '22': (90, 1.01, 21, 'night'),
    '24': (127.96, .91, 28, 'silk'),
    '28': (114.670, 2.93, 30, 'night'),
    '42': (122.970, 2.21, 39, 'night'),
}


def seconds(duration):
    return np.arange(round(duration * RATE)) / RATE


def filter_audio(x, hz, kind, order=2):
    sos = signal.butter(order, hz, btype=kind, fs=RATE, output='sos')
    return signal.sosfilt(sos.astype('f'), x.astype('f', copy=False), axis=0)


def harmony(x, beat, count):
    # Infer the bass and the upper voices separately. The low strings usually
    # carry the progression, including inversions, while the soprano may hold
    # a passing tone across the bar line. Penalize unnecessary changes.
    mono = x.mean(axis=1)
    fft_size = 16384
    hz = np.fft.rfftfreq(fft_size, 1 / RATE)
    pitch = 69 + 12 * np.log2(np.maximum(1, hz) / 440)
    bins = np.rint(pitch).astype(int) % 12
    weight = np.maximum(0, 1 - abs(pitch - np.rint(pitch))) ** 2
    low = (hz >= 37) & (hz < 177)
    high = (hz >= 120) & (hz < 1550)
    bass, treble = [], []
    width = min(fft_size, round(beat * RATE * .72))
    win = np.hanning(width)
    for i in range(count * 2):
        start = max(0, round((i * .5 + .28) * beat * RATE - width / 2))
        sample = mono[start:start + width]
        mag = abs(np.fft.rfft(sample * win[:len(sample)], fft_size)) ** 1.55 * weight
        for mask, out in ((low, bass), (high, treble)):
            c = np.bincount(bins[mask], mag[mask], minlength=12)
            out.append(c / (c.sum() + .0001))
    bass = np.array(bass).reshape(count, 2, 12).mean(axis=1)
    treble = np.array(treble).reshape(count, 2, 12).mean(axis=1)
    triads = [(root, third) for root in range(12) for third in (3, 4)]
    scores = []
    for root, third in triads:
        tone, other, fifth = root, (root + third) % 12, (root + 7) % 12
        scores.append(1.27 * bass[:, tone] + .32 * bass[:, fifth]
                      + treble[:, tone] + .85 * treble[:, other] + .77 * treble[:, fifth])
    scores = np.array(scores).T
    distance = np.abs(np.subtract.outer(np.arange(24) // 2, np.arange(24) // 2))
    cost = (.22 + .12 * (distance != 0) - .07 * np.isin(distance, (5, 7))) * (1 - np.eye(24))
    back = []
    for i in range(1, count):
        options = scores[i - 1][:, None] - cost * (.72 if not i % 2 else 1.18)
        back.append(options.argmax(axis=0))
        scores[i] += options.max(axis=0)
    pick = [scores[-1].argmax()]
    for b in reversed(back):
        pick.append(b[pick[-1]])
    return [triads[c] for c in reversed(pick)]


def arrange(key, source):
    bpm, downbeat, bars, feel = CUES[key]
    beat, count = 60 / bpm, 4 * bars
    rng = np.random.default_rng(int.from_bytes(key.encode(), 'little'))
    steel, silk = feel == 'steel', feel == 'silk'
    x, sr = sf.read(source, dtype='float32', always_2d=True)
    x = soxr.resample(x, sr, RATE)
    length = round(beat * count * RATE)
    start = round(downbeat * beat * RATE)
    # Preserve the attack just ahead of the downbeat and wrap that pickup
    # around the loop. Avoid an edit click through the original ambience.
    x = np.pad(x, ((0, max(0, start + length - len(x))), (0, 0)))
    piano = x[start:start + length].copy()
    tail = min(start, round(beat * RATE * .40))
    if tail:
        cross = np.linspace(0, np.pi / 2, tail, dtype='f')[:, None]
        piano[-tail:] = piano[-tail:] * np.cos(cross) + x[start-tail:start] * np.sin(cross)
    chords = harmony(piano, beat, count)
    # Parallel midrange preserves the texture and presence of the original
    # vocals, horns and strings. Leave low-end headroom for the new kick.
    piano = filter_audio(piano, 108 if steel else 86, 'high')
    piano += .27 * filter_audio(piano, (470, 4300), 'band')
    energies = np.array([np.mean(a * a) for a in np.array_split(piano, count * 2)])
    env = np.sqrt(gaussian_filter1d(energies, 3, mode='wrap') + 1e-7)
    level = np.median(env)
    gain = .123 / level * np.clip((level / env) ** .72, .28, 2.85)
    piano *= np.interp(np.arange(length), np.arange(len(gain)) * beat * RATE / 2, gain).astype('f')[:, None]

    rhythm = np.zeros_like(piano)
    keys = np.zeros_like(piano)
    duck = np.ones(length, 'f')

    def put(stem, pos, wave, amp=1., pan=0):
        pos = round(pos * beat * RATE) % length
        wave = wave[:, None] * (amp * np.sqrt([1 - pan, 1 + pan]))
        end = min(length, pos + len(wave))
        stem[pos:end] += wave[:end-pos]
        if end-pos < len(wave):
            stem[:len(wave)-(end-pos)] += wave[end-pos:]

    def noise(t, lo, hi):
        w = filter_audio(rng.standard_normal(len(t)), (lo, hi), 'band')
        return w / np.std(w)

    # Pitch envelopes rather than drum samples. Vary the room, metallic
    # partials, swing and bass pattern between kingdoms.
    t = seconds(.43)
    bottom = rng.uniform(45, 50) if steel else rng.uniform(48, 54)
    pitch = TAU * (bottom * t + 2.05 * (1 - np.exp(-t / .032)) + .24 * (1 - np.exp(-t / .0012)))
    kick = np.tanh(1.44 * np.sin(pitch)) * np.exp(-t * 10) * (1 - np.exp(-t * 2500))
    kick += .16 * noise(t, 800, 5500) * np.exp(-t * 350)
    tap = seconds(.36)
    clap = noise(tap, 830, 7100) * (.13 * np.exp(-tap * 14) +
             sum(np.exp(-np.maximum(0, tap-s) * 230) * (tap >= s) for s in (0, .009, .018, .029)))
    clap += .33 * np.sin(TAU * (184 * tap + .58 * (1 - np.exp(-tap * 47)))) * np.exp(-tap * 33)
    clap += .14 * noise(tap, 1500, 9200) * np.exp(-tap * 12)
    metal = noise(tap, 6500, 13700) + .18 * np.sign(np.sin(TAU * tap * 5420)) * np.sin(TAU * tap * 3482)
    hat = metal * np.exp(-tap * 78)
    open_hat = metal * np.exp(-tap * (18 if steel else 25))
    brush = noise(tap, 4200, 11800) * np.exp(-((tap - .022) / .017) ** 2)
    rim = sum(np.sin(TAU * tap * f) for f in (491, 801, 1775)) * np.exp(-tap * 91)
    hand = np.sin(TAU * (191 * tap + .66 * (1 - np.exp(-tap * 89)))) * np.exp(-tap * 24)
    hand += .15 * noise(tap, 300, 1700) * np.exp(-tap * 102)
    swing = rng.uniform(.012, .033)
    pattern = rng.choice(3)
    notes = [[(.5, .42, 1)], [(.50, .29, .93), (.83, .16, .56)], [(.32, .46, .98)]]
    # Melodic score and rhythm share the same sample clock. The last two
    # bars of each long phrase breathe before a full downbeat returns.
    for i, (root, third) in enumerate(chords):
        bar, q = divmod(i, 4)
        section = bar % 16
        bridge = section in (12, 13)
        lead = bar < 2
        fill = bar % 8 == 7 and q >= 2
        lift = not lead and not bridge
        if not (bridge and q % 2) and not (fill and q == 3):
            strength = (.46 if steel else .41) * (1 if q == 0 else .93)
            put(rhythm, i, kick, strength * (.72 if bridge else 1))
            a = round(i * beat * RATE)
            amount = (.34 if steel else .27) * (1 - np.exp(-t * 270)) * np.exp(-t * 11)
            duck[a:a + len(t)] -= amount
        if q % 2 and not bridge:
            put(rhythm, i + .014, clap, .096 if steel else .077, .09)
            put(rhythm, i + .004, rim, .055 if silk else .039, -.13)
        if not bridge:
            put(rhythm, i + .5, open_hat if lift else hat, rng.uniform(.052, .067), -.24)
        if lift:
            put(rhythm, i, hat, .023, .2)
            put(rhythm, i + .25 + swing, brush, rng.uniform(.012, .021), .33)
            put(rhythm, i + .75 + swing, hat, rng.uniform(.02, .033), .26)
            if (i + pattern) % 4 == 2 or q == 3 and bar % 2:
                put(rhythm, i + .75 + swing, hand, .085, .42)
            if (i + pattern) % 8 == 5:
                put(rhythm, i + .25 + swing, rim, .051, -.4)
        if fill:
            put(rhythm, i + .50, clap, .04, -.22)
            put(rhythm, i + .75, hand, .084, -.2)
        if q == 0 and section in (0, 8, 14):
            spread = seconds(2.15 * beat)
            put(rhythm, i, noise(spread, 4400, 11800) * np.exp(-3.5 * spread), .035, -.14)
            if bar:
                put(rhythm, i - 2.15, noise(spread, 1600, 7400) * np.exp(4.5 * (spread - spread[-1])), .048, .22)
        # Keep the bass in the 41-78 Hz register and give it a second
        # harmonic for laptop speakers. The off-beat articulation leaves
        # space for the kick even at the fastest combat tempo.
        f = 440 * 2 ** ((28 + (root - 4) % 12 - 69) / 12)
        if not bridge and not (fill and q == 3):
            figure = notes[(pattern + q) % 3 if q in (1, 3) and lift else 0]
            for onset, duration, velocity in figure:
                s = seconds(duration * beat)
                a = TAU * f * s
                tone = np.sin(a) + .39 * np.sin(2 * a + .2) + .16 * np.sin(3 * a) + .08 * np.sin(5 * a)
                tone *= (1 - np.exp(-s * 245)) * np.exp(-s * 4) * np.minimum(1, (s[-1] - s) * 64)
                put(rhythm, i + onset, np.tanh(tone * 1.35), .221 * velocity)
        # Syncopated electric piano and a soft detuned pad in the break.
        if q == (pattern % 2) or q == 2 and lift:
            accent = (i + pattern) % 8 == 0
            s = seconds((3.3 if bridge else 1.5) * beat)
            env = (1 - np.exp(-s * (8 if bridge else 132))) * np.exp(-s * (2.2 if bridge else 5.8))
            for j, n in enumerate([0, third, 7, 12] if not accent else [0, 7, 12, 12 + third]):
                freq = 440 * 2 ** ((48 + root + n - 69) / 12)
                a = TAU * freq * s
                tine = np.sin(a + .62 * np.sin(2 * a) * np.exp(-s * 19)) + .56 * np.sin(a * 1.004)
                put(keys, i + (.02 if bridge else .75 + swing), env * tine, .022, (j - 1.5) * .39)
    for beats, amp in ((.75, .3), (1.5, .18), (2.25, .10)):
        keys += np.roll(keys[:, ::-1], round(beats * beat * RATE), axis=0) * amp
    piano += keys
    piano *= duck[:, None]
    piano += rhythm
    # Gentle bus saturation, matching the level of the engine's original music.
    piano = .685 * np.tanh(piano * 1.02)
    # SDL can reopen the file at the loop point. Return both sides of the
    # cut to zero in 3 ms without shifting the pulse or extending the loop.
    edge = np.sin(np.linspace(0, np.pi / 2, round(RATE * .003), dtype='f'))[:, None] ** 2
    piano[:len(edge)] *= edge
    piano[-len(edge):] *= edge[::-1]
    return piano


def render(key, source):
    track = arrange(key, source)
    if key.isalpha():
        out = DOCS / 'audio' / f'{key}-lounge.mp3'
        sf.write(out, track, RATE, compression_level=.46, bitrate_mode='VARIABLE')
    else:
        out = DOCS / 'Data' / 'lounge' / (key + '.js')
        out.parent.mkdir(exist_ok=True)
        buf = io.BytesIO()
        with sf.SoundFile(buf, 'w', RATE, 2, format='OGG', subtype='VORBIS', compression_level=.73) as ogg:
            for i in range(0, len(track), 4096):
                ogg.write(track[i:i + 4096])
        code = base64.b64encode(buf.getvalue()).decode('ascii')
        out.write_text(f'HeirsMusic.take("{key}","{code}");', encoding='ascii')
    print(key, round(len(track) / RATE, 2), 'sec', round(20 * np.log10(np.sqrt(np.mean(track**2))), 1),
          'dB RMS', round(out.stat().st_size / 1e6, 2), 'MB', flush=True)


def main(keys):
    for key in ('map', 'battle', 'castle'):
        if key in keys:
            render(key, DOCS / 'audio' / f'{key}.mp3')
    for i in range(5, 15):
        book = (DOCS / 'Data' / f'book-{i:02d}.js').read_text(encoding='ascii')
        index, encoded = json.loads('[' + book[10:-2] + ']')
        data = gzip.decompress(base64.b64decode(encoded))
        for path, offset, length in index:
            if path.endswith('.ogg'):
                key = Path(path).stem[-2:] + ('s' if path.startswith('/sw/') else '')
                if key in keys:
                    render(key, io.BytesIO(data[offset:offset + length]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('keys', nargs='*', help='optional entries, e.g. map 02 08 08s')
    main(parser.parse_args().keys or CUES)
