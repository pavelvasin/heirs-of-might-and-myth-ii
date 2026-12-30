# Numerical rules checks

Run both commands from this directory, `tests/rules`. The default source
location is `../../engine/src/fheroes2`. Use `--source` to override it.

## Portable test

The portable test requires Python 3 and a C++17 compiler. It uses only
the checked-in numerical observations and the project's C++ gameplay headers.

```sh
python3 smoke.py
```

Each line of `vectors.txt` contains an operation, its initial state, four
parameters, the observed result and the final state. The inputs do not include
any executable bytes, artwork, saved games or archive assets.

## Full comparison

This optional comparison requires a local, lawfully obtained DOS Gold release
and the Unicorn 2.1 x86 emulator package for Python. Set `HEROES2_EXE` to the
local executable path. Only the release with the digest in `dos-match.json`
is accepted. Keep the executable outside the repository.

```sh
python3 compare.py "$HEROES2_EXE" --full --output observed.json
```

The full sweep takes longer than a typical unit test. Omit `--full` for a
sample run. To regenerate the portable vectors on a successful full sweep,
add `--vectors vectors.txt`. The full comparison requires an environment
where Unicorn supports x86 emulation. The recorded run used Unicorn 2.1.4
Python bindings and a locally built 2.1.3 x86 backend with the generic cache
line fallback on Apple Silicon.

## Coverage and limitations

The runner checks the local executable digest before loading its numerical
regions into private x86 memory. The C++ side builds directly against the
independent gameplay headers. No DOS code bytes are included. Graphics file
access after each accepted obstacle is skipped in the emulator. Field results
compare the selected cover and all 99 occupancy codes using a rolling checksum,
plus the exact post-generation RNG state. Other comparisons check the result
and final generator state directly.

193,248 comparisons passed in the full run. Detailed counts and sample vectors
are recorded in dos-match.json. The full sweep covers all 4,096 input residues
at 15 intervals and each selected probability gate, including fixed and reversed
bounds. All 144 x 144 map coordinates were tested. For the 66 creature ranges
the matrix includes 1, 2, 17 and 101 bodies, neutral, Bless and Curse totals, and
three luck outcomes on a neutral target. Combat geometry covers 880 layouts
across 10 terrain families. Movement checks use every single-species army at
four skill levels on land and sea, with no items, buildings or AI advantages.

Observed edges include strict thresholds for creature effects, asymmetric
negative luck, an extra negative-morale check for AI, Genie on one of five
values, and the 99-value resistance check. Over the input residues, outcomes
do not necessarily have exactly uniform frequencies. A combined encounter
with the same map and orders is not covered by these formula tests.
Navigation gives 1500, 1995, 2489, 3000. Expert Logistics gives 1299 through
1949 in steps of 130 because the DOS coefficient is a binary32 approximation
to 1.30 and the product is truncated at extended precision.

No serialized record layout or engine save version changed. The combat stream
is scoped to the encounter. Existing fheroes2 saves should deserialize and
retain the current day's stored points. Recomputed allowances, obstacle
positions, effects and later battles can differ from earlier builds. A save
round trip has not been tested here. There is no DOS-save importer.

Limits of this comparison
* No full ordering proof for spell targets, retaliation, AI, sieges, terrain
  routing, dynamic artifacts or user actions. The DOS order can advance the
  stream differently even when individual draws match.
* The world and cosmetic generators remain independent. This suite verifies
  the bounded combat generator. It does not establish correspondence for the
  DOS runtime random stream or all world event sequences.
* The independent WASM target linked in an isolated copy. This test compares
  compiled native C++ rules against DOS emulation and does not run 193,248
  interactive browser encounters.

## Battle modifiers

The arena driver calls `Battle::Unit::CalculateDamageUnit` in the WebAssembly
engine on each of the 66 × 66 ordered creature pairs. The initial damage
is a fixed roll for 17 creatures, set to the floor of the midpoint of the
stack's range. The two units have no commanders. Cases deliberately set
the individual spell flags directly to isolate damage from eligibility.
The DOS comparison begins after rolling damage and skips the separate
Genie lottery. Both calculations include single-precision scaling,
rounding and the minimum hit.

Run these commands with the Emscripten build and local DOS file described
above. The first step works with the checked-in numerical matrix alone.
The second repeats the DOS observations against the new transcript.

```sh
python3 -B ../ai/arena.py --dump /tmp/heirs-arena.txt
python3 -B modifiers.py "$HEROES2_EXE" /tmp/heirs-arena.txt
```

Each line in `../ai/damage-matrix.txt` contains the modifier name, the
zero-based attacking species, then one damage result per defender in
creature order. The same harness ran on the b13e173 gameplay sources
and on the corrected sources.

| Modifier | Pairs | Differences before fix | After |
| --- | ---: | ---: | ---: |
| Ordinary melee | 4,356 | 0 | 0 |
| Moat at cell 49 | 4,356 | 858 | 0 |
| Petrified target | 4,356 | 0 | 0 |
| Dragon Slayer | 4,356 | 0 | 0 |
| Blind retaliation | 4,356 | 0 | 0 |
| Ranged attack | 1,122 | 0 | 0 |
| Ranged attack against Shield | 1,122 | 0 | 0 |
| Melee after exhausting ammunition | 1,122 | 924 | 0 |
| **Total** | **25,146** | **1,782** | **0** |

The moat gives a full three-point advantage against targets with low
defense. In the peasant mirror matchup, 17 became 22. A shooter with an
empty quiver still incurs its melee penalty unless it is a mage, archmage
or titan. An archer attacking a peasant with this fixture now deals 29
instead of 59. Only the modifier is staged in the moat case. See the separate cover test for siege shots.

## Siege cover

The isolated Gold DOS shooting calculation was evaluated on every
ordered pair of positions on the 11 × 9 field. Each pair is checked
with each of nine wall, tower or gate sections active separately,
then with the defenses fully down and fully up. This includes cells
that cannot be occupied during play. It tests the geometry independently
of movement rules.

The fixture `../ai/wall.txt` has one row per source, with three hex
digits per target. Bits 0–8 represent single standing sections in row
order, bit 9 a fully open wall and bit 10 an intact wall. A set bit
indicates the ranged penalty applies. Use the same local DOS build and
Unicorn environment as for the modifier checks.

```sh
python3 -B siege.py "$HEROES2_EXE" /tmp/heirs-wall.txt
cmp /tmp/heirs-wall.txt ../ai/wall.txt
```

`../ai/verify.py` tests the grid calculation directly. The isolated
`../ai/arena.py` test places an archer and a peasant with no commander
and checks `Arena::IsShootingPenalty` on the same pairs. The diagonal
is zero by construction in the arena test. The 1.2.0 implementation
differed on 9,708 out of 107,811 observations. The new implementation
matches all of them. This excludes wall damage sequences, movement,
gate animation, hero exemptions, and orientation changes of two-cell
stacks.
