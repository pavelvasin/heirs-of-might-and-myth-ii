"""Render the 30 main themes from notes and individual instrument samples.

Python 3.12, numpy, scipy, soxr and soundfile. Run without arguments for all
themes, or pass their keys. Run tools/cues.py for the event music.
"""
import argparse
import base64
from functools import lru_cache
import io
import json
from pathlib import Path

import numpy as np
from scipy import signal
import soundfile as sf
import soxr

DOCS = Path(__file__).resolve().parents[1] / 'docs'
SCORES = Path(__file__).with_suffix('')
RATE = 32000
CUES = json.loads((SCORES / 'score.json').read_text())
PATCHES = json.loads((SCORES / 'instruments.json').read_text())
BANK, sample_rate = sf.read(SCORES / 'instruments.flac', dtype='float32')
assert sample_rate == RATE

# Each letter in a chart is four bars. A/B are the head and response,
# i is a pickup, r a reduced statement, s an interlude, m a solo, o a coda.
ENERGY = {
    'drive': [.98, 1, .88, 1, .42, .86, 1, .95, 1, .74, .54, .46],
    'club': [.82, .97, .91, 1, .35, .58, 0, .84, .98, 1, .87, .52],
    'haze': [0, .41, .68, .52, 0, .64, .72, .29, .61, .75, .46, 0],
    'bossa': [.47, .83, .94, .57, 0, .76, .93, .61, .82, .89, .67, .34],
    'tide': [0, .58, .79, .33, 0, .48, .84, .71, .95, .89, .43, 0],
    'coast': [0, .67, .94, 1, .87, .42, 0, .62, 1, .97, .72, .26],
}


def filter_audio(x, hz, kind, order=2):
    sos = signal.butter(order, hz, btype=kind, fs=RATE, output='sos')
    return signal.sosfilt(sos.astype('f'), x.astype('f', copy=False), axis=0)


@lru_cache(maxsize=320)
def sample(voice, pitch):
    patches = PATCHES[voice]
    if patches[0][2]:
        start, length, root = min(patches, key=lambda p: abs(p[2] - pitch))
        speed = 2 ** ((pitch - root) / 12)
    else:
        start, length, root = patches[pitch]
        speed = 1.
    y = BANK[start:start + length]
    if speed != 1.:
        y = soxr.resample(y, RATE * speed, RATE)
    # Balance the body of a note with its transient. Keep the bass centred.
    window = y[:round(.26 * RATE)]
    gain = max(np.mean(window**2)**.5, np.max(np.abs(y)) / 6)
    return y / gain


def pan_at(pan):
    return np.sqrt(np.array([1 - pan, 1 + pan], dtype='f'))


class Session:
    def __init__(self, key):
        self.cue = CUES[key]
        self.feel = self.cue['feel']
        self.variant = self.cue['variation']
        self.rng = np.random.default_rng(int.from_bytes(key.encode(), 'little'))
        self.beat = 60 / self.cue['bpm']
        self.form = self.cue['form']
        self.size = round(RATE * self.beat * len(self.form) * 16)
        self.tracks = {k: np.zeros((self.size, 2), 'f') for k in ('lead', 'chords', 'low', 'kit')}
        self.swing = {'club': .026, 'drive': .014, 'bossa': .036, 'coast': .032,
                      'tide': 0, 'haze': .018}[self.feel]

    def mix(self, channel, pos, wave, pan):
        # Wrap releases, room and pickups around the exact musical loop.
        start = round(pos * self.beat * RATE) % self.size
        stereo = wave[:, None] * pan_at(pan)
        n = min(len(wave), self.size - start)
        self.tracks[channel][start:start+n] += stereo[:n]
        if n < len(wave):
            self.tracks[channel][:len(wave)-n] += stereo[n:]

    def note(self, voice, pos, duration, pitch, amount, pan=0., channel='chords'):
        sustained = voice in ('air', 'bow')
        if voice in ('bow', 'nylon') and channel == 'lead':
            pitch -= 12
        # Ease the mallet transients above middle C, especially on the
        # return of the theme when the mallets take over the lead.
        if voice == 'vibes':
            amount *= .67 if pitch >= 72 else .78
        wave = sample(voice, pitch)
        # Release lengths are in seconds. Pizzicato is stopped by the left hand.
        life = duration * self.beat
        release = {'felt': .23, 'nylon': .14, 'vibes': .31, 'keys': .19, 'bass': .07,
                   'air': .092, 'bow': .119}[voice]
        attack = min(life * .32, .074 if sustained else .0018)
        n = min(round((life + release) * RATE), len(wave))
        t = np.arange(n, dtype='f') / RATE
        env = np.sin(np.minimum(1, t / attack) * np.pi / 2)**2
        env *= np.sin(np.minimum(1, (n / RATE - t) / release) * np.pi / 2)**2
        if sustained:
            env *= .76 + .24 * np.sin(t * np.pi / (life + release))
            pos -= .4 * attack / self.beat
        # A few milliseconds of disagreement between hands and sections.
        pos += self.rng.uniform(-.008, .008)
        amount *= self.rng.uniform(.91, 1.06)
        self.mix(channel, pos, wave[:n] * env * amount, pan)

    def hit(self, voice, pos, amount, pan=0):
        sound = self.rng.integers(len(PATCHES[voice]))
        if voice != 'foot':
            pos += self.rng.uniform(-.009, .011)
        if voice == 'shake':
            pos -= .051 / self.beat
        self.mix('kit', pos, sample(voice, sound) * amount * self.rng.uniform(.89, 1.04), pan)

    def rhythm(self, start, bar, part, energy):
        if energy == 0:
            return
        club = self.feel in ('club', 'drive')
        triplet = self.feel == 'tide'
        off = 2/3 if triplet else .5 + self.swing
        close = bar % 4 == 3
        rest = close and part != 'B'
        if club:
            feet = [0, 1, 2, 3]
        elif self.feel == 'bossa':
            feet = [0, 1.5, 2.5] if bar % 2 else [0, 1.5, 2]
        elif self.feel == 'haze':
            feet = [0, 2.5] if bar % 2 else [0]
        elif triplet:
            feet = [0, 2] if bar % 2 else [0, 1+off, 3]
        else:
            feet = [0, 1.5, 2.5] if bar % 2 else [0, 2, 3.5]
        for beat in feet:
            if rest and beat > 2:
                continue
            self.hit('foot', start + beat, (.109 if club else .071) * energy *
                     (1 if beat == 0 else .84 if beat % 1 == 0 else .65))
        if self.feel == 'drive' and energy > .8:
            self.hit('skin', start + .75, .019 * energy, -.32)
            self.hit('stick', start + 2.75, .009 * energy, .31)
            if bar % 2:
                self.hit('skin', start + 3.75, .014 * energy, -.19)
        if energy < .57:
            return
        for beat in ([1, 3] if club or self.feel == 'bossa' else [2]):
            if rest and beat == 3:
                continue
            self.hit('brush', start + beat + .018, .012 * energy, -.12)
            if (bar + self.variant) % 4 != 2:
                self.hit('stick', start + beat + .01, .009 * energy, -.22)
        for q in range(4):
            if not club and (q + bar + self.variant) % 3 == 1:
                continue
            if rest and q == 3:
                continue
            amp = (.007 if club else .0036) * energy
            self.hit('grain' if club else 'shake', start + q + off, amp, .31)
            if q % 2 == self.variant % 2 and energy > .75:
                self.hit('shake', start + q + (.333 if triplet else .25), amp * .52, -.4)
        if close or self.feel == 'bossa' and bar % 2:
            self.hit('skin', start + 2 + off, .013 * energy, -.35)
            if not rest:
                self.hit('skin', start + 3 + off, .009 * energy, .24)

    def bass(self, start, bar, chord, following, energy):
        root = chord[0]
        if root > 41:
            root -= 12
        other = min(chord[1:], key=lambda x: abs((x - root) % 12 - 7))
        fifth = root + (other - root) % 12
        # Short passing tones lead into the following harmony.
        approach = root + (following[0] - root + 6) % 12 - 6
        approach += -1 if approach >= root else 1
        if energy < .5:
            line = [(0, 2.75, root)]
        elif self.feel == 'tide':
            line = [(0, 1.45, root), (1+2/3, .25, fifth), (2, 1.48, root)]
        elif self.feel in ('drive', 'club'):
            line = [(.5, .67, root), (1.5, .35, fifth), (2.5, .71, root), (3.5, .3, root+12)]
        elif (bar + self.variant) % 3 == 0:
            line = [(0, 1.34, root), (1.5, .36, root+12), (2.5, .84, fifth)]
        else:
            line = [(0, 1.8, root), (2, .33, fifth), (2.75, .55, root)]
        if bar % 4 == 3 and energy > .65:
            line = [x for x in line if x[0] < 3]
            line.append((3.5, .38, approach))
        for beat, length, pitch in line:
            strength = .062 if pitch == root else .039
            self.note('bass', start + beat, length, pitch, strength * (.65 + .35 * energy), 0, 'low')

    def strings(self, start, notes, part, bar):
        # Slow moving stereo string bed made from the bowed notes. Vary
        # detuning on each entrance and separate adjacent voices by an octave.
        strength = .0076 if part in 'iBsm' else .0055
        for i, pitch in enumerate(notes[1:]):
            if i == 0 and bar % 4 >= 2:
                pitch += 12
            for side in (-1, 1):
                speed = self.rng.uniform(.994, .998) if side < 0 else self.rng.uniform(1.002, 1.006)
                wave = sample('bow', pitch)
                length = min(len(wave)-2, round(self.beat*4.65*RATE))
                if speed > 1:
                    length = min(length, int((len(wave)-1)/speed))
                t = np.arange(length, dtype='f') / RATE
                idx = t * (RATE * speed)
                left = idx.astype('i')
                frac = (idx - left).astype('f')
                tone = wave[left] * (1-frac) + wave[left+1] * frac
                env = np.sin(np.minimum(1, t/.54)*np.pi/2)**2
                env *= np.sin(np.minimum(1, (length/RATE-t)/.72)*np.pi/2)**2
                tone = filter_audio(tone, 1700 if part == 'B' else 1100, 'low')
                self.mix('chords', start - .26 + i*.06, tone * env * strength, side * .82)

    def harmony(self, start, bar, pitches, energy, part):
        # Spread the voicings over the keyboard, moving one inner voice up
        # in the return. Play the inversion as a rolled chord or syncopated stabs.
        notes = list(pitches)
        if bar >= 24:
            notes[0] += 12
            notes = sorted(set(notes))
        if part != 'o':
            self.strings(start, notes, part, bar)
        if energy <= .5 or part in 'irmo':
            attacks = [(0, 3.45, .024)]
        elif self.feel in ('drive', 'club'):
            attacks = [(.5, .72, .026), (1.75, .51, .019), (2.5, 1.21, .023)]
        elif self.feel == 'bossa':
            attacks = [(0, .98, .025), (1.5, .77, .022), (3, .51, .016)]
        elif self.feel == 'tide':
            attacks = [(0, 1.4, .022), (1+2/3, 1.9, .018)]
        else:
            attacks = [(0, 1.87, .022), (2.5, 1.18, .016)]
        for beat, length, volume in attacks:
            for i, note in enumerate(notes):
                self.note('keys', start + beat + .017*i, length, note, volume * .89, -.36 + .2*i)
                if i == len(notes)-1 or i == 0:
                    self.note('felt', start + beat + .017*i, length, note, volume * .5, .21 - .11*i)
        if part in 'imro' or bar % 8 >= 4:
            # Answer the head with a picked figure in the gaps.
            seq = [0, 2, 1, -1] if (bar+self.variant) % 2 else [1, -1, 2, 0]
            times = [0, 2/3, 2, 3+1/3] if self.feel == 'tide' else [.5, 1.5, 2.25, 3.5]
            for beat, i in zip(times, seq):
                self.note('nylon', start + beat, .69, notes[i % len(notes)], .018, -.45)
        if part in 'mr' or bar >= 28 and bar % 8 < 4:
            self.note('bow', start, 3.65, notes[-2], .012, .48)

    def phrase(self, start, notes, chord, bar, part):
        first, second, solo = self.cue['voices']
        if part in 'mo':
            # Short independent solo on the current harmony, then a rest.
            shapes = [[0, 1, 2, -1], [-1, 1, 0, 2], [1, -1, 2, 0], [2, 1, 0, -1]]
            pattern = shapes[(bar + self.variant) % 4]
            line = [(0, 1.32), (1.5, .28), (2, .68), (3.5, .42)]
            if bar % 2:
                line = [(.5, .63), (1.25, .29), (1.75, 1.71)]
            if part == 'o':
                line = line[:2] if bar % 4 < 3 else []
            for (beat, dur), i in zip(line, pattern):
                pitch = chord[1:][i % (len(chord)-1)] + 12
                self.note(solo, start+beat, dur, pitch, .033, .19, 'lead')
            return
        for t, length, pitch in notes:
            if part == 'i':
                if t >= 1.8 or bar % 2:
                    continue
                voice = solo
            elif part == 'r':
                if t >= 2.4:
                    continue
                voice = second
            else:
                pair = [first, second] if bar < 24 else [solo, first]
                voice = pair[1] if self.form[bar//4 - 1] == part else pair[0]
            if part == 's':
                if length < .35:
                    continue
                voice = 'felt'
            elif voice in ('air', 'bow') and length < .3:
                # Preserve the octave of a fast grace note when handing it off.
                pitch -= 12 if voice == 'bow' else 0
                voice = 'felt'
            amount = {'bow': .031, 'air': .042}.get(voice, .057)
            if part in 'ir':
                amount *= .62
            if length < .33:
                amount *= .8
            self.note(voice, start+t, length, pitch, amount, .085, 'lead')

    def arrange(self):
        chords = self.cue['chords']
        energy = ENERGY[self.feel]
        phrase = [[] for _ in chords]
        for t, duration, pitch in self.cue['melody']:
            phrase[int(t // 4)].append((t % 4, duration, pitch))
        order = []
        for j, part in enumerate(self.form):
            offset = 8 if part == 'B' else 0
            if part in 'ABrs' and self.form[j-1] == part:
                offset += 4
            if part in 'imo':
                offset = 4 if part == 'o' or (part == 'm' and j % 2) else 0
            order.extend(range(offset, offset + 4))
        for bar, index in enumerate(order):
            section = bar // 4
            part = self.form[section]
            start = bar * 4
            chord = chords[index]
            next_chord = chords[order[(bar+1) % len(order)]]
            level = energy[section]
            if part == 'i':
                level = 0
            if part == 's':
                # A new bass inversion under the stripped-down head.
                chord = [36 + chord[2] % 12, *chord[1:]]
            if bar == len(order) - 1:
                level = 0
            self.rhythm(start, bar, part, level)
            if level or bar % 2 == 0:
                self.bass(start, bar, chord, next_chord, level)
            self.harmony(start, bar, chord[1:], level, part)
            self.phrase(start, phrase[index], chord, bar, part)
        return self.master()

    def master(self):
        lead, chords, low, kit = (self.tracks[name] for name in ('lead', 'chords', 'low', 'kit'))
        # Tempo delay on the soloist only. Crossfeed into a dark stereo room.
        send = filter_audio(lead, (270, 3900), 'band')
        delay = round(self.beat * .75 * RATE)
        # Open up the picked instruments and make space for the kick.
        music = lead + chords
        music += .55 * filter_audio(music, 1880, 'high')
        if self.feel in ('drive', 'club'):
            sub = filter_audio(kit, 115, 'low')
            pulse = filter_audio(abs(sub), 7, 'low')
            gain = 1 - np.clip(pulse * 2.7, 0, .31)
            music *= gain
            low *= gain
        music += .21 * np.roll(send[:, ::-1], delay, axis=0)
        music += .072 * np.roll(send, 2*delay, axis=0)
        room = filter_audio(music + .32*kit, (200, 5800), 'band')
        t = np.arange(round(1.96 * RATE)) / RATE
        for ch in range(2):
            ir = self.rng.standard_normal(len(t)) * np.exp(-t*3.35) * (t > .026)
            ir = (ir / np.linalg.norm(ir)).astype('f')
            wet = signal.oaconvolve(room[:,ch], ir)
            wet[:len(ir)-1] += wet[self.size:]
            music[:,ch] += .36 * wet[:self.size]
        mix = filter_audio(music + low + kit, 32, 'high')
        # Preserve phrasing and headroom. Catch isolated peaks at the master.
        level = np.sqrt(np.mean(mix ** 2))
        mix = .86 * np.tanh(mix * (.099 / max(level, 1e-5)))
        edge = np.sin(np.linspace(0, np.pi/2, round(.003*RATE), dtype='f'))[:, None]**2
        mix[:len(edge)] *= edge
        mix[-len(edge):] *= edge[::-1]
        return mix


def render(key):
    track = Session(key).arrange()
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


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('keys', nargs='*', help='optional entries, e.g. map 02 08 08s')
    for name in parser.parse_args().keys or CUES:
        render(name)
