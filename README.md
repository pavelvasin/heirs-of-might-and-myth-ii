# Heirs of Might & Myth II

[Play in your browser](https://pavelvasin.github.io/heirs-of-might-and-myth-ii/) · [macOS Universal](https://github.com/pavelvasin/heirs-of-might-and-myth-ii/releases/latest/download/Heirs-II-macOS-universal.zip) · [Offline browser edition](https://github.com/pavelvasin/heirs-of-might-and-myth-ii/releases/latest/download/Heirs-II-Browser.zip) · [Русский](README.ru.md)

![The gates of Enroth](preview/title.jpg)

Choose a realm, lead an army and fight for the succession. Start with **Enter the game → Standard game → Broken Alliance** or use **Battle only** to try a tactical encounter. English is the default. Select **Русский** on the title screen to switch languages. Scenario names and story text can retain the language of their maps.

The offline edition works by opening `Browser/index.html` after extracting the entire ZIP. Use a current desktop browser with WebAssembly, WebGL and gzip streams. Saves live in browser storage on this device. Use **S** on the adventure map to save and **Load game** in the main menu to resume. Browser profiles, the offline folder and the Mac app have separate saves.

The Mac app bundles the same game in WebKit. It targets macOS 13 or later on Apple silicon and Intel. The app has a local ad hoc signature and has not been notarized by Apple. The repository includes the Swift project and a local build script.

## The world

| ![Adventure map](preview/world.jpg) | ![Town](preview/town.jpg) |
|---|---|
| **97 scenarios** including the two-player Gates of Hell in Hot seat | **Six towns** with building, recruitment and garrison controls |
| ![Live battle](preview/battle.jpg) | ![Spell practice](preview/magic.jpg) |
| **66 creatures** with illustrated army rolls, combat animation and a frame viewer in the Bestiary | **67 effects** in the Grimoire, including two creature abilities |

The package contains six campaigns with 47 mission files, 184 videos and 48 music files, including alternate town themes in Settings. The game runs without a separate installation or a file import.

## Version 1.3.1

The town stays visible while recruitment opens and closes. Right-click a dwelling to see the available troops and the price per creature. The kingdom overview now keeps its own background during recruitment. On the adventure map, trees and rocks form groups, roads meet streams at bridges and the fields have a quieter texture.

## Version 1.3.0

To move a game between browsers, save your turn with **S**. Choose **☰ → Transfer saves** and download a single save or all of them. In the other browser, open **Saves → Import file** on the title screen, select your `.heirs` file and confirm. Both copies are kept if the names match. Use **Load game** to resume.

Music, videos and animation sheets load on demand. This version updates recruitment, unit cards, map tooltips, skill selection, the kingdom overview and the world map. Trees and rocks have more variations and the shoreline has a band of surf.

## Version 1.2.0

The rider now faces eight directions. Travel defaults to speed 9 without changing the movement cost. Select a hero to see the [five army slots](preview/army.jpg). A red cross marks towns where construction is blocked. Each of the six town scenes has its own building locations, palette and animated details. Visit a guild to [buy a spellbook](preview/spellbook-purchase.jpg).

Combat has new mounted commanders, obstacle art and morale effects. The log now follows the engine state on every terrain. The damage rules for empty quivers and moats have changed, as has the targeting of two-cell defenders.

The [menus](preview/menu.jpg) use illuminated orders. On the adventure map, **+** and **−** magnify the terrain and **0** resets the view. The map starts at 124%. Double-click the rider to inspect the [hero](preview/hero.jpg). In town, use the name or the glowing diamond on a building to enter. The necromancer has a new panorama extending to the edges of widescreen windows. Select the skull gate to [build](preview/construction.jpg) and the excavation to recruit. The town name depends on the scenario.

The [illustration notes](tests/illustrations.json) document the new art. The [media audit](tests/media) checks 4,998 records in 439 updated native image sets, including technical entries. This remains a mixed-media edition. Of 997 graphics files checked in the two archives, 558 match Gold byte for byte. The new renderers cover many of these on screen. Some dialogs, the editor, campaign screens and movies retain classic artwork.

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

* The [animation audit](tests/creatures/1.2) recorded 2,829 reachable poses in each of two series of 594 scripted fights. The review covered contact sheets for all 66 creatures and sampled full scenes. Another 111 records have no associated action. This does not establish the quality of every transition in real time.
* The [adventure test](tests/adventure/map.cjs) checks loaded artwork, rider orientation, army state and movement in Chromium. Run `node tests/adventure/map.cjs /tmp/heirs-map` with Playwright Core and its Chromium installed.
* The [magic suite](tests/magic/validation.json) exercises 48 battle spells, 17 adventure spells and two creature abilities with prepared armies, positions and mana. The [book test](tests/magic/folio-check.json) visits all 65 spell icons.
* [Static comparisons](tools/compare_gold.txt) check parameters and level thresholds against a local DOS Gold build 33438. Seven mass spells have different icon numbers. [Numerical tests](tests/rules) matched 193,248 cases against isolated x86 execution, including rolls, morale, luck, movement modifiers and obstacle layouts. A further 25,146 damage modifier results matched DOS observations. The damage suite covers 67,144 cases. The game runs without DOS emulation.
* The [AI tests](tests/ai) compare army evaluation and 14,964 tactical choices against a compatibility port. Complete matches can diverge through world event order, strategy, pathfinding, spell choice and sieges. Full DOS equivalence has not been established.

## Credits and licensing

See the [GPL license for the engine](LICENSE), [upstream credits](engine/README.md) and [upstream artwork terms](engine/LICENSE-ART). The game uses scenario, audio, video and graphics resources from Heroes of Might and Magic II Gold. The engine license does not grant a license to those assets or trademarks. The proprietary game source, executable and installer are absent. This is an unofficial project.
