# Heirs of Might & Myth II

[Play in your browser](https://pavelvasin.github.io/heirs-of-might-and-myth-ii/) · [macOS Universal](https://github.com/pavelvasin/heirs-of-might-and-myth-ii/releases/latest/download/Heirs-II-macOS-universal.zip) · [Offline browser edition](https://github.com/pavelvasin/heirs-of-might-and-myth-ii/releases/latest/download/Heirs-II-Browser.zip) · [Русский](README.ru.md)

![The gates of Enroth](preview/title.jpg)

Choose a realm, lead an army and fight for the succession. Start with **Enter the game → Standard game → Broken Alliance** or use **Battle only** to try a tactical encounter. English is the default. Select **Русский** on the title screen to switch languages. Scenario names and story text can retain the language of their maps.

The offline edition works by opening `Browser/index.html` after extracting the entire ZIP. Use a current desktop browser with WebAssembly, WebGL and gzip streams. Saves live in browser storage on this device. Use **S** on the adventure map to save and **Load game** in the main menu to resume. Browser profiles, the offline folder and the Mac app have separate saves.

The Mac app bundles the same game in WebKit. It targets macOS 13 or later on Apple silicon and Intel. The app has a local ad hoc signature and has not been notarized by Apple. The repository includes the Swift project and a local build script.

The [web edition](analytics/README.md) counts visits, active play time, scenarios and game actions with a random browser ID that expires after 30 days. You can turn statistics off on the title screen or in Settings. Saves and player names stay on your device. The offline browser edition and Mac app do not send statistics.

## The world

| ![Adventure map](preview/world.jpg) | ![Town](preview/town.jpg) |
|---|---|
| **97 scenarios** including the two-player Gates of Hell in Hot seat | **Six towns** with building, recruitment and garrison controls |
| ![Live battle](preview/battle.jpg) | ![Spell practice](preview/magic.jpg) |
| **66 creatures** with illustrated army rolls, combat animation and a frame viewer in the Bestiary | **67 effects** in the Grimoire, including two creature abilities |

The package contains six campaigns with 47 mission files, 184 illustrated scene and audio files and 48 newly recorded music tracks, including alternate town themes in Settings. The game runs without a separate installation or a file import.

## Version 1.3.4

The new [soundtrack](tools/lounge/README.md) includes 30 themes for the menus, map, towns and battles, plus 21 cues for events and endings. Each part was performed from a score using individual instrument samples. Both sets of town themes remain available in Settings and in the gallery.

The browser and Mac editions now ship only the new score. The old recordings, MIDI sequences and music source selector have been removed. Campaign voices and sound effects are unchanged.

## Version 1.3.3

Only the focused game plays audio. The title, gallery and game release the previous track before starting the next.

On the snow map, a rock spanning several passable tiles could appear as a cluster of floating blue ice blocks. Walkable tiles now stay clear.

## Version 1.3.2

Each faction has new fortifications. The gate, towers, breached walls, moat and catapult follow the battle state. Troops keep a consistent scale on approach and attack. The commander, combat settings, spoils and retreat screens share the new artwork. All 100 artifacts have painted illustrations.

A captured mine flies its owner’s flag above the entrance. When the game hides the minimap during another player’s turn, an hourglass marks the wait.

Campaigns use illustrated scenes with the existing voice tracks and timings.

The Mage Guild, spellbook and practice gallery share new paintings for all 65 spells and two creature abilities. In town, gold and enamel markers show how many troops you can recruit. Hover over a building to see its name.

You can see the approach to the castle and the path along the lake before selecting a route. The Gazebo, Witch’s Hut, Halfling Hole and goblin dwelling each have their own silhouette. White surf traces the rocks and small wooded islands. Movement rules and save files are unchanged.

## Version 1.3.1

The town stays visible while recruitment opens and closes. Right-click a dwelling to see the available troops and the price per creature. The kingdom overview now keeps its own background during recruitment. On the adventure map, trees and rocks form groups, roads meet streams at bridges and the fields have a quieter texture.

## Version 1.3.0

To move a game between browsers, save your turn with **S**. Choose **☰ → Transfer saves** and download a single save or all of them. In the other browser, open **Saves → Import file** on the title screen, select your `.heirs` file and confirm. Both copies are kept if the names match. Use **Load game** to resume.

Music, videos and animation sheets load on demand. This version updates recruitment, unit cards, map tooltips, skill selection, the kingdom overview and the world map. Trees and rocks have more variations and the shoreline has a band of surf.

## Version 1.2.0

The rider now faces eight directions. Travel defaults to speed 9 without changing the movement cost. Select a hero to see the [five army slots](preview/army.jpg). A red cross marks towns where construction is blocked. Each of the six town scenes has its own building locations, palette and animated details. Visit a guild to [buy a spellbook](preview/spellbook-purchase.jpg).

Combat has new mounted commanders, obstacle art and morale effects. The log now follows the engine state on every terrain. The damage rules for empty quivers and moats have changed, as has the targeting of two-cell defenders.

The [menus](preview/menu.jpg) use illuminated orders. On the adventure map, **+** and **−** magnify the terrain and **0** resets the view. The map starts at 124%. Double-click the rider to inspect the [hero](preview/hero.jpg). In town, use the name or the glowing diamond on a building to enter. The necromancer has a new panorama extending to the edges of widescreen windows. Select the skull gate to [build](preview/construction.jpg) and the excavation to recruit. The town name depends on the scenario.


## Artwork checks

The [archive test](tests/media/artwork.test.cjs) compares 997 image sets with the supplied source. The 996 sets carrying artwork have been replaced. The remaining file, `DUMMY.ICN`, is an empty 1 × 1 end marker. Simple selection outlines and single dots can still have identical pixels. All 229 engine images in the preloaded H2D bundle have changed. The [scene test](tests/media/reels.test.cjs) parses all 184 entries, including alternate resolutions and audio cues. The engine keeps their filenames for compatibility and reads HRE1 illustrated sequences with 116 preserved audio tracks. These checks cover packaged resources. They do not verify the appearance of every screen.

## Build and verify

The engine is based on [fheroes2 1.1.19](https://github.com/ihhub/fheroes2/tree/da4a134511a7711c91e3be8e3559e9cc36405f61). This edition adds browser menus, campaign and scenario selection, the adventure, town and combat renderers, local saves, animation hooks and adjustments to five weekly growth values. The JavaScript and CSS in `docs/` are directly editable. GitHub Pages serves that directory.

Build with an activated Emscripten SDK (tested with 7.0.5), GNU make, gettext and Python 3. On macOS the last command requires Xcode Command Line Tools.

```sh
python3 tools/rebuild.py
python3 tools/verify.py
python3 tests/magic/validate.py
node tests/media/verify.cjs docs
node --test tests/media/*.test.cjs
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

See the [GPL license for the engine](LICENSE), [upstream credits](engine/README.md) and [upstream artwork terms](engine/LICENSE-ART). The game retains scenarios, sound effects, musical themes, voice recordings, palette and gameplay data from Heroes of Might and Magic II Gold. The engine license does not grant a license to those assets or trademarks. The proprietary game source, executable and installer are absent. This is an unofficial project.
