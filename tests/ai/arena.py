#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Compare isolated BattleTurn, Unit damage and siege calculations with reference fixtures."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from verify import HERE, ENGINE, check


def check_matrix(rows):
    # These are compact numerical observations from two independent oracles.
    # Reconstruct complete rows, including the input IDs, and compare in order.
    cells = (HERE / 'wide-targets.txt').read_text(encoding='ascii').split()
    moves = ''.join((HERE / 'skirmish.txt').read_text(encoding='ascii').split())
    walls = (HERE / 'wall.txt').read_text(encoding='ascii').split()
    values = {}
    for line in (HERE / 'damage-matrix.txt').read_text(encoding='ascii').splitlines():
        kind, actor, *hits = line.split()
        if len(hits) != 66:
            raise ValueError('Expected all 66 defenders per row')
        table = values.setdefault(int(actor), {})
        if kind in table:
            raise ValueError('Duplicate damage row')
        table[kind] = hits
    damage = [f'damage {kind} {actor} {target} {hits[target]}'
              for actor in range(66) for target in range(66) for kind, hits in values[actor].items()]
    for label, fixture, count in [('wide', [f'wide {i} {v}' for i, v in enumerate(cells)], 13464),
                                  ('wall', [f'wall {i} {v}' for i, v in enumerate(walls)], 99),
                                  ('retreat', [f'retreat {i} {v}' for i, v in enumerate(moves)], 8000),
                                  ('damage', damage, 25146)]:
        actual = [s for s in rows if s.startswith(label + ' ')]
        if len(fixture) != count or len(actual) != count:
            raise SystemExit(f'{label} count mismatch. Expected {count}, got {len(fixture)} reference and {len(actual)} engine rows')
        diffs = [(ref, got) for ref, got in zip(fixture, actual) if ref != got]
        if diffs:
            raise SystemExit(f'{label} has {len(diffs)} mismatches. First reference and engine result {diffs[0]}')
        print(f'{label:9} {count:5} rows OK')


def arena(engine):
    source = engine / 'src'
    if not (source / 'dist/fheroes2/battle_arena.o').exists():
        raise SystemExit('Build engine with its Emscripten makefile first. Keep the .o files.')
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        shutil.copytree(source, root / 'src', ignore=shutil.ignore_patterns('*.data', '*.js', '*.wasm', '*.d'))
        wd = root / 'src/dist/fheroes2'
        includes = ['-I' + str(p) for p in sorted((root / 'src/fheroes2').iterdir()) if p.is_dir()]
        flags = ['-std=c++17', '-O1', '-fsigned-char', *includes, '-I../../engine', '-I../../thirdparty/libsmacker',
                 '--use-port=sdl2', '--use-port=sdl2_mixer', '--use-port=zlib', '-sSDL2_MIXER_FORMATS=ogg', '-sUSE_SDL=2']

        def build(unit):
            # Only the harness can stage ammunition, status effects and the moat.
            test = ['-fno-access-control'] if unit.name == 'arena.cpp' else []
            subprocess.run(['em++', *flags, *test, '-c', str(unit)], cwd=wd, check=True)

        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(build, [root / 'src/fheroes2/ai/ai_battle.cpp',
                                  root / 'src/fheroes2/battle/battle_arena.cpp',
                                  root / 'src/fheroes2/battle/battle_troop.cpp', HERE / 'arena.cpp']))
        objects = sorted(p.name for p in wd.glob('*.o') if p.name != 'fheroes2.o')
        subprocess.run(['em++', '-O1', '-o', 'arena.js', *objects, '../engine/libengine.a', '../thirdparty/libsmacker/libsmacker.a',
                        '-lSDL2_mixer', '-sUSE_SDL=2', '-lz', '-sALLOW_MEMORY_GROWTH', '-sASYNCIFY', '-sNO_DISABLE_EXCEPTION_CATCHING',
                        '-sSDL2_MIXER_FORMATS=ogg', '-sSTACK_SIZE=1mb', '-sINITIAL_MEMORY=128mb', '-lGL', '-lhtml5', '-lidbfs.js',
                        '-sENVIRONMENT=node'], cwd=wd, check=True)
        output = subprocess.check_output(['node', '-e', 'global.window={English:true};require("./arena.js")'], cwd=wd, text=True)
        return [row for row in output.splitlines() if row.startswith(('battle ', 'wide ', 'damage ', 'retreat ', 'wall '))]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine', type=Path, default=ENGINE)
    parser.add_argument('--dump', type=Path, help='save the attack and damage transcript')
    args = parser.parse_args()
    rows = arena(args.engine.resolve())
    if args.dump:
        args.dump.write_text('\n'.join(rows) + '\n', encoding='ascii')
    check(rows, arena=True)
    check_matrix(rows)
