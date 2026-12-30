# Heirs of Might & Myth II

[Play in your browser](https://pavelvasin.github.io/heirs-of-might-and-myth-ii/) · [macOS Universal](https://github.com/pavelvasin/heirs-of-might-and-myth-ii/releases/latest/download/Heirs-II-macOS-universal.zip) · [Offline browser edition](https://github.com/pavelvasin/heirs-of-might-and-myth-ii/releases/latest/download/Heirs-II-Browser.zip) · [Русский](README.ru.md)

![The gates of Enroth](preview/title.jpg)

Choose a realm, lead an army and fight for the succession. Start with **Enter the game → Standard game → Broken Alliance** or use **Battle only** to try a tactical encounter. English is the default. Select **Русский** on the title screen to switch languages. Scenario names and story text can retain the language of their maps.

The first web load transfers several hundred megabytes. The offline edition works by opening `Browser/index.html` after extracting the entire ZIP. Use a current desktop browser with WebAssembly, WebGL and gzip streams. Saves live in browser storage on this device. Use **S** on the adventure map to save and **Load game** in the main menu to resume. Browser profiles, the offline folder and the Mac app have separate saves.

The Mac app bundles the same game in WebKit. It targets macOS 13 or later on Apple silicon and Intel. The app has a local ad hoc signature and has not been notarized by Apple. The repository includes the Swift project and a local build script.

## The world

| ![Adventure map](preview/world.jpg) | ![Town](preview/town.jpg) |
|---|---|
| **97 scenarios** including the two-player Gates of Hell in Hot seat | **Six towns** with building, recruitment and garrison controls |
| ![Live battle](preview/battle.jpg) | ![Spell practice](preview/magic.jpg) |
| **66 creatures** with illustrated army rolls, combat animation and a frame viewer in the Bestiary | **67 effects** in the Grimoire, including two creature abilities |

The package contains six campaigns with 47 mission files, 184 videos and 48 music files, including alternate town themes in Settings. The game runs without a separate installation or a file import.

## Version 1.0.1

Combat now rolls damage per creature and rounds the final hit after modifiers. Experience above level 12 uses the original progression, including the extra point required beyond each displayed threshold. The [damage regression](tests/damage.cpp) checks scaling and rounding for 61,000 combinations and stack rolls for 1,024 sizes. The random generator is still PCG32, so a replay need not produce the same sequence as DOS.

## Build and verify

The engine is based on [fheroes2 1.1.19](https://github.com/ihhub/fheroes2/tree/da4a134511a7711c91e3be8e3559e9cc36405f61). This edition adds browser menus, campaign and scenario selection, the adventure, town and combat renderers, local saves, animation hooks and adjustments to five weekly growth values. The JavaScript and CSS in `docs/` are directly editable. GitHub Pages serves that directory.

Build with an activated Emscripten SDK (tested with 7.0.5), GNU make, gettext and Python 3. On macOS the last command requires Xcode Command Line Tools.

```sh
python3 tools/rebuild.py
python3 tools/verify.py
python3 tests/magic/validate.py
c++ -std=c++17 -O2 tests/damage.cpp -o /tmp/heirs-damage && /tmp/heirs-damage
bash mac/build.sh docs 'Heirs of Might & Myth II.app'
```

[Combat records](tests/creatures/coverage.json) cover 11 staged encounters in the test build. All 66 species acted. The [separate frame check](tests/creatures/poses.json) rendered 2,940 frames. The [spell report](tests/magic/validation.json) covers 48 battle spells, 17 adventure spells and two creature abilities. The test setup supplied armies, spell access, mana and valid starting positions. The validator checks saved observations.

[The DOS comparison](tools/compare_gold.txt) passes 2,235 checks of game parameters and level thresholds. To repeat it locally use `python3 tools/compare_gold.py engine /path/to/HEROES2.EXE` with DOS Gold build 33438. This optional test reads the local file only. Gameplay never loads it. Seven mass spells use different icon indices. AI, random events, movement, damage formulas and every campaign branch have not been exhaustively compared. Some dialogs, HUD elements and battlefield backgrounds still use the engine’s classic presentation.

## Credits and licensing

See the [GPL license for the engine](LICENSE), [upstream credits](engine/README.md) and [upstream artwork terms](engine/LICENSE-ART). The game uses scenario, audio, video and graphics resources from Heroes of Might and Magic II Gold. The engine license does not grant a license to those assets or trademarks. The proprietary game source, executable and installer are absent. This is an unofficial project.
