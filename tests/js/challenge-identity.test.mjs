// Quién es quien juega un reto cuando la sesión cambia (T20.9): entra, sale, se le acaba o se
// queda sin red. Con el cliente de verdad (api/client.js, ui/myChallenges.js) y un servidor de
// mentira que solo apunta lo que se le pide.

import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const HASH = 'a'.repeat(64);
const RUN = { points: 500, percentage: 40, reached_ms: 9000, tape: 'AA', skin: 'classic', outfit: null };

// --------------------------- Un navegador ---------------------------

const store = new Map();
const events = new EventTarget();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.sessionStorage = globalThis.localStorage;
globalThis.document = { querySelector: () => null, addEventListener() {}, visibilityState: 'visible' };
globalThis.window = Object.assign(events, { location: { search: '', origin: 'https://daino.test', href: 'https://daino.test/' }, localStorage, setTimeout, clearTimeout });
globalThis.window.parent = globalThis.window;

/** Lo que contesta el servidor, y lo que se le ha pedido. */
const server = { asked: [], session: null, refresh: 200, offline: false, entries: [], here: null };
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (path, init = {}) => {
    if (server.offline) throw new TypeError('sin red');
    const token = init.headers?.Authorization?.slice(7) ?? null;
    if (path === '/api/me/token') return server.session === null ? json(401, {}) : json(200, session());
    if (path === '/auth/refresh') return server.refresh === 200 ? json(200, session()) : json(server.refresh, { error: 'x' });
    if (path === '/auth/logout') return json(200, {});
    const body = init.body ? JSON.parse(init.body) : null;
    server.asked.push({ what: `${init.method} ${path.replace('/api/challenges', '')}`, as: token, key: init.headers['X-Daino-Key'] !== undefined, name: body?.name });
    if (token !== null && token !== server.token) return json(401, { error: 'invalid_token', must_refresh: true });
    if (path.endsWith('/name')) return json(200, { name: body.name });
    if (path === '/api/challenges') return json(200, { items: server.items ?? [] });
    return json(200, { code: 'reto', state: 'open', level: { id: 1, title: 'X' }, entries: server.entries, here: server.here, days_left: 30 });
};
function session() {
    server.token = `t${Math.random()}`;
    return { access_token: server.token, csrf_token: 'c', expires_in: 3600, user: server.session };
}
const asked = () => server.asked.splice(0).map((a) => `${a.what}${a.as === null ? '' : ' con cuenta'}${a.key ? '' : ' sin clave'}${a.name === undefined ? '' : ` (${a.name})`}`);

const client = await import('../../resources/js/api/client.js');
const { myChallenges } = await import('../../resources/js/ui/myChallenges.js');

const ANA = { vout_id: 'ana', username: 'ana_99' };
const row = (over) => ({ id: 1, name: null, account: false, guest: 1, host: false, me: true, points: 500, ...over });

beforeEach(() => {
    Object.assign(server, { asked: [], refresh: 200, offline: false, entries: [row()], here: null, items: undefined });
});

test('sin cuenta: el nombre va con la carrera, y cambiarlo llega a los retos ya jugados', async () => {
    assert.equal(myChallenges.setName('Leo').name, 'Leo');
    await new Promise(setImmediate);
    assert.deepEqual(asked(), [], 'sin ningún reto todavía no hay a quién decírselo');
    assert.equal((await myChallenges.submit('reto', HASH, RUN)).ok, true);
    assert.deepEqual(asked(), ['POST /reto/runs (Leo)']);
    await myChallenges.open('reto');
    assert.deepEqual(asked(), ['GET /reto'], 'ya lo sabe');

    const { name, sent } = myChallenges.setName('Leonor');
    assert.equal(name, 'Leonor');
    await sent;
    assert.deepEqual(asked(), ['PUT /name (Leonor)']);

    // Sin red se queda pendiente y se manda al volver.
    server.offline = true;
    await myChallenges.setName('Leo').sent;
    server.offline = false;
    await myChallenges.open('reto');
    assert.deepEqual(asked(), ['PUT /name (Leo)', 'GET /reto']);
    await myChallenges.setName('').sent;
    assert.deepEqual(asked(), ['PUT /name (null)'], 'también se lo puede quitar');
    await myChallenges.setName('Leo').sent;
});

test('entrar, salir y que la sesión se acabe: cada carrera, a nombre de quien la hizo', async () => {
    server.asked = [];
    // Se va a iniciar sesión desde el reto. Al volver, lo que jugó pasa a su cuenta sin preguntar.
    myChallenges.offer('reto');
    server.session = ANA;
    await client.init();
    assert.equal(myChallenges.who(), 'ana');
    await myChallenges.open('reto');
    assert.deepEqual(asked(), ['POST /reto/claim con cuenta']);
    await myChallenges.open('reto');
    assert.deepEqual(asked(), ['GET /reto con cuenta'], 'una sola vez');
    server.entries = [row({ id: 2, name: 'ana_99', account: true, guest: null })];

    await myChallenges.submit('reto', HASH, RUN);
    assert.deepEqual(asked(), ['POST /reto/runs con cuenta'], 'con cuenta no va el nombre de invitado');
    assert.equal(myChallenges.accountIn('reto'), null);
    await myChallenges.setName('Leo B').sent;
    assert.deepEqual(asked(), [], 'con cuenta no se cambia el nombre de nadie');

    // «No era yo»: desde aquí va sola con su cuenta en ese reto, y el de Leo no sale como suyo.
    myChallenges.disown('reto');
    await myChallenges.open('reto');
    assert.deepEqual(asked(), ['GET /reto con cuenta sin clave']);
    server.items = [{ code: 'reto', rank: 1, total: 2, me: row() }, { code: 'dos', rank: 1, total: 2, me: row() }];
    assert.deepEqual((await myChallenges.mine()).data.items.map((i) => i.code), ['dos']);
    asked();

    // Sin red: espera, sin cambiar de dueño.
    server.offline = true;
    const lost = await myChallenges.submit('dos', HASH, RUN);
    assert.deepEqual([lost.ok, lost.retry, lost.signedOut], [false, true, undefined]);
    server.offline = false;

    // Vout no contesta (503): tampoco es el fin de la sesión.
    client._forceExpireToken();
    server.refresh = 503;
    const later = await myChallenges.submit('dos', HASH, { ...RUN, points: 600 });
    assert.deepEqual([later.signedOut, myChallenges.who()], [undefined, 'ana']);

    // Ahora sí se acaba, justo al mandarla: no se apunta como de un invitado.
    server.refresh = 401;
    const over = await myChallenges.submit('dos', HASH, { ...RUN, points: 700 });
    assert.deepEqual([over.signedOut, over.retry, myChallenges.who()], [true, true, null]);
    asked();
    await myChallenges.open('reto');
    assert.deepEqual(asked(), ['PUT /name (Leo B)', 'GET /reto'], 'la de Ana no sale a nombre de Leo');
    assert.equal(myChallenges.accountIn('reto'), 'ana_99', 'y se sabe quién jugó aquí con su cuenta');
    assert.equal(myChallenges.accountsAway, true);

    // Una que empezó Ana y acaba cuando ya no está: ni se intenta.
    const hers = await myChallenges.submit('tres', HASH, RUN, 'ana');
    assert.deepEqual([hers.signedOut, asked()], [true, []]);

    const saved = JSON.parse(store.get('daino:challenges:2'));
    assert.deepEqual(Object.entries(saved.unsent).map(([k, u]) => [k, u.run.points]), [['ana/dos', 700], ['ana/tres', 500]], 'las de Ana la esperan');
});
