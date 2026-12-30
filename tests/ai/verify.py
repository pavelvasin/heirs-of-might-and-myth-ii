#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Run deterministic AI regressions with a C++17 compiler and Python 3."""
import argparse
from collections import defaultdict
import hashlib
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from fixtures import EXPECTED, MORALE

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[1] / 'engine'
BATTLES = ['ranged', 'blocked', 'lich', 'melee', 'nearest']


def metadata(engine):
    """Use the open engine's own HP, flight, ranged and mana definitions."""
    root = engine / 'src/fheroes2'
    source = (root / 'monster/monster_info.cpp').read_text(encoding='utf8')
    enum = (root / 'monster/monster.h').read_text(encoding='utf8')
    roster = re.findall(r'^\s*([A-Z_0-9]+),', enum.split('enum MonsterType')[1], re.M)[1:67]
    flying = set(re.findall(
        r'monsterData\[Monster::(\w+)\].battleStats.abilities.emplace_back\(\s*fheroes2::MonsterAbilityType::FLYING', source))
    table = source.split('monsterBattleStats[Monster::MONSTER_COUNT]')[1].split('};', 1)[0]
    rows = re.findall(r'\{\s*\d+,\s*\d+,\s*\d+,\s*\d+,\s*(\d+),\s*Speed::\w+,\s*(\d+),', table)[1:67]
    spells = (root / 'spell/spell.cpp').read_text(encoding='utf8')
    costs = re.findall(r'\{\s*gettext_noop\(\s*"[^"]+"\s*\),\s*(\d+),', spells)[:46]
    if len(roster) != 66 or len(rows) != 66 or len(costs) != 46 or 'GHOST' not in flying:
        raise ValueError('Unrecognized creature or spell table in engine sources')
    for label, (hp, shots) in zip(roster, rows):
        yield f'{hp} {int(int(shots) > 0)} {int(label in flying)}'
    yield from costs
    for i, digit in enumerate(MORALE):
        luck = (i // 7) % 7 - 3
        buildings = 1 + bin(i % 4).count('1') + i % 10
        yield f'{int(digit) - 3} {luck} {buildings}'


def check(lines, arena=False):
    """Validate each category independently, including position numbers and count."""
    groups = defaultdict(list)
    for line in lines:
        tokens = line.split()
        category = tokens[0]
        if category == 'battle':
            category = BATTLES[int(tokens[1]) % 5]
        elif category == 'odds':
            # Keep four decimals so different host math libraries are usable.
            line = tokens[1] + ' ' + str(round(float(tokens[2]) * 10000))
        groups[category].append(line)
    failures = []
    for category in BATTLES if arena else EXPECTED:
        rows = groups[category]
        digest = hashlib.sha256(('\n'.join(rows) + '\n').encode('ascii')).hexdigest()
        ok = (len(rows), digest) == EXPECTED[category]
        print(f'{category:9} {len(rows):4} rows  {"OK" if ok else "DIFFERENT"}')
        if not ok:
            failures.append(category)
    if failures:
        raise SystemExit('AI regression: ' + ', '.join(failures))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine', type=Path, default=ENGINE)
    parser.add_argument('--dump', type=Path, help='save the computed numeric transcript')
    args = parser.parse_args()
    engine = args.engine.resolve()
    with TemporaryDirectory() as tmp:
        binary = Path(tmp) / 'strategy'
        subprocess.run([os.getenv('CXX', 'c++'), '-std=c++17', '-O2', '-ffp-contract=off',
                        '-I', str(engine / 'src/fheroes2/ai'), str(HERE / 'strategy.cpp'), '-o', str(binary)], check=True)
        data = list(metadata(engine))
        result = subprocess.check_output([str(binary)], input='\n'.join(data) + '\n', text=True)
        test = Path(tmp) / 'retreat'
        subprocess.run([os.getenv('CXX', 'c++'), '-std=c++17', '-O2', '-ffp-contract=off',
                        '-I', str(engine / 'src/fheroes2/ai'), str(HERE / 'retreat.cpp'), '-o', str(test)], check=True)
        species = data[:66]
        observations = (HERE / 'retreat.txt').read_text(encoding='ascii')
        subprocess.run([str(test)], input='\n'.join(species) + '\n' + observations, text=True, check=True)
        siege = Path(tmp) / 'siege'
        subprocess.run([os.getenv('CXX', 'c++'), '-std=c++17', '-O2', '-ffp-contract=off',
                        '-I', str(engine / 'src/fheroes2/battle'), str(HERE / 'siege.cpp'), '-o', str(siege)], check=True)
        subprocess.run([str(siege)], input=(HERE / 'wall.txt').read_text(encoding='ascii'), text=True, check=True)
    if args.dump:
        args.dump.write_text(result, encoding='ascii')
    check(result.splitlines())


if __name__ == '__main__':
    main()
