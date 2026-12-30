"""Check every map, audio/video file and resource archive without running the game."""
import base64
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path

data = Path(__file__).resolve().parents[1] / 'docs' / 'Data'
inventory = json.loads((data / 'inventory.json').read_text())
books = json.loads((data / 'list.js').read_text().removeprefix('Gold.parts=').removesuffix(';'))
seen = set()
counts = Counter()
def check(ok, cause):
    if not ok:
        raise ValueError(cause)
for name, size in books:
    code = (data / name).read_text()
    check(code.startswith('Gold.load(') and code.endswith(');'), name)
    index, encoded = json.loads('[' + code[10:-2] + ']')
    raw = gzip.decompress(base64.b64decode(encoded, validate=True))
    check(len(raw) == size, name)
    cursor = 0
    for key, start, length in index:
        check(key in inventory and key not in seen and cursor == start, key)
        block = raw[start:start + length]
        check(inventory[key] == [len(block),hashlib.sha256(block).hexdigest()], key)
        seen.add(key)
        counts[Path(key).suffix.lower()] += 1
        cursor += length
    check(cursor == size, name)
check(seen == set(inventory), 'Missing files')
check(counts == {'.mp2':50,'.mx2':47,'.h2c':23,'.hxc':24,'.agg':2,'.ogg':48,'.smk':184}, counts)
print('Verified', len(seen), 'files across', len(books), 'packs', dict(counts))
