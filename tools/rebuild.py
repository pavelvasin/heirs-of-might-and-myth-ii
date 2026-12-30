"""Rebuild the WebAssembly runtime. Run inside an activated Emscripten SDK."""
import base64
import os
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parents[1]
engine = root / 'engine'
dest = root / 'docs' / 'Data'
subprocess.run(['emmake', 'make', '-f', 'Makefile.emscripten', '-j' + os.getenv('JOBS', '6')], cwd=engine, check=True)
for ext, recipe in [('wasm','Module.reels=true;Module.streamMusic=true;Module.wasmBinary=Gold.bytes("{}");'),
                    ('data','Module.getPreloadedPackage=()=>Gold.bytes("{}").buffer;')]:
    encoded = base64.b64encode((engine / ('fheroes2.' + ext)).read_bytes()).decode('ascii')
    (dest / (ext + '.js')).write_text(recipe.format(encoded), encoding='ascii')
shutil.copyfile(engine / 'fheroes2.js', dest / 'core.js')
