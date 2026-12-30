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

The arena runner reuses the engine's object files. It recompiles the battle
planner, combat arena and battle unit in a temporary source copy. Only the test driver
has access to private fields, allowing it to stage ammunition, the moat and
turn state. It creates the battle arena with a fixed seed and no UI. Each targeting case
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

## Withdrawal decisions

The reference for this decision is the compatibility port's
`AICheckRetreat` with `HOMM2_FIX_BUGS` disabled. The paired cases
vary the acting side, difficulty, experience, surviving stacks, spent
actions and artifacts. Both suites include all 66 species.

* `verify.py` reads one line per `retreatCase(i)` from `retreat.txt`.
  Each line gives the effective attack plus defense, morale, luck and
  observed choice (1 for withdraw). Archery is `i % 4`. The 20,000
  cases include town defense, protecting the last hero, protecting a
  victory target, and both armies having up to six stacks. The reference
  withdrew in 5,526 cases. The test matched all 20,000 decisions.
  This test takes the effective primary stats, morale and luck as inputs.
* `arena.py` places a real commander with base attack and defense of
  two and no spells against an army with no commander. The controlled
  side starts with one or four groups. The runner compares the first
  command emitted by `BattleTurn` with the corresponding bit for
  `Skirmish(i)` in `skirmish.txt`, ignoring whitespace. A further 200
  cases check that AI control of a human hero avoids withdrawal and
  surrender.

| Positions | Cases | Reference withdrawals | 1.2.0 differences | Revised |
| --- | ---: | ---: | ---: | ---: |
| Intact army, single species per side | 4,000 | 1,260 | 923 | 0 |
| Mixed army after losing 1–3 of 4 groups | 4,000 | 1,118 | 733 | 0 |
| **Total** | **8,000** | **2,378** | **1,656** | **0** |

The mixed positions exposed 41 cases in which a decision based on
the starting army's morale changed after casualties. The planner now
uses the surviving groups to calculate morale for this decision.

The same arena test checks [siege cover](../rules/README.md#siege-cover).
The 99 wall records are rows of 99 pairs, each with 11 observations.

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
