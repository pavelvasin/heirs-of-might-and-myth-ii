"""Score and render the 21 event cues. Run python3 tools/cues.py [19 20 ...].

The original notes below use the instrument bank and the playing techniques
in lounge.py. No audio files outside that bank are needed.
"""
import argparse
import base64
import io

import numpy as np
from scipy import signal
import soundfile as sf

from lounge import DOCS, RATE, Session, filter_audio, pan_at


# Timing slots in 1/75 s, beats in the complete phrase (including the rest
# after the cadence), and the rhythm section's feel.
SLOTS = {
    19: (1650, 32, 'haze'), 20: (467, 10, 'coast'), 21: (608, 14, 'bossa'),
    23: (793, 16, 'tide'), 25: (452, 12, 'drive'), 26: (452, 10, 'tide'),
    27: (452, 12, 'bossa'), 29: (503, 12, 'drive'), 30: (452, 8, 'haze'),
    31: (482, 9, 'haze'), 32: (485, 10, 'tide'), 33: (588, 14, 'bossa'),
    34: (452, 12, 'drive'), 35: (452, 10, 'coast'), 36: (517, 9, 'haze'),
    37: (452, 10, 'coast'), 38: (472, 12, 'bossa'), 39: (495, 10, 'tide'),
    40: (452, 10, 'haze'), 41: (452, 12, 'coast'), 43: (5554, 128, 'coast'),
}


class Event(Session):
    def __init__(self, key):
        frames, beats, self.feel = SLOTS[key]
        self.size = round(RATE * frames / 75)
        self.beat = self.size / (RATE * beats)
        self.rng = np.random.default_rng(13400 + key)
        self.variant = key
        self.swing = .031
        self.tracks = {k: np.zeros((self.size, 2), 'f') for k in ('lead', 'chords', 'low', 'kit')}

    def mix(self, channel, pos, wave, pan):
        # The events have a real ending. Keep attacks and releases on their
        # own side of the boundary, including the early bow attack.
        start = round(pos * self.beat * RATE)
        lo, hi = max(start, 0), min(start + len(wave), self.size)
        if hi > lo:
            self.tracks[channel][lo:hi] += wave[lo-start:hi-start, None] * pan_at(pan)

    def line(self, voice, notes, gain=1., pan=.09, start=0):
        # Each tuple gives onset, sounding pitch, sustain and optional accent.
        # Session.note writes the lead guitar and strings an octave down.
        octave = 12 if voice in ('nylon', 'bow') else 0
        volume = {'air': .042, 'bow': .033, 'nylon': .049}.get(voice, .054)
        for t, pitch, length, *accent in notes:
            level = volume * gain * (accent[0] if accent else 1.)
            self.note(voice, start + t, length, pitch + octave, level, pan, 'lead')

    def chord(self, t, length, root, notes, voice='keys', gain=1., roll=.03):
        if root:
            self.note('bass', t, length * .85, root, .052 * gain, 0, 'low')
        for i, pitch in enumerate(notes):
            self.note(voice, t + i * roll, length - i * roll, pitch,
                      .021 * gain, -.42 + .21 * i)

    def drums(self, voice, hits, gain, pan=0.):
        for beat, strength in hits:
            self.hit(voice, beat, strength * gain, pan)

    def master(self):
        # A short stereo room with one quiet answer from the opposite side.
        # Discard the convolution tail beyond the allotted playing time.
        lead = self.tracks['lead']
        mix = lead + self.tracks['chords']
        mix += .44 * filter_audio(mix, 1880, 'high')
        lag = round(.67 * self.beat * RATE)
        mix[lag:] += .15 * filter_audio(lead[:-lag, ::-1], (270, 3900), 'band')
        room = filter_audio(mix + .29 * self.tracks['kit'], (200, 5800), 'band')
        time = np.arange(round(1.78 * RATE)) / RATE
        for side in range(2):
            ir = self.rng.standard_normal(len(time)) * np.exp(-time * 3.8) * (time > .023)
            ir = (ir / np.linalg.norm(ir)).astype('f')
            mix[:, side] += .36 * signal.oaconvolve(room[:, side], ir)[:self.size]
        mix = filter_audio(mix + self.tracks['low'] + self.tracks['kit'], 32, 'high')
        for edge, seconds in [(mix, .005), (mix[::-1], .46)]:
            fade = np.sin(np.linspace(0, np.pi/2, round(seconds * RATE), dtype='f'))**2
            edge[:len(fade)] *= fade[:, None]
        return .86 * np.tanh(mix * (.099 / np.std(mix)))


def defeat(s):
    # Eight bars in C minor. A descending bass carries the fiddle past
    # the piano's last statement, leaving an unresolved ninth.
    changes = [
        (36, [55, 63, 67, 74]), (35, [55, 62, 65, 68]),
        (34, [55, 60, 63, 67]), (33, [53, 60, 63, 69]),
        (32, [55, 60, 63, 70]), (38, [53, 60, 65, 68]),
        (31, [53, 59, 62, 68]), (36, [55, 62, 63, 67]),
    ]
    for i, (root, chord) in enumerate(changes):
        s.chord(4*i, 3.38, root, chord, 'keys' if i < 6 else 'felt',
                [.89, .69, .75, .68, .91, .82, .63, .65][i], .064)
        if 1 <= i < 6:
            s.strings(4*i, chord, 'i', i)
    s.line('bow', [(0, 67, 1.54), (1.68, 68, .58, .75), (2.38, 63, 1.47),
                   (4.07, 62, 2.78, .87), (7.5, 58, .42, .63),
                   (8, 60, 1.36), (9.5, 63, .38), (10, 67, 1.65, 1.17),
                   (12, 65, 2.92, .74), (16, 63, 3.22, .68), (20, 65, 1.85),
                   (22, 68, 1.9, 1.1), (24, 67, 1.65), (26, 59, 1.71, .74),
                   (28, 60, 2.8, .63)], pan=-.19)
    s.line('felt', [(3, 72, .78), (5.5, 67, .84), (6.58, 65, .58, .79),
                    (8, 63, 1.1), (11.5, 60, .33), (13.5, 65, .63), (14.5, 69, .81),
                    (15.5, 72, .34), (16, 75, 1.32, 1.1), (17.5, 74, .37),
                    (18, 72, 1.47), (20, 68, 1.14), (21.5, 65, .83, .82),
                    (23, 62, .71), (24, 65, 1.27), (25.5, 62, .47, .75),
                    (26.25, 59, 1.4, .84), (28.16, 55, 2.17, .68)], .8, .28)
    s.line('vibes', [(28.65, 74, 1.85, .52)], .73, .4)
    s.drums('brush', [(7.5, .7), (11.5, .65), (15, 1), (15.67, .57), (23, .59)], .012)


def event(key, s):
    if key == 19:
        defeat(s)
    elif key == 20:  # New week. A rising call across the bar line.
        s.chord(0, 2.2, 38, [54, 61, 64, 69])
        s.chord(2.5, 1.28, 45, [55, 59, 62, 64], 'nylon')
        s.chord(4, 3.4, 38, [57, 62, 66, 71], roll=.09)
        s.line('air', [(0, 69, .61), (.75, 71, .25, .71), (1.07, 73, .66),
                       (2, 76, 1.02), (3.45, 73, .36, .73), (4, 74, 2.3, 1.1)])
        s.line('vibes', [(1.5, 66, .54), (2.53, 67, 1), (4.5, 69, .8),
                         (5.55, 71, .66, .87), (6.53, 78, 1.3, .68)], .76, -.4)
        s.drums('shake', [(.5, .43), (1.52, .8), (2, 1), (3.5, .78)], .007, .35)
    elif key == 21:  # New month. Piano pickup, flute and a wider final chord.
        s.chord(0, 2.8, 41, [57, 60, 64, 67], 'felt', roll=.08)
        s.chord(3, 1.82, 38, [53, 60, 65, 69])
        s.chord(5, 2.43, 43, [53, 59, 64, 69])
        s.chord(8, 3.9, 36, [55, 62, 64, 69, 72], 'keys', 1.1, .057)
        s.strings(7.85, [48, 60, 64, 67], 'B', 0)
        s.line('felt', [(0, 65, .56), (.66, 69, .5), (1.33, 72, .46), (2, 76, 1.23),
                        (4.5, 72, .54, .72), (6.5, 71, .39), (7, 74, .48), (8, 76, 2.1)])
        s.line('air', [(2.5, 67, .42), (3, 69, 1.53), (5, 71, .72), (6, 74, .87),
                       (7.5, 76, .35, .66), (8, 79, 1.71, 1.13), (10, 76, 1.53, .76)])
        s.drums('skin', [(2.5, .84), (3, 1), (4.75, .74), (7, .89), (7.5, .63)], .022, -.32)
        s.hit('brush', 8, .019)
    elif key == 23:  # Puzzle. The two hands gradually complete a whole-tone run.
        s.chord(0, 3.4, 38, [52, 58, 62, 68], 'keys', .75)
        s.chord(4, 2.95, 40, [54, 60, 64, 70], 'nylon')
        s.chord(7, 2.87, 42, [56, 62, 66, 72], 'keys', .84)
        s.chord(10, 1.6, 45, [55, 61, 64, 70], 'felt')
        s.chord(12, 2.58, 38, [57, 62, 65, 69], roll=.11)
        s.line('vibes', [(0, 62, .91), (1.33, 68, .86), (3, 70, .42, .69),
                         (4, 64, 1.32), (5.33, 70, .83), (6, 72, .77),
                         (7, 66, 1.23), (8.33, 72, .89), (9.33, 74, .66),
                         (10.67, 73, .82), (12, 74, 2.23)], 1., .32)
        s.line('felt', [(.67, 64, 1), (2, 66, .97), (4.67, 66, 1), (5.67, 68, .85),
                        (7.67, 68, .79), (8.67, 70, .68), (10, 69, 1.42),
                        (11.67, 64, .29), (12.14, 65, 2.25)], .76, -.32)
        s.drums('stick', [(3.33, .58), (6.67, .79), (9.67, .94), (11.33, .56)], .012)
    elif key == 25:  # Caravan I. Syncopated guitar over an A pedal.
        s.chord(0, 3, 33, [55, 60, 64])
        s.chord(3, 1.4, 40, [56, 59, 65], 'felt')
        s.chord(4.5, 2.6, 33, [57, 60, 66])
        s.chord(8, 2.3, 33, [52, 59, 60, 64], 'nylon', 1.2, .06)
        s.line('nylon', [(0, 57, .45), (.75, 64, .49), (1.5, 67, 1), (3, 65, .48),
                         (3.75, 64, .4), (4.5, 60, 1.24), (6, 59, .67, .8),
                         (7, 56, .42), (8, 57, 1.64, 1.13)], pan=-.16)
        s.line('vibes', [(2.5, 72, .63), (5.5, 69, .73), (6.5, 71, 1), (8, 69, 1.82)], .72, .43)
        s.drums('skin', [(0, .87), (1.5, 1), (3, .72), (4.5, 1), (5.75, .61), (7.5, .62)], .029)
    elif key == 26:  # Caravan II. A lilting pair of flute calls.
        s.chord(0, 2.7, 43, [58, 62, 65], 'nylon')
        s.chord(3, 2.65, 41, [57, 60, 67], 'nylon')
        s.chord(6, 2.18, 43, [58, 62, 69], roll=.16)
        s.line('air', [(0, 74, .59, .78), (.67, 75, .25), (1, 74, .88),
                       (2, 70, .79), (3, 72, .59, .74), (3.67, 74, .26),
                       (4, 72, .91), (5, 69, .68), (6, 67, 2.17, .87)])
        s.line('nylon', [(1.67, 62, .53), (2.33, 65, .52), (4.67, 60, .47),
                         (5.33, 57, .47), (6.67, 58, .7), (7.33, 62, 1.02, .7)], .84, -.44)
        s.drums('shake', [(.67, 1), (1.67, .75), (2.67, .57), (3.67, 1), (4.67, .8), (5.67, .6)], .007)
    elif key == 27:  # Caravan III. Cross accents in groups of three, three, two.
        s.chord(0, 2.56, 40, [55, 59, 62, 66], 'felt')
        s.chord(3, 2.55, 45, [55, 61, 64])
        s.chord(6, 1.53, 35, [57, 63, 66], 'nylon')
        s.chord(8, 2.81, 40, [55, 59, 62, 66], 'keys', .96, .083)
        s.line('bow', [(0, 59, .85), (1.5, 62, 1.15), (3, 61, .82), (4.5, 64, 1.14),
                       (6, 66, .68), (7, 63, .7), (8, 64, 2.1)])
        s.line('keys', [(.51, 67, .43), (1, 71, .42), (2.5, 74, .44), (3.5, 73, .41),
                        (4, 71, .43), (5.5, 69, .37), (7.5, 66, .41), (8, 67, 1.8)], .73, -.29)
        s.drums('foot', [(0, 1), (3, .82), (6, .64), (8, 1)], .046)
        s.drums('stick', [(1.53, .94), (4.53, 1), (6.53, .6), (7.53, .73)], .013, .38)
    elif key == 29:  # Battle won. Compact fanfare, then a delayed sixth.
        s.chord(0, 1.26, 38, [57, 62, 66], 'felt', 1.15)
        s.chord(1.5, 1.25, 42, [57, 61, 64])
        s.chord(3, 1.61, 43, [59, 62, 66])
        s.chord(5, 1.7, 45, [55, 61, 64, 71])
        s.chord(7, 3.52, 38, [57, 62, 66, 71], 'felt', 1.14)
        s.line('air', [(0, 69, .78), (1, 69, .28, .76), (1.5, 73, 1.1),
                       (3, 74, 1.47), (5, 76, .67), (6, 73, .71), (7, 78, 2.13, 1.12)])
        s.line('bow', [(0, 62, 1.12), (1.5, 66, 1.18), (3, 67, 1.8), (5, 69, 1.67),
                       (7, 74, 2.48)], .87, -.25)
        s.line('vibes', [(7.51, 69, .82), (8.5, 71, 1.75, .73)], .88, .35)
        s.drums('foot', [(0, .92), (1.5, .72), (3, 1), (5, .82), (7, 1.1)], .069)
        s.drums('brush', [(2.5, .91), (5.5, .73), (6, .74), (6.5, 1), (7, 1.15)], .019)
    elif key == 30:  # Battle lost. Piano semitone sigh, then a low open fifth.
        s.chord(0, 1.89, 34, [53, 61, 65], 'felt')
        s.chord(2, 1.48, 33, [55, 60, 64])
        s.chord(3.67, 1.2, 32, [54, 60, 63], 'felt')
        s.chord(5, 1.88, 31, [50, 55, 62], 'keys', .66, .1)
        s.line('bow', [(0, 65, 1.32), (1.5, 64, 1.71, .83), (3.63, 63, 1.14, .78),
                       (5, 62, 1.72, .64)], pan=.25)
        s.line('felt', [(0, 70, .51), (.71, 69, .97), (2.23, 64, .87), (3.42, 60, .42, .65),
                        (4.11, 58, .62, .76), (5.17, 55, 1.61, .59)], .85, -.3)
        s.hit('skin', .07, .032)
    elif key == 31:  # Dungeon. The low string answers an off-centre bass knock.
        s.chord(0, 3.25, 36, [55, 61, 63], 'keys', .74)
        s.chord(3.5, 1.87, 42, [54, 60, 63], 'nylon', .78)
        s.chord(6, 1.86, 36, [48, 55, 61], 'felt', .92, .09)
        s.line('bow', [(.26, 55, 1.79), (2.34, 61, .94), (3.5, 60, 1.19),
                       (5, 54, .61, .68), (6, 55, 1.57, .79)], pan=-.33)
        s.line('vibes', [(1.5, 73, .59), (2.1, 67, .68, .6), (4.85, 66, .79),
                         (6.69, 60, 1.12, .63)], .57, .48)
        s.drums('skin', [(0, 1), (.53, .43), (3.5, .83), (4.02, .57), (6, .94)], .037, .3)
    elif key == 32:  # Waterspring. The two ripples meet at the ninth.
        s.chord(0, 2.8, 41, [57, 64, 67])
        s.chord(3, 2.7, 43, [59, 62, 69], 'nylon', .9, .12)
        s.chord(6, 2.38, 41, [57, 60, 64, 67], 'keys', .85, .155)
        s.line('vibes', [(0, 65, .88), (.34, 69, .76), (.69, 72, .91), (1, 76, 1.11),
                         (2.33, 79, .64, .58), (3, 67, .91), (3.33, 71, .6),
                         (3.69, 74, .91), (4, 81, 1.28), (5.31, 79, .72, .71),
                         (6.3, 76, .7), (7, 79, 1.57, .67)], pan=-.33)
        s.line('air', [(1.33, 72, 1.36), (3, 71, .92), (4.35, 69, 1.28),
                       (6, 67, 2.23, .78)], .87, .31)
    elif key == 33:  # Arabian. Decorated line on E with a flattened second.
        s.chord(0, 2.97, 40, [56, 59, 64], 'nylon')
        s.chord(3, 2.85, 41, [57, 60, 65], 'nylon', .88)
        s.chord(6, 1.74, 38, [53, 57, 62])
        s.chord(8, 1.89, 41, [57, 60, 64], 'nylon')
        s.chord(10, 2.63, 40, [56, 59, 64], 'felt', 1., .07)
        s.line('air', [(0, 71, 1.3), (1.5, 69, .46), (2, 68, .83), (3, 65, 1.31),
                       (4.5, 64, .4), (5, 65, .77), (6, 69, .72), (6.84, 70, .17, .56),
                       (7.08, 69, .68), (8, 68, .67), (9, 65, .76), (10, 64, 2.3)])
        s.line('nylon', [(.75, 52, .73), (1.5, 59, .73), (2.5, 56, .39),
                         (3, 53, .8), (3.75, 57, .72), (4.5, 60, .94),
                         (6, 62, .72), (7.5, 57, .83), (8.5, 60, .49),
                         (9.5, 53, .38), (10, 52, 1.82)], .74, -.39)
        s.drums('skin', [(0, 1), (1.5, .72), (3, .97), (4.5, .68), (5.75, .47),
                         (6, .78), (7.5, .7), (9, .59), (9.5, .65), (10, 1)], .024, .36)
    elif key == 34:  # Hillfort. Boots on the steps.
        s.chord(0, 1.68, 36, [55, 60, 64], 'felt')
        s.chord(2, 1.76, 38, [57, 62, 65], 'nylon')
        s.chord(4, 2.45, 41, [60, 65, 69])
        s.chord(7, 3.24, 43, [55, 59, 62, 69], 'felt')
        s.line('bow', [(0, 55, .78), (1, 60, .73), (2, 57, .78), (3, 62, .82),
                       (4, 60, 1.38), (5.5, 65, .91), (7, 67, 2.43)])
        s.line('felt', [(1.5, 67, .39), (3.5, 69, .38), (5, 72, .94), (6.5, 69, .39),
                        (7, 71, 1.27), (8.5, 67, 1.3, .73)], .81, -.34)
        s.drums('foot', [(0, 1), (2, .77), (4, 1), (5.5, .69), (7, 1)], .071)
        s.drums('stick', [(1, .66), (3, .81), (6, 1), (6.5, .81)], .019, .41)
    elif key == 35:  # Treehouse. Alternating plucks and birdsong.
        s.chord(0, 2.2, 45, [57, 61, 66], 'nylon')
        s.chord(2.5, 2.24, 47, [57, 62, 66], 'nylon')
        s.chord(5, 1.24, 40, [56, 62, 66])
        s.chord(6.5, 2.27, 45, [57, 61, 64, 71], 'nylon', .83, .07)
        s.line('air', [(.25, 76, .38), (.75, 73, .73), (1.6, 76, .37),
                       (2.8, 78, .36), (3.3, 74, .75), (4.13, 78, .32),
                       (5, 76, .51), (5.75, 71, .34), (6.5, 73, 1.36)])
        s.line('nylon', [(0, 57, .71), (1.5, 61, .42), (2, 64, .43), (2.5, 59, .64),
                         (4, 62, .39), (4.5, 66, .43), (5, 64, .91), (6.5, 61, .56),
                         (7.25, 64, .55), (8, 69, .69, .65)], .87, -.43)
        s.drums('grain', [(0, .6), (1, .88), (2.5, .74), (3.5, 1), (5, .63)], .006, .36)
    elif key == 36:  # Demon cave. Contradictory motions over a pedal.
        s.chord(0, 2.25, 35, [54, 60, 63], 'felt')
        s.chord(2.5, 2.13, 35, [53, 61, 64])
        s.chord(5, 2.78, 35, [52, 59, 65], 'keys', .85, .18)
        s.line('bow', [(0, 59, 1.13), (1.3, 60, 1.08), (2.5, 61, 1.06),
                       (3.75, 62, .98), (5, 65, 2.31)], .94, .38)
        s.line('keys', [(.55, 71, .78), (1.87, 70, .81), (3.1, 69, .84),
                        (4.29, 68, .57), (5.63, 64, .68), (6.44, 59, 1.04, .59)], .72, -.39)
        s.drums('foot', [(0, .84), (.29, .51), (2.5, .91), (2.79, .64), (5, 1)], .067)
    elif key == 37:  # Experience. Stairway with a leap to the octave.
        s.chord(0, 1.75, 39, [55, 58, 65])
        s.chord(2, 1.84, 41, [56, 60, 63])
        s.chord(4, 1.62, 46, [56, 62, 65], 'felt')
        s.chord(6, 2.44, 39, [55, 62, 65, 70], roll=.055)
        s.line('vibes', [(0, 63, .56), (.55, 65, .42), (1, 67, .87),
                         (2, 68, .54), (2.55, 70, .43), (3, 72, .91),
                         (4, 74, 1.45), (6, 75, 2.11)])
        s.line('felt', [(1.5, 58, .42), (3.5, 60, .42), (4.56, 62, .38),
                        (5, 65, .54), (5.56, 67, .36), (6, 75, 1.12, .84)], .76, -.37)
        s.hit('brush', 6, .015)
    elif key == 38:  # Skill. A little exchange in contrary motion.
        s.chord(0, 2.78, 40, [55, 59, 62], 'nylon')
        s.chord(3, 2.02, 45, [55, 61, 66])
        s.chord(5.5, 1.92, 38, [54, 61, 64], 'nylon')
        s.chord(8, 2.37, 38, [57, 62, 66, 69], 'felt')
        s.line('keys', [(0, 71, .61), (.75, 67, .53), (1.5, 64, 1.16),
                        (3, 73, .58), (3.75, 69, .6), (4.5, 66, .92),
                        (5.5, 74, 1.17), (7, 73, .59), (8, 74, 1.94)], .91, .33)
        s.line('nylon', [(.5, 52, .54), (1.25, 55, .54), (2, 59, .91),
                         (3.5, 57, .54), (4.25, 61, .49), (5, 64, .43),
                         (6, 66, .82), (7, 64, .75), (8, 62, 1.85)], .92, -.36)
        s.drums('stick', [(1.5, .8), (2.5, .61), (4.5, .95), (7.5, .62)], .011)
    elif key == 39:  # Watchtower. A distant fifth answers the signal.
        s.chord(0, 3.39, 43, [50, 57, 62], 'felt')
        s.chord(4, 2.39, 38, [52, 57, 61])
        s.chord(6.67, 2.11, 43, [55, 59, 62, 69], 'nylon')
        s.line('air', [(0, 67, .86), (1, 74, 1.36), (2.67, 76, .49), (3.33, 74, 1.35),
                       (6.67, 71, 1.68, .76)], pan=-.27)
        s.line('bow', [(2, 55, 1.44), (4, 62, .79), (5, 69, 1.36),
                       (6.67, 67, 1.76, .8)], .92, .4)
        s.drums('skin', [(.07, .92), (.67, .5), (4, .78), (4.67, .47)], .023)
    elif key == 40:  # Xanadu. Lydian colours, rising inner strings.
        s.chord(0, 2.66, 37, [56, 60, 65, 67], 'keys', .88, .13)
        s.chord(3, 2.54, 39, [58, 62, 67, 70], 'felt', .77, .105)
        s.chord(6, 2.71, 37, [56, 63, 65, 72], 'keys', .85, .17)
        s.line('bow', [(.32, 60, 2.47), (3, 62, 2.54), (6, 65, 2.21)], .8, -.36)
        s.line('vibes', [(.1, 68, .93), (1.44, 72, .62), (2.24, 75, .64),
                         (3, 79, 1.44), (4.81, 77, .69, .85), (6, 75, .94),
                         (7.16, 73, 1.65, .74)], 1., .29)
    elif key == 41:  # Ultimate artifact. An accelerating cascade and a held crown.
        s.chord(0, 1.93, 32, [55, 60, 63], 'felt')
        s.chord(2, 1.85, 34, [57, 62, 65])
        s.chord(4, 2.26, 43, [53, 59, 62, 68], 'felt')
        s.chord(7, 3.4, 36, [55, 62, 64, 69, 72], 'keys', 1.14, .07)
        s.strings(6.92, [48, 60, 64, 67], 'B', 0)
        s.line('vibes', [(0, 60, 1.1), (.75, 63, .91), (1.5, 67, .72),
                         (2, 69, .77), (2.5, 70, .71), (3, 74, .83),
                         (3.5, 77, .61), (4, 79, 1.18), (5.5, 74, .57),
                         (5.83, 71, .48), (6.16, 68, .57), (7, 76, 2.44, 1.23)], pan=.31)
        s.line('air', [(2, 65, 1.41), (4, 67, 1.69), (6, 71, .83),
                       (7, 72, 2.86, 1.08)], pan=-.21)
        s.drums('brush', [(1.5, .54), (3, .77), (4, .93), (7, 1.23)], .017)
        s.hit('foot', 7, .074)
    elif key == 43:
        victory(s)


def victory(s):
    # 32 bars. Each row is a bass note, the upper voicing, then a solo
    # written as consecutive (pitch, beats) pairs. Zero means a rest.
    bars = [
        # Four-bar toast
        (38, [57, 62, 66, 71], [(62, 1.5), (66, .5), (69, 2)]),
        (42, [57, 61, 64, 69], [(0, .5), (73, 1), (71, .5), (69, 2)]),
        (43, [59, 62, 66, 69], [(67, .75), (71, .75), (74, 1.5), (76, 1)]),
        (45, [55, 61, 64, 71], [(73, 2), (0, 1), (69, .5), (71, .5)]),
        # Flute, answered by mallets
        (38, [57, 61, 64, 66], [(74, 1.5), (73, .5), (69, 1), (66, 1)]),
        (35, [57, 62, 66, 73], [(71, 2.5), (0, .5), (73, .5), (74, .5)]),
        (40, [55, 59, 62, 66], [(76, 1), (74, .5), (71, 1.5), (67, 1)]),
        (45, [55, 59, 61, 64], [(69, 2), (0, .5), (64, .5), (66, .5), (67, .5)]),
        (42, [57, 61, 64, 69], [(69, 1.5), (73, .5), (76, .75), (78, 1.25)]),
        (35, [57, 62, 66, 71], [(74, 2), (71, .5), (69, .5), (66, 1)]),
        (43, [54, 59, 62, 69], [(67, 1.5), (69, .5), (71, 1.5), (74, .5)]),
        (38, [57, 61, 64, 66], [(73, .75), (74, 2.25), (0, 1)]),
        # Bridge into B minor
        (35, [54, 57, 62, 66], [(59, 1), (62, 1), (66, 2)]),
        (33, [52, 57, 61, 66], [(64, 1.5), (61, .5), (57, 1.5), (59, .5)]),
        (43, [54, 59, 62, 69], [(62, 2.5), (66, .5), (67, 1)]),
        (42, [52, 58, 61, 67], [(66, 2), (61, 1), (58, 1)]),
        (40, [55, 59, 62, 66], [(71, .75), (74, .75), (78, 1.5), (76, 1)]),
        (42, [57, 61, 64, 69], [(73, 2.5), (69, 1), (0, .5)]),
        (43, [55, 59, 62, 66], [(71, .75), (74, .75), (78, 1), (79, 1.5)]),
        (45, [55, 59, 61, 64], [(76, 1), (73, 1), (69, 1.5), (0, .5)]),
        # Guitar break
        (38, [57, 62, 66, 71], [(0, .5), (57, .5), (62, .75), (66, 1.25), (64, .5), (62, .5)]),
        (36, [55, 59, 64, 69], [(60, 1), (64, .5), (67, 1), (69, .5), (67, 1)]),
        (35, [55, 59, 62, 66], [(66, 1), (62, .75), (59, .75), (55, 1.5)]),
        (45, [55, 59, 61, 64], [(57, .5), (61, .5), (64, .5), (69, .5), (0, 2)]),
        # Recapitulation and a plagal close
        (38, [57, 61, 64, 66], [(74, 1.5), (73, .5), (69, 1), (66, 1)]),
        (42, [57, 61, 64, 69], [(73, 1.5), (74, .5), (76, 1.5), (78, .5)]),
        (43, [55, 59, 62, 66], [(79, 1), (78, .5), (74, 1.5), (71, 1)]),
        (45, [55, 61, 64, 71], [(73, 2), (69, 1), (71, .5), (73, .5)]),
        (35, [57, 62, 66, 71], [(74, 1.5), (76, .5), (78, 1.5), (76, .5)]),
        (43, [55, 59, 62, 69], [(74, 1), (71, 1), (69, 2)]),
        (43, [55, 58, 62, 64], [(70, 1.5), (67, 1), (64, 1), (0, .5)]),
        (38, [57, 62, 66, 71], [(62, 2.5), (0, 1.5)]),
    ]
    voices = ['felt', 'air', 'vibes', 'bow', 'felt', 'nylon', 'air', 'felt']
    for i, (root, chord, melody) in enumerate(bars):
        start = i * 4
        power = [0, .36, .62, .82, .89, .85, .97, .83, .93, .76, .89, .58,
                 .33, .65, .69, .58, .83, .89, .94, .76, .47, .7, .75, .42,
                 1, .9, .97, .95, .8, .6, 0, 0][i]
        if i < 30:
            part = 'B' if 12 <= i < 20 else 'A'
            s.rhythm(start, i, part, power)
            s.bass(start, i, [root, *chord], [bars[i+1][0]], power)
            s.harmony(start, i, chord, power, part)
        else:
            s.chord(start, 3.5 if i == 30 else 2.47, root, chord, 'felt', .96, .06)
        offset = 0
        notes = []
        for pitch, beats in melody:
            if pitch:
                notes.append((offset, pitch, beats * .89, .81 if beats <= .5 else 1.))
            offset += beats
        assert offset == 4
        s.line(voices[i//4], notes, 1.08 if i in (4, 18, 24, 26) else .95, .13, start)
    s.line('vibes', [(1.5, 74, .84), (2.5, 78, 1.36), (6.66, 76, .94),
                     (11, 79, .71), (12, 76, 1.32), (14, 73, .76)], .77, -.36)
    s.line('bow', [(32, 61, 2.76), (36, 62, 1.71), (38, 66, 1.56), (40, 67, 2.24),
                   (43, 66, .8), (44, 64, .73), (44.8, 62, 2.37)], .69, -.31)
    s.line('air', [(50.5, 74, 1.19), (54, 73, 1.78), (57.5, 71, 1.29),
                   (61, 70, .74), (62, 73, 1.47), (66, 71, 1.67), (70, 69, 1.57),
                   (74, 74, 1.83), (77, 76, 1.27), (78.5, 73, .83)], .71, -.29)
    s.line('felt', [(94, 64, .47), (94.5, 66, .42), (95, 69, .38), (95.5, 71, .38)], .92)
    s.line('bow', [(96, 62, 2.8), (99, 66, .76), (100, 69, 2.27), (103, 66, .8),
                   (104, 67, 2.62), (107, 71, .91), (108, 69, 3.3), (112, 66, 3.27),
                   (116, 67, 2.87), (120, 64, 2.96), (124, 62, 2.35)], .83, -.33)
    s.line('vibes', [(112, 71, 2.08), (115, 74, .72), (116, 79, 2.29), (120, 76, 1.57),
                     (122, 70, 1.4), (124, 69, .54), (124.57, 74, 1.43, .71)], .81, .32)


def stable_serial(blob, key):
    # libsndfile chooses a random stream serial. Replace it in every page
    # and update Ogg's non-reflected CRC so equal takes yield equal files.
    table = []
    for byte in range(256):
        n = byte << 24
        for _ in range(8):
            n = ((n << 1) ^ (0x04c11db7 if n & 0x80000000 else 0)) & 0xffffffff
        table.append(n)
    pos = 0
    data = bytearray(blob)
    while pos < len(data):
        assert data[pos:pos+4] == b'OggS'
        body = pos + 27 + data[pos+26]
        end = body + sum(data[pos+27:body])
        data[pos+14:pos+18] = (13400 + key).to_bytes(4, 'little')
        data[pos+22:pos+26] = bytes(4)
        crc = 0
        for byte in data[pos:end]:
            crc = ((crc << 8) & 0xffffffff) ^ table[(crc >> 24) ^ byte]
        data[pos+22:pos+26] = crc.to_bytes(4, 'little')
        pos = end
    return data


def render(key):
    session = Event(key)
    event(key, session)
    mix = session.master()
    buffer = io.BytesIO()
    with sf.SoundFile(buffer, 'w', RATE, 2, format='OGG', subtype='VORBIS', compression_level=.73) as ogg:
        for i in range(0, len(mix), 4096):
            ogg.write(mix[i:i+4096])
    blob = stable_serial(buffer.getvalue(), key)
    check, rate = sf.read(io.BytesIO(blob), dtype='float32')
    assert rate == RATE and check.shape == (session.size, 2)
    assert np.max(abs(check)) < .98 and .06 < np.std(check) < .11
    assert np.std(check[:, 0] - check[:, 1]) > .005
    code = base64.b64encode(blob).decode('ascii')
    out = DOCS / 'Data' / 'lounge' / f'{key}.js'
    out.parent.mkdir(exist_ok=True)
    out.write_text(f'HeirsMusic.take("{key}","{code}");', encoding='ascii')
    print(key, round(len(check)/RATE, 3), 'sec', round(np.std(check), 4), 'RMS', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('keys', nargs='*', type=int)
    for name in parser.parse_args().keys or SLOTS:
        render(name)
