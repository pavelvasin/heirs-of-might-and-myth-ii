# Live battle pose audit

The v1.0.1 run witnessed all 2,829 sequence-referenced combat poses across 66 creatures. It repeated the first 869 poses and added 1,960 of the 2,071 previously unobserved slots. No frame number was injected into the battle, and no atlas-only renders count toward the total.

The other 111 slots have no references in the effective engine tracks. The v1.0.1 source archive contains 66 one-pixel placeholders, 14 byte-identical copies and 31 images outside those tracks. See each creature's unreferenced array in report.json for indices and descriptions. This classification describes the original source records. It does not assert that the newly painted atlas slots have the same contents. Production substitutions for golems, swordsmen and dwarves explain why 2,847 distinct raw engine pairs become 2,829 effective poses. All indices are zero-based.

## Evidence

- natural.json records 594 short, scripted arena encounters. There are 528 command cases and 66 idle cases. The experiment exercises short and extended movement, flight, three melee angles, three projectile angles for 17 shooters, three piercing angles for five units, hit reactions, deaths and randomized idle cycles.
- An isolated QA build controls formations, initial armies, input and timing. It disables waits, sound, obstacles and the entrance transition. The game processes normal orders through Arena::Turns. Enemy retaliation, damage and animation selection run in the game. Idle tests repeatedly redraw the arena with its normal idle scheduler until the available variants play. No battle is required to run to victory.
- The collector records the first visible draw for the subject stack (UID 1) per pose. It compares RGBA before and after the production Actors.draw call on the real glass canvas. A changed pixel differs by more than 18 in alpha or a premultiplied color channel. At least 16 changed pixels must have alpha above 144 and a color component above 35. The smallest verified count was 4,734 at 2560 × 1600. The crop is taken at the unit layer before subsequent overlays. This verifies a visible contribution to that layer, not the final composite or aesthetic quality.
- natural-sheets/00.webp through 65.webp contain those crops. Cells are 188 × 148 px, eight columns in pose order. Unreferenced cells are blank. The renderer clears its transient type cache when a battle closes. Species counts come from persisted per-encounter draws, not that cache.
- Totals include 13,583 scene frames and 27,486 unit draws. Idle randomness affects counts and the order of witnesses between runs. The pass criteria are the pose sets, positive pixel evidence, no renderer errors and no fallback calls.

## Reproduction

From the root of the game checkout, point QA at the directory containing this README. The first command below verifies the stored trace without building anything. A fresh run requires Python 3, an activated Emscripten SDK, the game's normal build dependencies and Node with playwright-core and its matching Chromium available.

```sh
QA=tests/creatures/round2
node "$QA/audit.cjs" . "$QA/natural.json"
scratch="$(mktemp -d)"
python3 "$QA/build.py" . "$scratch"
node "$QA/collect.cjs" "$scratch" "$scratch/trace.json"
node "$QA/audit.cjs" . "$scratch/trace.json"
```

Use the unmodified v1.0.1 engine sources and leave SKIP_PRESENT and TEST_SCALE unset. build.py copies the engine and docs into the scratch directory and adds instrumentation there. collect.cjs serves that copy on loopback and drives Battle Only in headless Chromium. audit.cjs compares its output against tests/creatures/coverage.json and the effective runtime sequences. The full trace, contact sheets and regenerated report stay in the scratch directory. source.cjs can optionally recompute the legacy record fingerprints from a separate v1.0.1 docs folder. The stored fingerprints suffice for auditing without reopening that archive.
