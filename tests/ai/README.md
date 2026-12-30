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
planner and battle unit inside a temporary source copy. Only the test driver
has access to private fields, allowing it to stage ammunition, the moat and
turn state. It creates the battle arena with a fixed seed and no UI. Each AI case
places one acting unit, one ally and five enemies. It calls
`AI::BattlePlanner::BattleTurn` and verifies the attacker's identity, the
defender's side and the target hex in the first ATTACK order.

There are 300 positions each for ordinary shots, blocked shooters, lich cloud
attacks, adjacent melee including ghosts, and shots against walkers. Some
positions include blindness, berserk, mirror images or exhausted ammunition.
The same fixed positions also run through the simpler scoring test.

## Two-cell targets and reverse formations

`layout.h` adds 13,464 positions for a total of 14,964 first attack orders.
Each formation appears twice, once with each side acting. Reflecting the
coordinates accounts for the half-cell offset on alternating rows. The
first 6,732 observations in `wide-targets.txt` use the attacking side, the
other 6,732 use the defending side. Read the file as a sequence of
whitespace-separated integers. The zero-based offset is the layout ID.

| Layout ID modulo 3 | Input | Compared result | Cases | Differences before fix | After |
| --- | --- | --- | ---: | ---: | ---: |
| 0 | All 66 actors in close formation | Target stack, normalized to its forward cell | 4,488 | 0 | 0 |
| 1 | All 17 shooters at range | Exact impact cell | 4,488 | 988 | 0 |
| 2 | Both lich variants at range | Exact cloud center | 4,488 | 2,020 | 0 |

The compatibility build records the primary cell behind the leading cell
for a two-cell stack. The main engine identifies that cell as the tail.
Using the leading cell changed range comparisons and the set of stacks
caught by lich shots. For example, layout 1 changed from cell 62 to 17.
In layout 10 the same stack was selected but the impact moved from
cell 84 to 85. Counts compare against the engine in b13e173 using the
same test driver. The test ends before the outcome of the battle.

The runner also compares 25,146 results from the production damage method
with [numeric DOS observations](../rules/README.md#battle-modifiers).

## Reference and scope

The AI checksums and numerical targets summarize decisions measured in a
local compatibility port with Gold rules and HOMM2_FIX_BUGS disabled.
These are synthetic fixtures.
The tests need no original executable, artwork, map, save or other game
files. Numerical outcomes are checked by category. Win probabilities are
rounded to four decimal places to accommodate differences in host math
libraries. Position numbers are zero-based and `position(n)` in
`positions.h` reconstructs any case without playing earlier turns.

These checks cover specific choices. They leave open full-game behavior,
including route planning, construction, spell selection, surrender,
movement paths for large units and entire siege sequences.

The test code is licensed under GPL-2.0-or-later. See [LICENSE](../../LICENSE).
