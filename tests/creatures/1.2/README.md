# Arena checks for 1.2

Both runs used an instrumented engine, a fixed formation and scripted orders with reduced delays. The first run isolated the actors to measure the visible contribution of each pose. The [second run](full) kept terrain, two obstacles and the army display. Each run included 594 encounters with all 66 actors. The two traces recorded 13,822 and 14,054 frames respectively, with 2,829 distinct actor and pose pairs in each. Some poses share drawings. Another 111 atlas records have no animation binding.

The visual review used before and after contact sheets and sampled battlefield screenshots. The [observations](observations.json) document the first pass. Later UI changes include flags, morale cues, status text and an explicit log visibility flag. The two large traces predate these changes. They do not measure final frame pacing, overlapping labels in every formation or the look of every spell on every unit.

## Replay and collect

From the repository root, run the following to validate the checked-in transcripts. The audit reads the poses and animation metadata. It does not open a browser.

```sh
suite=tests/creatures/1.2
node "$suite/audit.cjs" . "$suite/trace.json"
node "$suite/full/audit.cjs" . "$suite/full/trace.json"
```

To record fresh encounters, activate the build environment in the main README, install Playwright Core with Chromium and use a fresh scratch directory outside this checkout. For the isolated version use `driver=$suite`. For the terrain version run

```sh
suite=tests/creatures/1.2
driver="$suite/full"
scratch=$(mktemp -d)
python3 "$driver/build.py" . "$scratch"
mkdir -p "$scratch/captures"
JOBS_FILE="$suite/jobs.json" node "$driver/collect.cjs" "$scratch" "$scratch/trace.json"
node "$driver/audit.cjs" . "$scratch/trace.json"
```

The saved traces were collected in batches. Total frame counts can vary with ambient animation. Keep test code and scratch binaries out of the distributed game.
