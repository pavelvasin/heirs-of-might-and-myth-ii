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

## Version 1.1.0

The [menus](preview/menu.jpg) use illuminated orders. On the adventure map, **+** and **−** magnify the terrain and **0** resets the view. The map starts at 124%. Double-click the rider to inspect the [hero](preview/hero.jpg). In town, use the name or the glowing diamond on a building to enter. The necromancer has a new panorama extending to the edges of widescreen windows. Select the skull gate to [build](preview/construction.jpg) and the excavation to recruit. The town name depends on the scenario.

The adventure painter, hero sheet, spellbook, encounter landscapes and town controls read the live engine state. [Illustration prompts](tests/illustrations.json) document the new panels, map mist, order icons, two wooded fields and necropolis. The [media audit](tests/media) checks 4,032 records replaced inside 229 native image sets, including technical entries. This remains a mixed-media edition. The two data archives contain legacy art, including battle obstacles and mounted commanders. Parts of the dialogs, editor, cutscenes and campaign screens still use that material.

## Build and verify

The engine is based on [fheroes2 1.1.19](https://github.com/ihhub/fheroes2/tree/da4a134511a7711c91e3be8e3559e9cc36405f61). This edition adds browser menus, campaign and scenario selection, the adventure, town and combat renderers, local saves, animation hooks and adjustments to five weekly growth values. The JavaScript and CSS in `docs/` are directly editable. GitHub Pages serves that directory.

Build with an activated Emscripten SDK (tested with 7.0.5), GNU make, gettext and Python 3. On macOS the last command requires Xcode Command Line Tools.

```sh
python3 tools/rebuild.py
python3 tools/verify.py
python3 tests/magic/validate.py
node tests/media/verify.cjs docs
node tests/creatures/round2/audit.cjs . tests/creatures/round2/natural.json
(cd tests/rules && python3 -B smoke.py)
(cd tests/ai && python3 -B verify.py)
c++ -std=c++17 -O2 tests/damage.cpp -o /tmp/heirs-damage && /tmp/heirs-damage
bash mac/build.sh docs 'Heirs of Might & Myth II.app'
```

### What the tests cover

* The [animation audit](tests/creatures/round2) drove 594 scripted arena encounters on the 1.0.1 baseline. All 66 creatures contributed visible pixels in their animation tracks. All 2,829 reachable poses appeared, including 1,960 beyond the first pass. Of 2,940 records, 111 have no associated action. The audit measures changed pixels on the creature layer. Manual review of every final composited frame is incomplete.
* The [magic suite](tests/magic/validation.json) exercises 48 battle spells, 17 adventure spells and two creature abilities with prepared armies, positions and mana. The [book test](tests/magic/folio-check.json) visits all 65 spell icons.
* [Static comparisons](tools/compare_gold.txt) check parameters and level thresholds against a local DOS Gold build 33438. Seven mass spells have different icon numbers. [Numerical tests](tests/rules) matched 193,248 cases against isolated x86 execution, including rolls, morale, luck, movement modifiers and obstacle layouts. The damage suite covers 67,144 cases. The game runs without DOS emulation.
* The [AI tests](tests/ai) compare army evaluation and 1,500 tactical targets against a compatibility port. Complete matches can diverge through world event order, strategy, pathfinding, spell choice and sieges. Full DOS equivalence has not been established.

## Credits and licensing

See the [GPL license for the engine](LICENSE), [upstream credits](engine/README.md) and [upstream artwork terms](engine/LICENSE-ART). The game uses scenario, audio, video and graphics resources from Heroes of Might and Magic II Gold. The engine license does not grant a license to those assets or trademarks. The proprietary game source, executable and installer are absent. This is an unofficial project.
