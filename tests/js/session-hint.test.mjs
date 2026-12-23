// La página dice quién mira (T10, doc 10): con ella la esquina de la sesión sale
// llena al montar, sin esperar a /api/me/token ni a que Vout renueve el token.
//
// Visto por el user (dic 2026): sin sesión, dos segundos en blanco y luego
// "Iniciar sesión".

import { test } from 'node:test';
import assert from 'node:assert/strict';

const win = new EventTarget();
win.self = win;
win.top = win;                        // pestaña propia
win.location = { href: '' };
globalThis.window = win;

let hint = null;
globalThis.document = {
    querySelector: (s) => (s === 'meta[name="daino:session"]' && hint !== null ? { getAttribute: () => hint } : null),
};

const calls = [];
let answer = null;
globalThis.fetch = async (url) => {
    calls.push(String(url));
    return answer(String(url));
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Un cliente recién cargado con esa pista en la página (el estado es del módulo). */
let loads = 0;
async function clientWith(value) {
    hint = value;
    calls.length = 0;
    return import(`../../resources/js/api/client.js?carga=${++loads}`);
}

test('sin sesión, el servidor ya lo ha dicho: anónimo sin preguntar nada', async () => {
    const client = await clientWith('none');
    let ready = 0;
    win.addEventListener('daino:auth:ready', () => { ready++; }, { once: true });
    const boot = client.init();
    assert.equal(client.isIdentityKnown(), true, 'se sabe en el momento: la esquina no espera');
    await boot;
    assert.equal(ready, 1);
    assert.equal(client.getUser(), null);
    assert.equal(client.expectedUser(), null);
    assert.deepEqual(calls, [], 'ni una petición');
});

test('con sesión, su nombre se enseña mientras llega el token; después, quien diga el servidor', async () => {
    const client = await clientWith(JSON.stringify({ username: 'ana "la" ñu', avatar_url: null }));
    answer = () => json(200, { access_token: 't', expires_in: 3600, csrf_token: 'c', user: { vout_id: 'u-1', username: 'ana', avatar_url: null } });
    const boot = client.init();
    assert.deepEqual(client.expectedUser(), { username: 'ana "la" ñu', avatar_url: null });
    assert.equal(client.getUser(), null, 'enseñarla no es tenerla: sin token no hay identidad');
    assert.equal(client.isAuthenticated(), false);
    await boot;
    assert.equal(client.getUser().vout_id, 'u-1');
    assert.equal(client.expectedUser(), null, 'ya se sabe: no hace falta la de la página');
});

test('si la sesión se acabó, lo que decía la página deja de enseñarse', async () => {
    const client = await clientWith(JSON.stringify({ username: 'ana', avatar_url: null }));
    answer = (url) => (url === '/auth/refresh' ? json(401, { error: 'session_expired' }) : json(401, { error: 'token_expired', must_refresh: true, csrf_token: 'c' }));
    await client.init();
    assert.equal(client.getUser(), null);
    assert.equal(client.expectedUser(), null);
    assert.equal(client.takeSessionLost(), true, 'y se avisa');
});

test('una página que no lo sabe (o que dice algo raro) pregunta como siempre', async () => {
    for (const value of [null, '', '{', '{"username":""}', '[]']) {
        const client = await clientWith(value);
        answer = () => json(401, { error: 'unauthenticated' });
        const boot = client.init();
        assert.equal(client.isIdentityKnown(), false, `pista ${JSON.stringify(value)}`);
        assert.equal(client.expectedUser(), null);
        await boot;
        assert.deepEqual(calls, ['/api/me/token']);
    }
});
