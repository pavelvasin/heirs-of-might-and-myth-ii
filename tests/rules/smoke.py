#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Compare portable observations with the independent game's C++ rules."""
import argparse
from pathlib import Path
import subprocess
import tempfile

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source', type=Path, default=here.parent.parent / 'engine/src/fheroes2')
args = parser.parse_args()
vectors = (here / 'vectors.txt').read_text().splitlines()
if not vectors:
    raise SystemExit('No observations found')
pairs = [row.rsplit(' ', 2) for row in vectors]
with tempfile.TemporaryDirectory() as folder:
    exe = Path(folder) / 'rules-driver'
    subprocess.run(['c++', '-std=c++17', '-O2', '-Wall', '-Wextra', '-Werror',
                    '-I', args.source, here / 'driver.cpp', '-o', exe], check=True)
    actual = subprocess.run([exe], input=''.join(row[0] + '\n' for row in pairs),
                            capture_output=True, text=True, check=True).stdout.splitlines()
if len(actual) != len(vectors):
    raise SystemExit('Driver returned the wrong number of results')
for (row, result, state), line in zip(pairs, actual):
    if line != result + ' ' + state:
        raise SystemExit(f'{row} expected {result} {state}, got {line}')
print(f'{len(pairs)} numerical observations matched, including post-roll states.')
