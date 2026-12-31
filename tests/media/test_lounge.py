"""Offline checks for the note-based soundtrack. Run with the renderer dependencies."""
import base64
import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools'))
import lounge


class LoungeTests(unittest.TestCase):
    def test_charts(self):
        for key, cue in lounge.CUES.items():
            with self.subTest(key=key):
                self.assertEqual(len(cue['chords']), 16 if 'B' in cue['form'] else 8)
                self.assertLessEqual(len(cue['form']), len(lounge.ENERGY[cue['feel']]))
                self.assertTrue(set(cue['voices']) <= lounge.PATCHES.keys())
                end = 0
                for start, length, note in cue['melody']:
                    self.assertGreaterEqual(start + .001, end)
                    self.assertGreater(length, 0)
                    self.assertTrue(0 < note < 128)
                    end = start + length
                self.assertLessEqual(end, 4 * len(cue['chords']) + .001)

    def test_meadow_performance(self):
        # Rendering uses only the loaded patch bank. Dropping percussion
        # should leave a complete, independently played score.
        session = lounge.Session('18')
        with patch.object(sf, 'read', side_effect=AssertionError('Unexpected extra recording')):
            mix = session.arrange()
        self.assertTrue(np.isfinite(mix).all())
        self.assertTrue(np.allclose(mix[[0, -1]], 0))
        self.assertLess(np.max(abs(mix)), 1.)
        for track in session.tracks.values():
            self.assertGreater(np.std(track), .001)
        sections = np.array_split(session.tracks['kit'], len(session.form))
        self.assertLess(np.std(sections[0]), .0001)
        self.assertGreater(np.std(sections[1]), .005)
        session.tracks['kit'].fill(0)
        self.assertGreater(np.std(session.master()), .04)

    def test_game_cues(self):
        self.assertEqual(len(lounge.CUES), 30)
        for key, chart in lounge.CUES.items():
            with self.subTest(key=key):
                if key.isalpha():
                    source = lounge.DOCS / 'audio' / (key + '-lounge.mp3')
                else:
                    js = (lounge.DOCS / 'Data' / 'lounge' / (key + '.js')).read_text()
                    self.assertTrue(js.startswith(f'HeirsMusic.take("{key}","'))
                    source = io.BytesIO(base64.b64decode(js.split('"')[3], validate=True))
                audio, rate = sf.read(source, dtype='float32')
                self.assertEqual(rate, lounge.RATE)
                self.assertEqual(audio.shape[1], 2)
                expected = len(chart['form']) * 16 * 60 / chart['bpm']
                self.assertAlmostEqual(len(audio) / rate, expected, delta=.05)
                self.assertLess(np.max(abs(audio)), .98)
                self.assertTrue(.06 < np.std(audio) < .11)
                self.assertGreater(np.std(audio[:, 0] - audio[:, 1]), .005)


if __name__ == '__main__':
    unittest.main()
