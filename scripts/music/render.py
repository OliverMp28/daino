"""Graba las piezas: python scripts/music/render.py <pieza…> --out <carpeta> [--takes 0,3] [--jobs 4]

Cada toma se graba en su proceso y se guarda; para retocar una basta con volver a grabarla
(`--takes none` solo vuelve a sumar y a masterizar).
"""

import argparse
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cues  # noqa: E402
import first_song  # noqa: E402
import menu  # noqa: E402
from mixer import SR, master, mix  # noqa: E402

PIECES = {'first-song': first_song.PIECE, **cues.PIECES, **menu.PIECES}


def record(piece, take, out, only):
    t = time.time()
    song = PIECES[piece].build(take)
    x = mix(song, only=only)
    stem = Path(out) / 'parts' / f'{piece}.{take}'
    stem.parent.mkdir(parents=True, exist_ok=True)
    np.save(f'{stem}.npy', x.astype(np.float32))
    Path(f'{stem}.json').write_text(json.dumps({
        'levels': song.levels, 'start': song.start, 'total': song.total, 'bpm': song.bpm, 'bars': song.bars,
        'score': [[n, round(m, 2), round(a, 4), round(d, 4), round(v, 3)] for n, m, a, d, v in song.score],
    }), encoding='utf-8')
    return f'{piece} {take}: {len(song.score)} notas, pico {20 * np.log10(np.abs(x).max()):.1f} dB, {time.time() - t:.0f}s'


def assemble(piece, out, drive):
    total, score = None, []
    for i in range(len(PIECES[piece].takes)):
        stem = Path(out) / 'parts' / f'{piece}.{i}'
        info = json.loads(Path(f'{stem}.json').read_text(encoding='utf-8'))
        if total is None:
            total = np.zeros((info['total'], 2), dtype=np.float32)
        x = np.load(f'{stem}.npy')
        a = info['start']
        total[a:a + len(x)] += x[:len(total) - a]
        score += info['score']
    if PIECES[piece].loop:
        # Lo que queda sonando al final entra por el principio: así da la vuelta sin costura.
        n = int(info['bars'] * 4 * 60 / info['bpm'] * SR)
        tail = total[n:]
        total = total[:n]
        total[:len(tail)] += tail
        total = np.concatenate([total] * 3)
        y = master(total, drive=drive)[n:2 * n]
    else:
        y = master(total, drive=drive)
    y = y[int(PIECES[piece].skip * 60 / info['bpm'] * SR):]
    sf.write(Path(out) / f'{piece}.wav', y.astype(np.float32), SR, subtype='PCM_24')
    (Path(out) / f'{piece}.json').write_text(json.dumps({
        'bpm': info['bpm'], 'bars': info['bars'], 'parts': PIECES[piece].parts, 'score': score}), encoding='utf-8')


def main():
    p = argparse.ArgumentParser()
    p.add_argument('piece', nargs='+', choices=PIECES)
    p.add_argument('--out', default='storage/music')
    p.add_argument('--takes', default='')
    p.add_argument('--only', default='')
    p.add_argument('--jobs', type=int, default=4)
    p.add_argument('--drive', type=float)
    a = p.parse_args()
    t = time.time()
    only = set(filter(None, a.only.split(','))) or None
    jobs = []
    for name in a.piece:
        takes = range(len(PIECES[name].takes)) if not a.takes else [int(n) for n in a.takes.split(',')] if a.takes != 'none' else []
        jobs += [(name, i, a.out, only) for i in takes]
    # Las más largas, primero: así acaban todas a la vez.
    jobs.sort(key=lambda j: -PIECES[j[0]].takes[j[1]][3])
    if jobs:
        with ProcessPoolExecutor(min(a.jobs, len(jobs))) as pool:
            for line in pool.map(record, *zip(*jobs)):
                print(line, flush=True)
    for name in a.piece:
        assemble(name, a.out, PIECES[name].drive if a.drive is None else a.drive)
    print(f'listo en {time.time() - t:.0f}s')


if __name__ == '__main__':
    main()
