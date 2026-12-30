# AI decision tests

Run the commands below from `tests/ai`. The default engine location is
`../../engine`. Both runners accept `--engine PATH` and an optional
`--dump PATH` for the numeric transcript.

## Scoring

With Python 3.9+ and a C++17 compiler on the PATH, run

```sh
python3 -B verify.py
```

The runner compiles a temporary executable with the same strategy header
used by the game. It reads creature and spell metadata from the open engine
sources. Use the CXX environment variable to select a different compiler.

| Checks | Cases |
| --- | ---: |
| Gold versus experience, including exactly 4,000 gold | 8 |
| Creature strength, HP, flight and ranged flags | 66 |
| Stack valuation at 31 sizes, with a five-slot split consistency check | 2,046 |
| Hero army value in the field, attacking a fort, defending a fort | 1,500 × 3 |
| Win probability across five difficulties and three opponent types | 1,500 |
| Target ranking on fixed single-hex battlefields | 1,500 |

Morale, luck and building counts are inputs to the hero tests. Those tests
check the resulting valuation with different primary skills, archery,
ballistics, spellbooks and mana totals. They do not test the derivation of
those input stats.

## Full battle planner

Activate the Emscripten SDK and make sure Node.js and make are available.
Use an up-to-date WebAssembly build. If building for the first time, run

```sh
(cd ../../engine && emmake make -f Makefile.emscripten -j4)
python3 -B arena.py
```

The arena runner reuses the build's object files and recompiles the AI battle
planner inside a temporary source copy. Only the test driver is compiled with
access to private fields, to set ammunition, the active unit and turn counter.
It creates the actual battle arena with a fixed seed and no UI. Each case
places one acting unit, one ally and five enemies. It calls
`AI::BattlePlanner::BattleTurn` and verifies the attacker's identity, the
defender's side and the target hex in the first ATTACK order.

There are 300 positions each for ordinary shots, blocked shooters, lich cloud
attacks, adjacent melee including ghosts, and shots against walkers. Some
positions include blindness, berserk, mirror images or exhausted ammunition.
The same fixed positions also run through the simpler scoring test.

## Reference and scope

Reference checksums summarize decisions measured in a local compatibility
port configured for the original Gold rules. These are synthetic fixtures.
The tests need no original executable, artwork, map, save or other game
files. Numerical outcomes are checked by category. Win probabilities are
rounded to four decimal places to accommodate differences in host math
libraries. Position numbers are zero-based and `position(n)` in
`positions.h` reconstructs any case without playing earlier turns.

These checks cover specific choices. They leave open full-game behavior,
including route planning, construction, spell selection, surrender, double-wide
creatures and entire siege sequences.

The test code is licensed under GPL-2.0-or-later. See [LICENSE](../../LICENSE).
