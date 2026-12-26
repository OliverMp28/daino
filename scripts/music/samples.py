"""Baja las grabaciones de instrumentos con las que se compone (T21): python scripts/music/samples.py

Son de VSCO 2 Community Edition y de VCSL, de Versilian Studios, en dominio público (CC0 1.0):
https://github.com/sgossner/VSCO-2-CE y https://github.com/sgossner/VCSL. Casi un giga, a
`storage/music-samples/`, que no va en el repositorio. Lo que ya esté bajado no se repite.
"""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'storage' / 'music-samples'


def wanted():
    listing = json.loads((HERE / 'samples.json').read_text(encoding='utf-8'))
    for name, instrument in listing['instruments'].items():
        library = instrument['from']
        for folder, files in instrument['folders'].items():
            for file in files:
                path = quote(f"{listing['refs'][library]}/{folder}/{file}")
                yield f'https://raw.githubusercontent.com/sgossner/{library}/{path}', OUT / name / file.replace('#', 's')


def fetch(job):
    url, target = job
    if target.exists():
        return 0
    target.parent.mkdir(parents=True, exist_ok=True)
    part = target.with_suffix('.part')
    with urlopen(url, timeout=60) as answer:
        part.write_bytes(answer.read())
    part.rename(target)
    return 1


if __name__ == '__main__':
    jobs = list(wanted())
    with ThreadPoolExecutor(8) as pool:
        new = sum(pool.map(fetch, jobs))
    print(f'{len(jobs)} grabaciones, {new} nuevas, en {OUT}')
    sys.exit(0)
