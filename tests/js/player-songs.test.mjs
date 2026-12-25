// T07: las canciones de los jugadores. La canción propia queda guardada en el
// navegador (no se vuelve a pedir el MP3 para jugarla ni para publicarla), qué se puede
// hacer con un nivel propio en cada punto, y lo que enseña «Moderar».

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createMemoryLevelCache } from '../../resources/js/storage/levelCache.js';
import { createOwnSongs } from '../../resources/js/storage/ownSongs.js';
import { createLevelLoader, LevelLoadError } from '../../resources/js/game/levels/levelLoader.js';
import { buildChart } from '../../resources/js/game/levels/charter.js';
import { sha256Hex } from '../../resources/js/storage/hash.js';
import { publishStateFor, publishView, PUBLISH_STATE } from '../../resources/js/ui/publishModel.js';
import { REMOVAL_REASONS, reasonLabel, removedText } from '../../resources/js/ui/moderationReasons.js';
import {
    authorRow, emptyText, filterViews, formatBytes, formatDate, removedRow, reviewHint, runsRow, songRow, storageText,
} from '../../resources/js/ui/moderationModel.js';
import { parsePath, placeChain, routePath } from '../../resources/js/ui/routeModel.js';
import { makeSyntheticAnalysis } from './helpers/synthetic-audio.mjs';

const MP3 = new Uint8Array([0x49, 0x44, 0x33, 9, 8, 7, 6, 5]);
const blobOf = (bytes) => new Blob([bytes], { type: 'audio/mpeg' });
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

// --------------------------- La canción propia, guardada ---------------------------

test('la canción propia se guarda y se lee como la del catálogo, y no se desalojan entre ellas', async () => {
    const cache = createMemoryLevelCache({ limits: { audioMaxEntries: 1, ownMaxEntries: 2 } });
    await cache.putOwn('mia', blobOf(MP3));
    for (const sha of ['a', 'b', 'c']) await cache.putAudio(sha, new Uint8Array([1, 2, 3]));
    assert.equal(await cache.hasAudio('mia'), true, 'jugar el catálogo no la tira');
    assert.deepEqual(new Uint8Array(await cache.getAudio('mia')), MP3);
    assert.deepEqual(await bytesOf(await cache.getOwn('mia')), MP3);

    await cache.putOwn('mia2', blobOf(MP3));
    await cache.putOwn('mia3', blobOf(MP3));
    assert.deepEqual((await cache.ownHashes()).sort(), ['mia2', 'mia3'], 'con su propio tope: sale la que hace más que no se usa');
    await cache.dropOwn('mia2');
    assert.equal(await cache.getOwn('mia2'), null);
    await cache.clear();
    assert.deepEqual([await cache.ownHashes(), await cache.hasAudio('c')], [[], false]);
});

test('qué canciones están aquí se sabe sin esperar, y sigue a lo que hay guardado de verdad', async () => {
    const cache = createMemoryLevelCache({ limits: { ownMaxEntries: 1 } });
    await cache.putOwn('vieja', blobOf(MP3));
    const own = createOwnSongs(() => cache);
    assert.equal(own.has('vieja'), false, 'antes de leer, no se promete');
    await own.ready();
    assert.deepEqual([own.has('vieja'), own.has(null), own.size], [true, false, 1]);

    await own.add('nueva', blobOf(MP3));
    assert.deepEqual([own.has('nueva'), own.has('vieja')], [true, false], 'guardar una desalojó la otra: no se dice que sigue');

    await cache.dropOwn('nueva');   // otra pestaña la borró
    assert.equal(await own.blob('nueva'), null);
    assert.equal(own.has('nueva'), false, 'se corrige al descubrirlo');
    await own.add(null, blobOf(MP3));
    assert.equal(own.size, 0);
});

async function makeLoader(cache) {
    const sha = await sha256Hex(MP3);
    const calls = { fetchAudio: 0 };
    const analysis = makeSyntheticAnalysis({ bpm: 120, durationSec: 40 });
    const chart = buildChart(analysis, { sha256: sha, seed: 3 }).chart;
    const loader = createLevelLoader({
        cache,
        hash: sha256Hex,
        buildChart,
        async fetchAudio() { calls.fetchAudio++; return new Response(null, { status: 404 }); },
        async getJson() { return { ok: true, status: 200, data: structuredClone(chart) }; },
        async decode(bytes) { structuredClone(bytes, { transfer: [bytes] }); return { duration: 40, sampleRate: 44100 }; },
        async analyze() { return structuredClone(analysis); },
    });
    return { loader, sha, calls };
}

const privateLevel = (sha) => ({
    id: 31, title: 'Mía', audio_sha256: sha, has_audio: false, has_chart: true, chart_version: 1, generator_seed: '3', is_mine: true,
});

test('jugar una canción local devuelve sus bytes intactos (los que dieron su hash) para guardarlos', async () => {
    const { loader, sha } = await makeLoader(createMemoryLevelCache());
    const out = await loader.loadLocal({ name: 'Mía.mp3', arrayBuffer: async () => MP3.slice().buffer });
    assert.equal(out.sha256, sha);
    assert.deepEqual(await bytesOf(out.audioBlob), MP3, 'decodificar desengancha el original: esto es una copia');
});

test('un nivel privado con su canción guardada se juega sin red y sin elegir archivo', async () => {
    const cache = createMemoryLevelCache();
    const { loader, sha, calls } = await makeLoader(cache);
    await cache.putOwn(sha, blobOf(MP3));
    const out = await loader.loadCatalog(privateLevel(sha));
    assert.deepEqual([out.levelId, calls.fetchAudio, out.fromCache.audio], [31, 0, true]);
});

test('si ya no está aquí, se dice (y no se pide al servidor un audio que no tiene)', async () => {
    const { loader, sha, calls } = await makeLoader(createMemoryLevelCache());
    await assert.rejects(loader.loadCatalog(privateLevel(sha)),
        (e) => e instanceof LevelLoadError && e.code === 'audio_not_here' && /Mía/.test(e.message));
    assert.equal(calls.fetchAudio, 0);
});

// --------------------------- Qué se puede hacer con un nivel propio ---------------------------

const mine = (extra = {}) => ({ id: 5, is_mine: true, is_public: false, has_audio: false, pending_public: false, publish_ready: false, ...extra });
const can = (level) => {
    const v = publishView(level);
    return Object.entries({ publicar: v.canPublish, confirmar: v.canConfirm, atras: v.canWithdraw, borrar: v.canDelete, nombre: v.canRename })
        .filter(([, on]) => on).map(([k]) => k).join(' ');
};

test('en cada punto se ofrece solo lo que tiene sentido', () => {
    assert.equal(can(mine()), 'publicar borrar nombre');
    assert.equal(can(mine({ has_audio: true, pending_public: true })), 'atras borrar nombre', 'analizándose se puede cancelar');
    assert.equal(can(mine({ has_audio: true, publish_ready: true })), 'confirmar atras borrar nombre');
    assert.equal(can(mine({ has_audio: true, is_public: true })), 'atras', 'publicado: se retira; ni se borra ni cambia de nombre');
    assert.equal(can(mine({ has_audio: true, moderation: { state: 'review' } })), 'atras');
    assert.equal(can(mine({ moderation: { state: 'removed', reason: 'content' } })), 'borrar nombre', 'retirado: no se vuelve a publicar');
    assert.equal(can(mine({ moderation: { state: 'author_blocked' } })), 'borrar nombre');
    assert.equal(can(mine({ has_audio: true, publish_ready: true, moderation: { state: 'author_blocked' } })), 'atras borrar nombre');
    assert.equal(can({ ...mine({ is_public: true, has_audio: true }), is_mine: false }), '', 'lo de otro, nada');
    assert.equal(can({ ...mine({ is_public: true, has_audio: true }), is_official: true }), '');
});

test('su autor sabe qué pasa: en revisión, retirada (y por qué), o su cuenta no publica', () => {
    const review = publishView(mine({ has_audio: true, moderation: { state: 'review' } }));
    assert.deepEqual([publishStateFor(mine({ moderation: { state: 'review' } })), review.badge], [PUBLISH_STATE.REVIEW, 'En revisión']);
    assert.match(review.notice, /cuando se apruebe/);

    const removed = publishView(mine({ moderation: { state: 'removed', reason: 'copyright' } }));
    assert.equal(removed.badge, 'Retirada');
    assert.match(removed.notice, /derechos de autor/);
    assert.match(publishView(mine({ moderation: { state: 'author_blocked' } })).notice, /no puede publicar/);
    assert.equal(publishView(mine()).notice, null);
    assert.equal(publishView(mine({ is_public: true, moderation: null })).notice, null);
});

test('T23: una canción demasiado larga para publicarla se dice antes de subirla, y se puede seguir jugando', () => {
    const long = mine({ publish_max_minutes: 7 });
    assert.equal(can(long), 'borrar nombre');
    assert.match(publishView(long).notice, /7 minutos/);
    assert.equal(publishView(mine({ publish_max_minutes: null })).canPublish, true);
    assert.equal(publishView({ ...long, is_public: true, has_audio: true }).notice, null, 'una publicada antes del límite sigue como estaba');
});

test('cada motivo se dice, y uno desconocido no rompe la frase', () => {
    for (const r of REMOVAL_REASONS) assert.ok(removedText(r.id).includes(r.text) && reasonLabel(r.id) === r.label);
    assert.equal(removedText('nuevo-motivo'), 'Se retiró del catálogo. Solo la ves tú y no se puede volver a publicar.');
    assert.equal(reasonLabel(undefined), 'Otro');
});

// --------------------------- Moderar ---------------------------

const song = (extra = {}) => ({
    id: 15, title: 'conga', artist: null, author: { vout_id: 'v1', username: 'newtt' }, is_mine: false, players: 1, difficulty: 3,
    duration_sec: 240, duration_ms: null, review_pending: false, reviewed_at: null, published_at: '2026-11-28 22:30:00', ...extra,
});

test('una canción en Moderar: quién, qué, en qué punto está y qué se puede hacer', () => {
    const fresh = songRow(song());
    assert.deepEqual([fresh.author, fresh.badge, fresh.approve, fresh.removeLabel, fresh.canBlock], ['newtt', 'Sin revisar', 'Revisada', 'Retirar', true]);
    assert.match(fresh.meta, /^4:00 · Normal · 1 jugador · 2[89] nov 2026$/);

    const waiting = songRow(song({ review_pending: true, published_at: null, updated_at: '2026-11-29 10:00:00', players: 0 }));
    assert.deepEqual([waiting.badge, waiting.approve, waiting.removeLabel], ['Espera tu aprobación', 'Aprobar', 'Rechazar']);

    const seen = songRow(song({ reviewed_at: '2026-11-29 10:00:00' }));
    assert.deepEqual([seen.badge, seen.approve], [null, null], 'ya vista: nada que aprobar');
    assert.equal(songRow(song({ is_mine: true })).canBlock, false, 'quien modera no se bloquea');
    assert.equal(songRow(song({ author: null })).canBlock, false);
});

test('las listas: números si se saben, disco, retiradas, autores y vacíos', () => {
    assert.deepEqual(filterViews(null).map((f) => f.count), [null, null, null, null, null]);
    assert.deepEqual(filterViews({ counts: { new: 2, public: 5, removed: 0, authors: 1 } }).map((f) => [f.id, f.count]),
        [['new', 2], ['public', 5], ['removed', 0], ['authors', 1], ['runs', null]]);
    assert.equal(formatBytes(48 * 1024 * 1024), '48 MB');
    assert.equal(formatBytes(31.26 * 1024 ** 3), '31,3 GB');
    assert.equal(formatBytes(900), '1 KB');
    assert.equal(storageText({ files: 1, bytes: 3 * 1024 * 1024, free_bytes: null }), '1 canción en el servidor, 3 MB.');
    assert.match(storageText({ files: 12, bytes: 1, free_bytes: 2 * 1024 ** 3 }), /^12 canciones .* Quedan 2,0 GB en el disco\.$/);
    assert.match(removedRow({ title: 'x', artist: 'y', reason: 'quality', created_at: '2026-11-29 10:00:00', author: null }).meta, /^y · Motivo: calidad · 29 nov 2026$/);
    assert.match(authorRow({ username: 'spam', blocked_at: '2026-11-29 10:00:00' }).meta, /29 nov 2026/);
    assert.equal(formatDate('no es fecha'), '');
    assert.notEqual(reviewHint(true), reviewHint(false));
    for (const f of ['new', 'public', 'removed', 'authors']) assert.ok(emptyText(f, '').length > 0);
    assert.equal(emptyText('new', 'zz'), 'Nada con ese texto.');
});

test('«Moderar» tiene dirección, y la de un nivel abierto desde ahí la tiene detrás', () => {
    assert.deepEqual(parsePath('/niveles/moderar'), { name: 'levels', tab: 'moderate' });
    assert.equal(routePath({ name: 'levels', tab: 'moderate' }), '/niveles/moderar');
    assert.deepEqual(placeChain({ route: { name: 'level', id: 15, tab: 'moderate' }, playing: false }), ['/', '/niveles/moderar', '/niveles/15']);
    assert.deepEqual(parsePath('/niveles/mios'), { name: 'levels', tab: 'mine' });
});

test('Partidas (T11.3): cuántas, dónde se quedan y cuántas llegan a cada décima', () => {
    const level = { title: 'One Day', is_official: true, author: null };
    const buckets = [2, 1, 4, 1, 0, 0, 0, 0, 0, 0, 2];
    const v = runsRow({ ...level, runs: { buckets, practice: 3 } });
    assert.equal(v.meta, '10 partidas · 2 completas (20 %) · la mitad no llega al 30 % · 3 de práctica');
    assert.equal(v.reach.length, 10);
    assert.deepEqual([v.reach[0].share, v.reach[2].share, v.reach[9].share], [0.8, 0.3, 0.2]);
    assert.equal(v.reach[9].label, 'Llegan al 100 %: 2 de 10');
    for (let i = 1; i < 10; i++) assert.ok(v.reach[i].share <= v.reach[i - 1].share, 'nadie llega al 50 % sin pasar por el 40 %');

    const only = (list, practice = 0) => runsRow({ ...level, runs: { buckets: list, practice } });
    assert.equal(only([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]).meta, '1 partida · nadie lo completa');
    assert.equal(only([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 3]).meta, '4 partidas · 3 completas (75 %)', 'si más de la mitad acaba, no hay sitio donde se queden');
    assert.deepEqual([only([], 4).meta, only([], 4).reach], ['4 de práctica', []]);
    assert.equal(runsRow({ ...level, runs: undefined }).meta, '');
    assert.match(emptyText('runs', ''), /partidas/);
});
