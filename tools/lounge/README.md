# Music production

Run `python3 tools/lounge.py` from the repository root with numpy, scipy,
soxr and soundfile installed. To render only the grass and snow cues, use
`python3 tools/lounge.py 18 14`. Run `python3 tests/media/test_lounge.py`
to check the arrangements and the packed stereo files. Run
`python3 tools/cues.py` for the 21 event and ending cues. After rendering,
use `python3 tools/verify.py --refresh-music` to update the Ogg checksums and
verify all the data volumes.

The melodic material comes from the supplied game scores and transcriptions.
Each entry in `score.json` names its source. The arrangements use selected
phrases, with responses and variations written for this edition. Some themes
have different meters, chords or sections from the original performance.

* `melody` holds onset and duration in beats followed by MIDI pitch.
* `chords` has one voicing per bar. Bass comes first, then the upper notes.
* `form` advances four bars per character. A and B select the two subjects.
  The other letters select pickups, variations, solos and endings.
* `voices` selects the two main instruments and a soloist.

The patch bank uses individual sounds generated with OpenAI Sound. The
acoustic guitar, bass, flute, bowed strings, two keyboards, vibraphone and
percussion were trimmed, filtered and tuned for sample playback. The FLAC
is a mono 32 kHz bank. Each entry in `instruments.json` holds the first
sample, sample count and measured MIDI pitch. Unpitched sounds have pitch
zero and are selected by index.

The renderer mixes the parts offline, including stereo placement, dynamics
and room tails. The browser loads one stereo file per cue. The six towns
each have two arrangements. The data archives contain no backing tracks.
