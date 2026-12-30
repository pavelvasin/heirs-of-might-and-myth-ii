#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Check native BattleTurn command targets in a temporary WebAssembly build."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from verify import HERE, ENGINE, check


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
            # Only the harness needs access to ammunition and the active turn.
            test = ['-fno-access-control'] if unit.name == 'arena.cpp' else []
            subprocess.run(['em++', *flags, *test, '-c', str(unit)], cwd=wd, check=True)

        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(build, [root / 'src/fheroes2/ai/ai_battle.cpp', HERE / 'arena.cpp']))
        objects = sorted(p.name for p in wd.glob('*.o') if p.name != 'fheroes2.o')
        subprocess.run(['em++', '-O1', '-o', 'arena.js', *objects, '../engine/libengine.a', '../thirdparty/libsmacker/libsmacker.a',
                        '-lSDL2_mixer', '-sUSE_SDL=2', '-lz', '-sALLOW_MEMORY_GROWTH', '-sASYNCIFY', '-sNO_DISABLE_EXCEPTION_CATCHING',
                        '-sSDL2_MIXER_FORMATS=ogg', '-sSTACK_SIZE=1mb', '-sINITIAL_MEMORY=128mb', '-lGL', '-lhtml5', '-lidbfs.js',
                        '-sENVIRONMENT=node'], cwd=wd, check=True)
        output = subprocess.check_output(['node', '-e', 'global.window={English:true};require("./arena.js")'], cwd=wd, text=True)
        return [row for row in output.splitlines() if row.startswith('battle ')]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine', type=Path, default=ENGINE)
    parser.add_argument('--dump', type=Path, help='save the actual ATTACK target transcript')
    args = parser.parse_args()
    rows = arena(args.engine.resolve())
    if args.dump:
        args.dump.write_text('\n'.join(rows) + '\n', encoding='ascii')
    check(rows, arena=True)
