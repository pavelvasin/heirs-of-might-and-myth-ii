#!/usr/bin/env python3
"""Compare fheroes2 static definitions with the user's DOS Gold 33438 file.

Usage: python3 compare_gold.py /path/to/fheroes2 /path/to/HEROES2.EXE
Only the local files are read. No compilation, executable launch or download.
Writes compare_gold.txt next to this script. Exit 0 for a completed comparison,
2 for unrecognized data or source layout, 1 for differences with --strict.
"""
import argparse
import hashlib
import re
import struct
import sys
from collections import defaultdict
from pathlib import Path

GOLD = '255a6aca4c40f32dece105a65bea9ae5b3d83fbcf41a25dd139d2f1ef19e943f'
MONSTER = struct.Struct('<hi2bH7b5sI')
SPELL = struct.Struct('<9sBBBhB6sB')
RACES = 'KNGT BARB SORC WRLK WZRD NECR NONE'.split()
COST = 'gold wood mercury ore sulfur crystal gems'.split()
# Positions are pinned to the original roster, excluding the sentinel entries.
UNITS = """PEASANT ARCHER RANGER PIKEMAN VETERAN_PIKEMAN SWORDSMAN MASTER_SWORDSMAN CAVALRY CHAMPION
PALADIN CRUSADER GOBLIN ORC ORC_CHIEF WOLF OGRE OGRE_LORD TROLL WAR_TROLL CYCLOPS SPRITE DWARF
BATTLE_DWARF ELF GRAND_ELF DRUID GREATER_DRUID UNICORN PHOENIX CENTAUR GARGOYLE GRIFFIN MINOTAUR
MINOTAUR_KING HYDRA GREEN_DRAGON RED_DRAGON BLACK_DRAGON HALFLING BOAR IRON_GOLEM STEEL_GOLEM
ROC MAGE ARCHMAGE GIANT TITAN SKELETON ZOMBIE MUTANT_ZOMBIE MUMMY ROYAL_MUMMY VAMPIRE
VAMPIRE_LORD LICH POWER_LICH BONE_DRAGON ROGUE NOMAD GHOST GENIE MEDUSA EARTH_ELEMENT
AIR_ELEMENT FIRE_ELEMENT WATER_ELEMENT""".split()
SPELLS = """FIREBALL FIREBLAST LIGHTNINGBOLT CHAINLIGHTNING TELEPORT CURE MASSCURE RESURRECT RESURRECTTRUE
HASTE MASSHASTE SLOW MASSSLOW BLIND BLESS MASSBLESS STONESKIN STEELSKIN CURSE MASSCURSE HOLYWORD
HOLYSHOUT ANTIMAGIC DISPEL MASSDISPEL ARROW BERSERKER ARMAGEDDON ELEMENTALSTORM METEORSHOWER
PARALYZE HYPNOTIZE COLDRAY COLDRING DISRUPTINGRAY DEATHRIPPLE DEATHWAVE DRAGONSLAYER BLOODLUST
ANIMATEDEAD MIRRORIMAGE SHIELD MASSSHIELD SUMMONEELEMENT SUMMONAELEMENT SUMMONFELEMENT
SUMMONWELEMENT EARTHQUAKE VIEWMINES VIEWRESOURCES VIEWARTIFACTS VIEWTOWNS VIEWHEROES VIEWALL
IDENTIFYHERO SUMMONBOAT DIMENSIONDOOR TOWNGATE TOWNPORTAL VISIONS HAUNT SETEGUARDIAN
SETAGUARDIAN SETFGUARDIAN SETWGUARDIAN""".split()
# Independent supplemental check. These are rule fixtures from the prior
# gold-tables test, NOT bytes in the DOS monster record.
RARE = {19: ('crystal', 1), 28: ('mercury', 1), 35: ('sulfur', 1),
        36: ('sulfur', 1), 37: ('sulfur', 2), 45: ('gems', 1),
        46: ('gems', 2), 60: ('gems', 1)}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def enums(text, start, last):
    data = re.sub(r'//[^\n]*|/\*.*?\*/', '', text, flags=re.S)
    body = re.search(r'\b' + start + r'\s*(?:=\s*0)?\s*,(.*?)\b' + last + r'\s*,', data, re.S)
    require(body, 'Missing enum from ' + start + ' to ' + last)
    return [s.strip() for s in body[1].split(',')][:-1] + [last]


class Results:
    def __init__(self):
        self.counts = defaultdict(lambda: [0, 0])
        self.bad = []
        self.totals = defaultdict(lambda: [0, 0])

    def check(self, section, label, field, gold, actual):
        for counts in (self.counts[section, field], self.totals[section]):
            counts[0] += int(gold == actual)
            counts[1] += 1
        if gold != actual:
            self.bad.append(f'{section} | {label} | {field} | {gold} -> {actual}')

    def report(self):
        yield 'DOS Gold 33438 and fheroes2 | Static source audit'
        yield 'DOS SHA-256 ' + GOLD
        yield 'IDs in differences are DOS / fheroes2. Values are DOS -> fheroes2.'
        yield 'DOS units 0..65 and spells 0..64. Both fheroes2 enums reserve ID 0.'
        yield 'Offsets in bytes: monsters 1461340, stride 26; spells 1465268, stride 22.'
        yield ''
        for key, (ok, n) in self.totals.items():
            yield f'{key}: {ok}/{n} equal, {n-ok} different'
            yield '  ' + ', '.join(f'{field} {v[0]}/{v[1]}' for (group, field), v in self.counts.items() if group == key)
        yield ''
        checks = [v for k,v in self.totals.items() if k not in ('Rare-cost fixture', 'Spell graphics')]
        yield 'Gameplay checks against DOS tables and rules: ' + str(sum(a for a,b in checks)) + '/' + str(sum(b for a,b in checks)) + ' equal.'
        yield ''
        yield 'Differences'
        yield from (self.bad or ['None'])
        yield ''
        yield 'Method and scope'
        yield 'Unit flags compare wide, flying, shooter (shots > 0), two-cell melee and undead.'
        yield 'Race names are normalized to DOS order. Neutral units use NONE.'
        yield 'Base spell costs and levels come from SpellStats and Spell::Level().'
        yield 'Icon IDs use raw sprite numbers. fheroes2 adds its own variants from ID 60.'
        yield 'Construction compares the seven resource amounts per declared building cost row.'
        yield 'Starting stats cover four primary fields. Experience ranks 1..12 use the signed-16'
        yield 'table at 1450132. Higher boundaries use 1.2 from both DOS routines (1299644 and'
        yield '1299652), truncating each increment. The DOS rank loop checks >= for ranks 1..12'
        yield 'and > thereafter. Boundary cases sample one below, equal and one above the number.'
        yield 'Only ranks representable in both signed DOS and unsigned engine arithmetic are tested.'
        yield 'Battle factors are compared at -20..20 as binary32, using the attackFactor expression.'
        yield 'Starting resources cover five difficulties, separate AI and human values.'
        yield 'Estates income uses integers. Logistics, Navigation and Archery percentages'
        yield 'are converted to float32 multipliers for comparison to the DOS constants.'
        yield 'The separate rare-cost fixture compares the earlier gold-tables.py rules only.'
        yield 'Excludes AI weights, sound and animation names, spell probabilities, other formulas,'
        yield 'runtime modifiers, movement and other game logic. Equal fields are not a proof'
        yield 'of identical rules. Source initializers are inspected, not compiled binaries.'


def monsters(read, gold, out):
    src = read('monster/monster_info.cpp')
    hdr = read('monster/monster.h')
    require(enums(hdr, 'UNKNOWN', 'WATER_ELEMENT') == UNITS, 'Unrecognized monster IDs')
    speeds = dict(re.findall(r'(\w+)\s*=\s*(\d+)\s*[,\n]', read('kingdom/speed.h')))
    battle = re.findall(r'\{\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*Speed::(\w+),\s*(\d+),\s*0,\s*\{\},\s*\{\}\s*\},\s*//\s*([^\n]+)', src)
    general = re.findall(r'gettext_noop\(\s*"([^"]+)"\s*\),\s*gettext_noop\(\s*"[^"]+"\s*\),\s*(\d+),\s*Race::(\w+),\s*\d+,\s*\{([\d,\s]+)\}', src)
    require(len(battle) == len(general) == 72, f'Unexpected monster tables {len(battle)}, {len(general)}')
    require(battle[0][-1].strip() == general[0][0] == 'Unknown Monster', 'Missing monster sentinel')
    flags = defaultdict(set)
    for token, tag in re.findall(r'monsterData\[Monster::(\w+)\]\.battleStats\.abilities\.emplace_back\(\s*fheroes2::MonsterAbilityType::(\w+)', src):
        flags[token].add(tag)
    bits = {1: 'DOUBLE_HEX_SIZE', 2: 'FLYING', 4: 'SHOOTER', 8: 'TWO_CELL_MELEE_ATTACK', 1024: 'UNDEAD'}
    for i, token in enumerate(UNITS):
        name, growth, race, price = general[i+1]
        attack, defense, low, high, hp, speed, shots, comment = battle[i+1]
        require(name.lower() == comment.strip().lower(), f'Monster tables out of order at {i+1}')
        cost = [int(v) for v in price.split(',')]
        require(len(cost) == 7, 'Invalid price ' + name)
        label = f'{i:02d}/{i+1:02d} {name}'
        m = MONSTER.unpack_from(gold, 1461340 + MONSTER.size * i)
        for key, pos, value in [('gold', 0, cost[0]), ('growth', 3, growth), ('hp', 4, hp),
                                ('speed', 6, speeds[speed]), ('attack', 7, attack), ('defense', 8, defense),
                                ('min', 9, low), ('max', 10, high), ('shots', 11, shots)]:
            out.check('Units', label, key, m[pos], int(value))
        out.check('Unit traits', label, 'race', RACES[m[5]], race)
        for mask, tag in bits.items():
            actual = int(shots) > 0 if mask == 4 else tag in flags[token]
            out.check('Unit traits', label, tag, bool(m[-1] & mask), actual)
        for resource, amount in zip(COST[1:], cost[1:]):
            r, n = RARE.get(i, ('', 0))
            out.check('Rare-cost fixture', label, resource, n if resource == r else 0, amount)


def spells(read, gold, out):
    src = read('spell/spell.cpp')
    require(enums(read('spell/spell.h'), 'NONE', 'SETWGUARDIAN') == SPELLS, 'Unrecognized spell IDs')
    rows = re.findall(r'\{\s*gettext_noop\(\s*"([^"]+)"\s*\),\s*(\d+),\s*\d+,\s*\d+,\s*(\d+),\s*\d+,', src)
    require(len(rows) == 72 and rows[65][0] == 'Random Spell', f'Unexpected spell table {len(rows)}')
    lv = src.split('int Spell::Level() const')[1].split('default:')[0]
    levels = {}
    cases = []
    for token, level in re.findall(r'case\s+(\w+):|return\s+([1-5]);', lv):
        if token:
            cases.append(token)
        else:
            levels.update(dict.fromkeys(cases, int(level)))
            cases = []
    require(set(levels) == set(SPELLS), 'Missing spell levels')
    combat = src.split('bool Spell::isCombat() const')[1].split('return false;')[0]
    adventure = set(re.findall(r'case\s+(\w+):', combat))
    require('NONE' in adventure and 'VIEWMINES' in adventure, 'Missing adventure spell cases')
    for i, token in enumerate(SPELLS):
        name, cost, image = rows[i]
        label = f'{i:02d}/{i+1:02d} {name}'
        entry = SPELL.unpack_from(gold, 1465268 + SPELL.size * i)
        out.check('Spells', label, 'level', entry[1], levels[token])
        out.check('Spells', label, 'mana', entry[5], int(cost))
        out.check('Spells', label, 'type', entry[-1] & 6, 4 if token in adventure else 2)
        out.check('Spell graphics', label, 'icon', entry[2], int(image))


def buildings(read, gold, out):
    src = read('castle/buildinginfo.cpp')
    slots = {'THIEVESGUILD': 1, 'TAVERN': 2, 'SHIPYARD': 3, 'WELL': 4, 'CASTLE': 6,
             'STATUE': 7, 'LEFTTURRET': 8, 'RIGHTTURRET': 9, 'MARKETPLACE': 10,
             'WEL2': 11, 'MOAT': 12, 'CAPTAIN': 15}
    items = re.findall(r'\{\s*((?:BUILD|DWELLING)_\w+),\s*Race::(\w+),\s*\{([\d,\s]+)\}', src)
    require(len(items) == 86, f'Unexpected construction table {len(items)}')
    for key, race, price in items:
        if key.startswith('DWELLING_'):
            slot = int(key[-1]) + (4 if 'UPGRADE' in key else -1)
            pos = 1469544 + 28 * (12 * RACES.index(race) + slot)
        elif key.startswith('BUILD_MAGEGUILD'):
            pos = 1468348 + 28 * int(key[-1])
        elif key == 'BUILD_SPEC':
            pos = 1468516 + 28 * RACES.index(race)
        elif key == 'BUILD_SHRINE':
            pos = 1488124
        else:
            pos = 1468684 + 28 * slots[key[6:]]
        original = struct.unpack_from('<7i', gold, pos)
        current = tuple(map(int, price.split(',')))
        require(len(current) == 7, 'Unexpected price ' + key)
        for field, before, after in zip(COST, original[-1:] + original[:-1], current):
            out.check('Construction', race + ' ' + key, field, before, after)



def economy(read, gold, out):
    src = read('kingdom/kingdom.cpp').split('Cost Kingdom::_getKingdomStartingResources(')[1].split('\n}')[0]
    tables = src.split('switch ( difficulty )')[1:]
    require(len(tables) == 2, 'Missing starting-resource switches')
    for who, table, start in zip(('AI', 'Human'), tables, (1460480, 1460340)):
        amounts, names = {}, []
        for name, price in re.findall(r'case Difficulty::(\w+):|return\s+\{([\d,\s]+)\}', table.split('default:')[0]):
            if name:
                names.append(name)
            else:
                amounts.update(dict.fromkeys(names, tuple(map(int, price.split(',')))))
                names = []
        for i, name in enumerate(('EASY', 'NORMAL', 'HARD', 'EXPERT', 'IMPOSSIBLE')):
            original = struct.unpack_from('<7i', gold, start + 28*i)
            require(len(amounts[name]) == 7, 'Missing resources for ' + name)
            for field, before, after in zip(COST, original[-1:] + original[:-1], amounts[name]):
                out.check('Starting resources', who + ' ' + name, field, before, after)


def heroes(read, gold, out):
    src = read('heroes/heroes.cpp').split('uint32_t Heroes::GetExperienceFromLevel(')[1].split('\n}')[0]
    thresholds = {int(k): int(n) for k, n in re.findall(r'case\s+(\d+):\s*return\s+(\d+);', src)}
    for i, original in enumerate(struct.unpack_from('<12h', gold, 1450132)):
        out.check('Experience', f'level {i+1}', 'threshold', original, thresholds[i])

    stats = read('game/game_static.cpp')
    factions = dict(re.findall(r'\{\s*"(\w+)",\s*\{[\d,\s]+\},\s*\{([\d,\s]+)\}', stats))
    for i, name in enumerate(('knight', 'barbarian', 'sorceress', 'warlock', 'wizard', 'necromancer')):
        original = struct.unpack_from('<4b', gold, 1467648 + 5*i)
        primary = tuple(map(int, factions[name].split(',')))
        require(len(primary) == 4, 'Missing hero attributes for ' + name)
        for field, before, after in zip(('attack','defense','power','knowledge'), original, primary):
            out.check('Starting hero', name, field, before, after)

    table = stats.split('secondarySkillValuesPerLevel =')[1].split(';')[0]
    skills = dict(re.findall(r'\{\s*"(\w+)",\s*\{([\d,\s]+)\}', table))
    for name, start in [('estates',1467564), ('logistics',1467580), ('navigation',1467596), ('archery',1467612)]:
        levels = tuple(map(int, skills[name].split(',')))
        require(len(levels) == 3, 'Unexpected secondary-skill progression for ' + name)
        for i, value in enumerate(levels, start=1):
            # DOS uses single-precision multipliers, except for integer Estates income.
            if name == 'estates':
                original = struct.unpack_from('<i', gold, start + 4*i)[0]
            else:
                original = struct.unpack_from('<f', gold, start + 4*i)[0]
                value = struct.unpack('<f', struct.pack('<f', 1 + value/100))[0]
            out.check('Skill parameters', f'level {i}', name, original, value)



def battle(read, gold, out):
    code = re.sub(r'\s+', '', read('battle/heirs_damage.h'))
    require('attackFactor(constintdifference)' in code, 'Unknown attackFactor signature')
    match = re.search(r'intr=std::clamp\(difference,(-?\d+),(\d+)\);returnstatic_cast<float>\((\d+)\+r\*\(r>0\?(\d+):(\d+)\)\)/(\d+(?:\.\d+)?)f;', code)
    require(match, 'Unexpected attackFactor expression')
    low, high, base, gain, loss = map(int, match.groups()[:5])
    for diff in range(-20, 21):
        x = max(low, min(high, diff))
        factor = (base + x * (gain if x > 0 else loss)) / float(match[6])
        actual = struct.unpack('<f', struct.pack('<f', factor))[0]
        original = struct.unpack_from('<f', gold, 1463220 + 4 * (diff + 20))[0]
        out.check('Battle stats', f'attack minus defense {diff:+d}', 'damage factor', original, actual)


def late_levels(read, gold, out):
    # DOS sections mapped to physical positions for the pinned release.
    # Rank lookup jumps back on >= in the table; after it, <= exits the loop.
    require(gold[752782] == 0x7d and gold[752841] == 0x7e, 'Unexpected experience branches')
    require(gold[1017877] == 0x1f, 'Unexpected x87 rounding control')
    multipliers = struct.unpack_from('<2d', gold, 1299644)
    require(multipliers == (1.2, 1.2), 'Unexpected growth factors')
    src = read('heroes/heroes.cpp')
    compact = re.sub(r'\s+', '', re.sub(r'//[^\n]*', '', src))
    for term in ('uint64_ttotal=GetExperienceFromLevel(11);',
                 'uint64_tstep=total-GetExperienceFromLevel(10);',
                 'for(intindex=12;index<=level;++index){step+=step/5;total+=step;',
                 'constuint32_tthreshold=GetExperienceFromLevel(lvl);',
                 'experience<threshold||(lvl>=12&&experience==threshold)',
                 '_experience=GetExperienceFromLevel(level)+(level>=12?1u:0u);'):
        require(term in compact, 'Unrecognized experience implementation: ' + term)
    cases = src.split('uint32_t Heroes::GetExperienceFromLevel(')[1].split('default:')[0]
    engine = dict((int(k), int(v)) for k, v in re.findall(r'case\s+(\d+):\s*return\s+(\d+);', cases))
    dos = list(struct.unpack_from('<12h', gold, 1450132))
    inc, step = dos[-1] - dos[-2], engine[11] - engine[10]
    while dos[-1] < 2**31:
        inc = int(inc * multipliers[0])
        step += step // 5
        dos.append(dos[-1] + inc)
        i = len(dos) - 1
        engine[i] = engine[i - 1] + step
    for i in range(1, len(dos) - 1):
        if i >= 12:
            out.check('Higher experience', f'rank {i+1}', 'threshold', dos[i], engine[i])
        for bias, name in [(-1, 'below'), (0, 'equal'), (1, 'above')]:
            xp = dos[i] + bias
            expected = next(n for n in range(1, len(dos)) if (xp < dos[n] if n < 12 else xp <= dos[n]))
            actual = next(n for n in range(1, len(engine)) if xp < engine[n] or (n >= 12 and xp == engine[n]))
            out.check('Rank boundaries', f'rank {i+1}', name, expected, actual)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', type=Path)
    parser.add_argument('exe', type=Path)
    parser.add_argument('--strict', action='store_true', help='Fail even on icon ID or fixture differences')
    opt = parser.parse_args()
    data = opt.exe.read_bytes()
    require(hashlib.sha256(data).hexdigest() == GOLD, 'EXE does not match DOS GOG 33438. Refusing to use fixed offsets.')
    root = opt.engine / 'src' / 'fheroes2'
    sources = {}
    def read(name):
        blob = (root / name).read_bytes()
        sources[name] = hashlib.sha256(blob).hexdigest()
        return blob.decode('utf-8')
    results = Results()
    for compare in (monsters, spells, buildings, economy, heroes, battle, late_levels):
        compare(read, data, results)
    report = '\n'.join(results.report()) + '\n'
    report += '\nCompared source files (SHA-256)\n'
    report += ''.join(f'{digest}  src/fheroes2/{name}\n' for name,digest in sorted(sources.items()))
    Path(__file__).with_suffix('.txt').write_text(report, encoding='utf-8')
    print(report, end='')
    return int(opt.strict and bool(results.bad))


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, IndexError, struct.error) as exc:
        print('Comparison aborted: ' + str(exc), file=sys.stderr)
        sys.exit(2)
