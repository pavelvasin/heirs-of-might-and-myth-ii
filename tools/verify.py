"""Check full or compact Browser/Data, without executing any JavaScript."""
import argparse
import base64
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'docs' / 'Data'
BOOK = re.compile(r'book-[0-9]{2}(?:-[0-9a-f]{12})?\.js')


def check(ok, cause):
    if not ok:
        raise ValueError(cause)


def movie_names(root=ROOT):
    """Use full, case-insensitive basenames. Treat a literal in a comment as in use."""
    names = set()
    sources = root / 'engine/src/fheroes2'
    for path in list(sources.rglob('*')) + list((root / 'docs').glob('*.js')):
        if path.suffix not in {'.cpp', '.cc', '.h', '.hpp', '.js'} or not path.is_file():
            continue
        text = path.read_text(encoding='utf-8')
        names.update(match.upper() for match in re.findall(r'\b([\w-]+\.SMK)\b', text, re.I))
        if path.suffix != '.js':
            check(not re.search(r'"\.SMK"', text, re.I), f'Dynamic movie names in {path}')
    check('CHOOSE.SMK' in names and 'WIN.SMK' in names, 'No engine movie references')
    return names


def manifest(data):
    # Only parse literal JSON assignments. Never evaluate the supplied scripts.
    text = (data / 'list.js').read_text(encoding='utf-8')
    fields = {}
    for field, value in re.findall(r'^Gold\.(parts|reels)\s*=\s*(.*?);\s*$', text, re.M):
        check(field not in fields, 'Duplicate Gold.' + field)
        fields[field] = json.loads(value)
    parts = fields['parts']
    names = [name for name, _ in parts]
    check(len(names) == len(set(names)), 'Duplicate volume name')
    check(all(BOOK.fullmatch(name) for name in names), 'Invalid volume name')
    check(set(names) == {p.name for p in data.glob('book-*.js')}, 'Unlisted or missing volume')
    return parts, fields.get('reels')


def read_book(data, name, size):
    code = (data / name).read_text(encoding='ascii')
    check(code.startswith('Gold.load(') and code.endswith(');'), name)
    index, encoded = json.loads('[' + code[10:-2] + ']')
    raw = gzip.decompress(base64.b64decode(encoded, validate=True))
    check(len(raw) == size, name)
    return index, raw


def recordings(data):
    """Read each individual soundtrack script without evaluating it."""
    tracks = {f'{i:02}': f'/game/music/Track{i:02}.ogg' for i in range(2, 44)}
    tracks.update({f'{i:02}s': f'/sw/Track{i:02}.ogg' for i in range(5, 11)})
    folder = data / 'lounge'
    check({p.name for p in folder.glob('*.js')} == {k + '.js' for k in tracks}, 'Soundtrack file list')
    for key, path in tracks.items():
        src = (folder / (key + '.js')).read_text(encoding='ascii')
        prefix = f'HeirsMusic.take("{key}","'
        check(src.startswith(prefix) and src.endswith('");'), path)
        audio = base64.b64decode(src[len(prefix):-3], validate=True)
        check(audio.startswith(b'OggS') and audio[28:35] == b'\x01vorbis', path)
        check(audio[39] == 2 and int.from_bytes(audio[40:44], 'little') == 32000, path)
        yield path, [len(audio), hashlib.sha256(audio).hexdigest()]


def refresh_music(data):
    path = data / 'inventory.json'
    inventory = json.loads(path.read_text(encoding='utf-8'))
    inventory.update(recordings(data))
    path.write_text(json.dumps(inventory, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')


def verify(data=DATA):
    inventory = json.loads((data / 'inventory.json').read_text(encoding='utf-8'))
    parts, reels = manifest(data)
    seen, movies, movie_books = set(), set(), {}
    counts = Counter()
    for name, size in parts:
        index, raw = read_book(data, name, size)
        cursor = 0
        for key, start, length in index:
            check(key in inventory and key not in seen and cursor == start and length > 0, key)
            block = memoryview(raw)[start:start + length]
            check(inventory[key] == [len(block), hashlib.sha256(block).hexdigest()], key)
            check(not key.lower().endswith(('.ogg', '.mp3', '.xmi', '.mid')), 'Music in ' + name)
            if key.lower().endswith('.agg'):
                count = int.from_bytes(block[:2], 'little')
                check(2 + 27 * count <= len(block), 'Invalid AGG directory')
                names = bytes(block[-15 * count:]).upper()
                check(b'.XMI' not in names and b'.MID' not in names, 'MIDI in ' + key)
            seen.add(key)
            counts[Path(key).suffix.lower()] += 1
            if key.lower().endswith('.smk'):
                movies.add(Path(key).name.upper())
            cursor += length
        check(cursor == size, name)
        if all(key.startswith('/game/anim/') and key.endswith('.SMK') for key, _, _ in index):
            movie_books[name] = [Path(key).name for key, _, _ in index]
    for key, digest in recordings(data):
        check(key not in seen and inventory.get(key) == digest, key)
        seen.add(key)
        counts['.ogg'] += 1
    check(seen == set(inventory), 'Missing files')
    menu = {p.name for p in (data.parent / 'audio').glob('*.mp3')}
    check(menu == {k + '-lounge.mp3' for k in ('battle', 'castle', 'map')}, 'Menu music file list')
    smk = counts['.smk']
    check(smk in (110, 184), counts)
    check(counts == {'.mp2': 50, '.mx2': 47, '.h2c': 23, '.hxc': 24, '.agg': 2, '.ogg': 48, '.smk': smk}, counts)
    # Older full editions had only Gold.parts. Compact editions require the
    # lookup table, including the exact names and order within each volume.
    if reels is not None or smk == 110:
        check(reels == movie_books, 'Gold.reels does not match the movie volumes')
    missing = movie_names() - movies
    check(not missing, f'Missing referenced movies {sorted(missing)}')
    return len(parts), counts


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('data', nargs='?', type=Path, default=DATA)
    parser.add_argument('--refresh-music', action='store_true', help='Update recording hashes after rendering')
    args = parser.parse_args()
    if args.refresh_music:
        refresh_music(args.data)
    books, totals = verify(args.data)
    print('Verified', sum(totals.values()), 'files in', books, 'packs and 48 soundtrack scripts', dict(totals))
