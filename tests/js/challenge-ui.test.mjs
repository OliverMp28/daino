// Retar a un amigo (T20), por fuera: qué se dice en cada momento, contra quién toca correr,
// qué se guarda en el navegador y qué pasa cuando la red falla, el reto se cierra o dos
// respuestas llegan cambiadas. La cinta y el fantasma, en friend-challenge.test.mjs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
    asStranger, challengeNews, challengeView, cleanName, entryName, fallenOf, improves, inSentence, itemView, pickRival, renamed, resultView, rowView,
    shareText, whoView, withRun,
} from '../../resources/js/ui/challengeModel.js';
import { createChallengeRun } from '../../resources/js/ui/challengeRun.js';
import { MENU, parsePath, placeChain, placeKey, placeOfKey, placeTitle, routePath } from '../../resources/js/ui/routeModel.js';
import { RUN_ACTION, keyAction, runPanelView } from '../../resources/js/ui/runPanelModel.js';
import { encodeTape } from '../../resources/js/game/systems/tape.js';
import { createLocalRuns, MAX_RUNS } from '../../resources/js/storage/localRuns.js';
import { createLocalChallenges } from '../../resources/js/storage/localChallenges.js';

const HASH = 'a'.repeat(64);
const LEVEL = { id: 7, title: 'One Day', chart_hash: HASH, difficulty: 3 };

const entry = (id, points, over = {}) => ({
    id, name: `P${id}`, account: true, guest: null, host: false, me: false, points, percentage: 60, reached_ms: 60_000, skin: 'classic', outfit: null, set_at: '1', ...over,
});
const challenge = (entries, over = {}) => ({ code: 'k7m2xw9q4hbt', state: 'open', level: LEVEL, entries, days_left: 30, ...over });

/** Una cinta que suma esos puntos (de cien en cien). */
const tapeWorth = (points) => encodeTape({ t0: 0, steps: 100, events: [], ledger: new Uint8Array(200).fill(0).fill(1, 0, points / 100) });

// --------------------------- Qué se dice ---------------------------

test('cada quien sale con su nombre; sin él, por lo que es en ese reto, nunca como «un amigo»', () => {
    assert.equal(entryName(entry(1, 0, { name: 'Frank' })), 'Frank');
    assert.equal(entryName(entry(1, 0, { name: null, host: true })), 'Quien te reta');
    assert.equal(`¡Pasas a ${inSentence(entry(1, 0, { name: null, host: true }))}!`, '¡Pasas a quien te reta!');
    assert.equal(entryName(entry(1, 0, { name: null, guest: 2 })), 'Invitado 2');
    assert.equal(rowView(entry(1, 0, { name: null, guest: 2, me: true }), 1).name, 'Tú');
    const named = rowView(entry(1, 0, { name: 'Ana', me: true }), 1);
    assert.deepEqual([named.name, named.me], ['Ana', true], 'con nombre propio, el nombre y la etiqueta «Tú»');
});

test('un nombre se limpia igual aquí que en el servidor', () => {
    const cases = JSON.parse(readFileSync(new URL('../fixtures/guest-names.json', import.meta.url), 'utf8'));
    for (const [typed, name] of cases) assert.equal(cleanName(typed), name, JSON.stringify(typed));
    for (const [, name] of cases) if (name !== null) assert.equal(cleanName(name), name, 'limpiar dos veces no cambia nada');
    assert.equal(cleanName(null), null);
    assert.equal(cleanName('José'), 'José', 'la tilde suelta del móvil y la letra entera son el mismo nombre');
});

test('siempre se dice con qué nombre se juega, y qué pasa si no se pone ninguno', () => {
    const frank = entry(1, 5000, { name: 'Frank', host: true });
    const nobody = { username: null, guestName: null, accountHere: null };
    const mine = (over) => entry(3, 100, { me: true, account: false, name: null, guest: 2, ...over });

    let v = whoView(challenge([frank, entry(2, 10, { name: null, account: false, guest: 1 })]), nobody);
    assert.deepEqual([v.as, v.hint], [null, 'Si no lo pones, saldrás como «Invitado 2».']);
    v = whoView(challenge([frank, mine()]), nobody);
    assert.equal(v.hint, 'Ahora sales como «Invitado 2».');
    v = whoView(challenge([mine({ host: true, guest: null })]), nobody);
    assert.match(v.hint, /solo ven que les han retado/);

    // Con el nombre puesto. Si ya había alguien que se llama igual, el de la tabla lleva número.
    assert.deepEqual([whoView(challenge([frank]), { ...nobody, guestName: 'Leo' }).as, whoView(challenge([frank]), { ...nobody, guestName: 'Leo' }).how], ['Leo', 'sin cuenta']);
    assert.equal(whoView(challenge([frank, mine({ name: 'Leo 2' })]), { ...nobody, guestName: 'Leo' }).as, 'Leo 2');

    // Con cuenta, manda la cuenta; si aquí se jugó sin ella, se pregunta.
    const signed = { username: 'ana_99', guestName: 'Ana', accountHere: null };
    v = whoView(challenge([frank]), signed);
    assert.deepEqual([v.as, v.how, v.question], ['ana_99', 'con tu cuenta', null]);
    assert.equal(whoView(challenge([frank, mine({ name: 'Ana' })], { here: 3 }), signed).question, 'Aquí también se jugó sin cuenta, como «Ana». ¿Eras tú?');
    assert.equal(whoView(challenge([frank, mine()], { here: 3 }), signed).question, 'Aquí también se jugó sin cuenta. ¿Eras tú?');

    // La sesión se acabó: su carrera sigue en la tabla, y se le dice cómo volver a ella.
    assert.equal(whoView(challenge([frank]), { ...nobody, accountHere: 'Frank' }).back, 'Frank');
    assert.equal(whoView(challenge([frank, mine()]), { ...nobody, accountHere: 'Frank' }).back, null, 'ya juega aparte');

    const c = challenge([frank, mine()], { here: 3 });
    assert.equal(renamed(c, 'Leo').entries[1].name, 'Leo');
    assert.equal(renamed(challenge([entry(1, 1, { me: true })]), 'Leo').entries[0].name, 'P1', 'el de una cuenta no se cambia');
    assert.deepEqual([asStranger(c).entries.some((e) => e.me), asStranger(c).here], [false, null]);
});

test('se corre contra quien reta; después, contra quien se tiene delante; en cabeza, contra uno mismo', () => {
    const host = entry(1, 5000, { host: true });
    const other = entry(2, 9000);
    assert.equal(pickRival(challenge([other, host])).id, 1, 'la primera vez, quien reta, aunque no vaya en cabeza');
    assert.equal(pickRival(challenge([other, host, entry(3, 100, { me: true })])).id, 1);
    assert.equal(pickRival(challenge([other, entry(3, 6000, { me: true }), host])).id, 2);
    assert.equal(pickRival(challenge([entry(3, 9500, { me: true }), other, host])).id, 3);
    assert.equal(pickRival(challenge([other])).id, 2, 'quien retaba se fue: contra quien haya');
    assert.equal(pickRival(challenge([])), null);
});

test('la pantalla de un reto dice qué hay que hacer, en cada caso', () => {
    const frank = entry(1, 5000, { name: 'Frank', host: true });
    const guestHost = entry(1, 5000, { name: null, host: true });
    const me = (points, over = {}) => entry(9, points, { me: true, ...over });
    const say = (c) => { const v = challengeView(c); return [v.heading, v.line, v.play]; };

    assert.deepEqual(say(challenge([frank])), ['Frank te reta', 'Hay que superar 5000 puntos.', 'Aceptar reto']);
    assert.deepEqual(say(challenge([guestHost])), ['Te han retado', 'Hay que superar 5000 puntos.', 'Aceptar reto']);
    assert.deepEqual(say(challenge([entry(2, 8000, { name: null, guest: 1 }), guestHost])),
        ['Te han retado', 'Quien te reta hizo 5000 puntos. Ahora va en cabeza Invitado 1, con 8000.', 'Aceptar reto']);
    assert.deepEqual(say(challenge([guestHost, me(4999)])),
        ['El reto', 'Vas 2.º de 2. Quien te reta va delante, a 1 punto.', 'Revancha']);
    assert.deepEqual(say(challenge([me(5000), frank])),
        ['Reto de Frank', 'Vas en cabeza. Te sigue Frank, con los mismos puntos.', 'Jugar otra vez']);
    assert.deepEqual(say(challenge([me(5000, { host: true })])),
        ['Tu reto', 'Todavía no lo ha jugado nadie más. ¡Mándalo!', 'Jugar otra vez']);

    const changed = challengeView(challenge([frank], { state: 'changed' }));
    assert.equal(changed.playable, false);
    assert.match(changed.line, /ha cambiado/);
    assert.equal(challengeView(challenge([frank])).expires, null);
    assert.equal(challengeView(challenge([frank], { days_left: 1 })).expires, 'Caduca en 1 día si nadie lo juega.');
});

test('lo que se manda con el enlace invita a ganarle a quien va en cabeza', () => {
    const me = entry(1, 5000, { me: true, host: true });
    assert.equal(shareText(challenge([me])), 'Te reto en «One Day»: he hecho 5000 puntos. ¿Me ganas?');
    assert.equal(shareText(challenge([entry(2, 7000), me])), 'Reto de Daino en «One Day»: hay que superar 7000 puntos.');
    assert.equal(shareText(challenge([{ ...me, host: false }, entry(2, 10, { host: true })])), 'He hecho 5000 puntos en «One Day» y voy en cabeza. ¿Quién me gana?');
});

test('al acabar, el panel dice cómo ha quedado y contra quién se corre después', () => {
    const frank = entry(1, 5000, { name: 'Frank', host: true });
    const ana = entry(2, 9000, { name: 'Ana' });
    const run = (points, percentage = 70) => ({ points, percentage, reached_ms: 70_000, skin: 'gold', outfit: null });
    const end = (c, points, rival) => {
        const after = withRun(c, run(points));
        return resultView({ before: c, after, rival, run: run(points), next: pickRival(after) });
    };
    const first = challenge([ana, frank]);
    let v = end(first, 6000, frank);
    assert.deepEqual([v.title, v.text, v.won, v.passed], ['¡Pasas a Frank!', 'Le sacas 1000 puntos. Vas 2.º de 3. Ahora, a por Ana.', true, true]);
    v = end(first, 4000, frank);
    assert.deepEqual([v.title, v.text, v.won], ['Frank sigue delante', 'Te han faltado 1000 puntos. Vas 3.º de 3.', false]);
    v = end(first, 5000, frank);
    assert.match(v.text, /^Habéis hecho los mismos puntos\./);
    v = end(first, 9500, frank);
    assert.equal(v.text, 'Le sacas 4500 puntos. Vas en cabeza de 3. Ahora, contra tu mejor carrera.');

    // Ya le ganaba: no se le «pasa» otra vez.
    const mine = challenge([ana, entry(3, 6000, { me: true, name: null, guest: 1 }), frank]);
    v = end(mine, 5500, frank);
    assert.deepEqual([v.title, v.passed], ['Le ganas a Frank', false]);

    // Contra uno mismo.
    const top = challenge([entry(3, 9500, { me: true }), ana]);
    v = end(top, 9900, top.entries[0]);
    assert.deepEqual([v.title, v.text], ['¡Te superas!', '400 puntos más que en tu mejor carrera. Vas en cabeza de 2.']);
    // La primera vez que se entra en la tabla aún no se sabe qué número se le dará a la carrera.
    assert.ok(!end(challenge([{ ...top.entries[0], id: 0 }, ana]), 9000, entry(77, 9500, { me: true })).text.includes('Ahora'));
    v = end(top, 9000, top.entries[0]);
    assert.deepEqual([v.title, v.won], ['Tu mejor carrera sigue en pie', false]);

    // Sin un solo punto no se entra en la tabla: no se inventa un puesto.
    v = resultView({ before: first, after: first, rival: frank, run: run(0, 2) });
    assert.equal(v.text, 'Te han faltado 5000 puntos.');
});

test('una carrera entra en la tabla en su sitio, y solo si mejora la que había', () => {
    const c = challenge([entry(2, 9000), entry(1, 5000, { host: true })]);
    const run = { points: 5000, percentage: 50, reached_ms: 60_000, skin: 'beat', outfit: null };
    const after = withRun(c, run);
    assert.deepEqual(after.entries.map((e) => e.id), [2, 1, 0], 'a igualdad, delante quien lo hizo antes');
    assert.equal(after.entries[2].guest, 1);
    assert.equal(c.entries.length, 2, 'el de antes no se toca');
    assert.equal(improves(after, { ...run, points: 4000 }), false);
    assert.equal(withRun(after, { ...run, points: 4000 }), after);
    assert.equal(improves(after, { ...run, reached_ms: 61_000 }), true, 'los mismos puntos llegando más lejos');
    assert.equal(withRun(after, { ...run, points: 9001 }).entries[0].me, true);
    assert.equal(withRun(c, run, { name: 'Leo', account: false }).entries[2].name, 'Leo');
});

test('al pasar por donde cayó alguien: ni el rival, ni quien llegó al final, ni uno mismo', () => {
    const c = challenge([entry(1, 900, { percentage: 100 }), entry(2, 800, { reached_ms: 90_000 }), entry(3, 700, { reached_ms: 30_000 }), entry(4, 600, { me: true })]);
    assert.deepEqual(fallenOf(c, 2), [{ name: 'P3', t: 30 }]);
    assert.deepEqual(fallenOf(c, null).map((f) => f.name), ['P2', 'P3']);
});

test('«Retos»: cómo va cada uno y qué hay de nuevo', () => {
    const me = entry(1, 5000, { me: true, host: true });
    const item = (over) => ({ code: 'a', state: 'open', level: LEVEL, total: 2, rank: 1, me, next: entry(2, 4000), host: 'P1', days_left: 20, ...over });
    assert.deepEqual([itemView(item()).place, itemView(item()).line], ['1.º de 2', 'Te sigue P2, a 1000 puntos']);
    assert.equal(itemView(item({ total: 1, next: null })).line, 'Nadie lo ha jugado todavía');
    assert.equal(itemView(item({ rank: 2, next: entry(2, 5100, { name: null, guest: 3 }) })).line, 'Invitado 3 va delante, a 100 puntos');

    const joinedMe = entry(1, 5000, { me: true });
    assert.deepEqual([item(), item({ me: joinedMe, host: 'Frank' }), item({ me: joinedMe, host: null })].map((i) => itemView(i).by), ['Tu reto', 'Reto de Frank', 'Te han retado']);

    const seen = { a: { rank: 1, total: 1 }, b: { rank: 1, total: 2 } };
    assert.deepEqual(challengeNews([item(), item({ code: 'b' })], seen), { codes: ['a'], text: 'P2 ha jugado tu reto de «One Day», y sigues por delante.' });
    assert.equal(challengeNews([item({ total: 3, me: joinedMe })], { a: { rank: 1, total: 2 } }).text, 'Alguien ha jugado el reto de «One Day», y sigues por delante.');
    assert.deepEqual(challengeNews([item({ code: 'b', rank: 2, next: entry(2, 1, { name: 'Ana' }) })], seen), { codes: ['b'], text: 'Ana te ha pasado en «One Day».' });
    assert.deepEqual(challengeNews([item({ code: 'nuevo' })], seen), { codes: [], text: null }, 'uno que este navegador no conocía no es una noticia');
});

// --------------------------- Jugarlo ---------------------------

/** Un servidor de mentira: contesta cuando se le dice. */
function fakeApi({ tapes = {}, submit = null, open = null } = {}) {
    const calls = [];
    return {
        calls,
        person: null,
        name: null,
        who() { return this.person; },
        get me() { return { name: this.name, account: this.person !== null }; },
        setName(text) { this.name = cleanName(text); return { name: this.name, sent: Promise.resolve() }; },
        tape: async (code, e) => { calls.push(['tape', e.id]); return tapes[e.id] ?? null; },
        open: async (code) => { calls.push(['open', code]); return open?.() ?? { ok: false, retry: true, gone: false, message: 'sin red' }; },
        submit: (code, hash, run, by) => { calls.push(by === null ? ['submit', hash, run.points] : ['submit', hash, run.points, by]); return submit?.(run) ?? Promise.resolve({ ok: false, retry: true, gone: false, message: 'sin red' }); },
    };
}
const noRuns = { get: () => null };
const run = (points, over = {}) => ({ points, percentage: 50, reached_ms: 50_000, tape: tapeWorth(points), skin: 'classic', outfit: null, ...over });
const settle = () => new Promise((resolve) => { setImmediate(resolve); });

test('jugar un reto: primero contra quien reta, y al pasarle, contra el siguiente', async () => {
    const said = [];
    const host = entry(1, 5000, { name: 'Frank', host: true });
    const ana = entry(2, 9000, { name: 'Ana', outfit: 'cap', percentage: 100 });
    const api = fakeApi({
        tapes: { 1: tapeWorth(5000), 2: tapeWorth(9000) },
        submit: async (r) => ({ ok: true, data: challenge([ana, entry(3, r.points, { me: true, name: null, guest: 1 }), host]) }),
    });
    const c = createChallengeRun({ data: challenge([ana, host]), api, runs: noRuns, say: (t) => said.push(t) });
    await c.ready();
    let start = c.start();
    assert.deepEqual([start.rival.name, start.rival.won, start.rival.fellText], ['Frank', false, 'Pasas a Frank']);
    assert.deepEqual(start.fallen, [], 'Ana llegó al final');

    // Muere sin un punto: no se manda nada y se repite contra él.
    let v = c.finish(run(0, { percentage: 3 }));
    assert.equal(v.won, false);
    await settle();
    assert.equal(c.start().rival.name, 'Frank');

    v = c.finish(run(6000));
    assert.equal(v.title, '¡Pasas a Frank!');
    assert.equal(c.data.entries[1].me, true, 'la tabla no espera al servidor');
    await settle();
    start = c.start();
    assert.deepEqual([start.rival.name, start.rival.won, start.rival.outfit], ['Ana', true, 'cap']);
    assert.deepEqual(start.fallen, [{ name: 'Frank', t: 60 }]);
    assert.deepEqual(api.calls.filter((x) => x[0] === 'submit'), [['submit', HASH, 6000]]);
    assert.deepEqual(said, []);
    c.finish(run(5000));
    await settle();
    assert.equal(api.calls.filter((x) => x[0] === 'submit').length, 1, 'una peor no se manda');
});

test('elegido a mano, se corre contra él hasta ganarle', async () => {
    const api = fakeApi({ tapes: { 1: tapeWorth(5000), 2: tapeWorth(9000) }, submit: async () => ({ ok: false, retry: true }) });
    const c = createChallengeRun({ data: challenge([entry(2, 9000), entry(1, 5000, { host: true })]), rivalId: 2, api, runs: noRuns, say: () => {} });
    await c.ready();
    assert.equal(c.start().rival.name, 'P2');
    c.finish(run(6000));
    await settle();
    assert.equal(c.start().rival.name, 'P2');
    c.finish(run(9500));
    await settle();
    assert.equal(c.start().rival, null, 'ahora va contra sí mismo, y su cinta no está aquí');
});

test('la propia no se pide al servidor: vale la guardada aquí, también sin red', async () => {
    const mine = entry(3, 9500, { me: true });
    const api = fakeApi();
    const runs = { get: (id, hash) => (id === LEVEL.id && hash === HASH ? { points: 9500, tape: tapeWorth(9500) } : null) };
    const c = createChallengeRun({ data: challenge([mine, entry(1, 5000, { host: true })]), api, runs, say: () => {} });
    await c.ready();
    assert.equal(c.start().rival.name, 'Tu mejor');
    assert.deepEqual(api.calls, []);
});

test('el rival ha mejorado desde que se miró la tabla: se corre contra la carrera de ahora', async () => {
    const now = entry(1, 7000, { host: true, set_at: '2' });
    const api = fakeApi({ tapes: { 1: tapeWorth(7000) }, open: () => ({ ok: true, data: challenge([now]) }) });
    const c = createChallengeRun({ data: challenge([entry(1, 5000, { host: true })]), api, runs: noRuns, say: () => {} });
    await c.ready();
    c.start();
    assert.equal(c.finish(run(6000)).title, 'P1 sigue delante', 'no se le dice que ha ganado a una marca que ya no es');
});

test('sin la carrera del rival se juega igual, y se dice', async () => {
    const said = [];
    const c = createChallengeRun({ data: challenge([entry(1, 5000, { name: null, host: true })]), api: fakeApi(), runs: noRuns, say: (t) => said.push(t) });
    await c.ready();
    assert.deepEqual(said, ['No se ha podido traer la carrera de quien te reta: esta la corres sin verla.']);
    const start = c.start();
    assert.equal(start.rival, null);
    assert.deepEqual(start.fallen, [{ name: 'quien te reta', t: 60 }], 'donde cayó sí se sabe');
    assert.equal(c.finish(run(6000)).title, '¡Pasas a quien te reta!');
});

test('ponerse el nombre al acabar: sale ya en la tabla, y en las carreras que vengan', async () => {
    const api = fakeApi({ tapes: { 1: tapeWorth(5000) } });
    const c = createChallengeRun({ data: challenge([entry(1, 5000, { host: true })]), api, runs: noRuns, say: () => {} });
    await c.ready();
    c.start();
    c.finish(run(1000));
    assert.equal(c.data.entries[1].name, null);
    assert.equal(c.rename('  Leo 🔥 '), 'Leo');
    assert.equal(c.data.entries[1].name, 'Leo');
});

test('si la sesión se acaba en plena carrera, es de quien la empezó, y desde ahí juega otra persona', async () => {
    const said = [];
    const host = entry(1, 5000, { host: true });
    const mine = entry(3, 6000, { me: true, name: 'ana_99' });
    let answer = { ok: false, retry: true, signedOut: true, gone: false, message: '' };
    const api = fakeApi({ tapes: { 1: tapeWorth(5000), 3: tapeWorth(6000) }, submit: async () => answer, open: () => ({ ok: true, data: challenge([{ ...mine, me: false }, host]) }) });
    api.person = 'cuenta-de-ana';
    const c = createChallengeRun({ data: challenge([mine, host]), api, runs: noRuns, say: (t) => said.push(t) });
    await c.ready();
    c.start();
    api.person = null;
    c.finish(run(7000));
    assert.equal(c.data.entries.some((e) => e.me), false, 'desde ya, sin esperar a que conteste nadie');
    await settle();
    assert.deepEqual(api.calls.filter((x) => x[0] === 'submit'), [['submit', HASH, 7000, 'cuenta-de-ana']]);
    assert.deepEqual(said.length, 1);
    assert.match(said[0], /Tu carrera está guardada aquí/);
    assert.equal(c.data.entries.some((e) => e.me), false, 'ya no es la suya');

    // El siguiente intento lo hace quien juega sin cuenta: contra quien reta, y a su nombre.
    answer = { ok: true, data: challenge([mine, host]) };
    assert.notEqual(c.start().rival.name, 'Tu mejor');
    c.finish(run(1000));
    await settle();
    assert.deepEqual(api.calls.filter((x) => x[0] === 'submit').at(-1), ['submit', HASH, 1000]);
});

test('sin red al mandarla se avisa una vez y se sigue jugando; con el reto cerrado, ya no se manda más', async () => {
    const said = [];
    let answer = { ok: false, retry: true, gone: false, message: '' };
    const api = fakeApi({ tapes: { 1: tapeWorth(5000) }, submit: async () => answer });
    const make = () => createChallengeRun({ data: challenge([entry(1, 5000, { host: true })]), api, runs: noRuns, say: (t) => said.push(t) });
    let c = make();
    await c.ready();
    for (const points of [1000, 2000, 3000]) {
        c.start();
        c.finish(run(points));
        await settle();
    }
    assert.equal(said.length, 1);
    assert.match(said[0], /No hay conexión/);
    assert.equal(api.calls.filter((x) => x[0] === 'submit').length, 3);

    said.length = 0;
    api.calls.length = 0;
    answer = { ok: false, retry: false, gone: true, message: 'Este reto ya no existe.' };
    c = make();
    await c.ready();
    for (const points of [1000, 2000]) {
        c.start();
        c.finish(run(points));
        await settle();
    }
    assert.deepEqual(said, ['Este reto ya no existe.']);
    assert.equal(api.calls.filter((x) => x[0] === 'submit').length, 1);
});

test('dos carreras seguidas: la respuesta de la primera no pisa a la segunda', async () => {
    const pending = [];
    const api = fakeApi({ tapes: { 1: tapeWorth(9000) }, submit: () => new Promise((resolve) => { pending.push(resolve); }) });
    const c = createChallengeRun({ data: challenge([entry(1, 9000, { host: true })]), api, runs: noRuns, say: () => {} });
    await c.ready();
    c.start();
    c.finish(run(1000));
    c.start();
    c.finish(run(2000));
    const answer = (points) => ({ ok: true, data: challenge([entry(1, 9000, { host: true }), entry(2, points, { me: true })]) });
    pending[1](answer(2000));
    await settle();
    pending[0](answer(1000));
    await settle();
    assert.equal(c.data.entries.find((e) => e.me).points, 2000);
});

test('una carrera que no cabe en una cinta no entra en la tabla', async () => {
    const api = fakeApi({ tapes: { 1: tapeWorth(5000) } });
    const c = createChallengeRun({ data: challenge([entry(1, 5000, { host: true })]), api, runs: noRuns, say: () => {} });
    await c.ready();
    c.start();
    c.finish(run(8000, { tape: null }));
    assert.equal(c.data.entries.length, 1);
    assert.equal(api.calls.some((x) => x[0] === 'submit'), false);
});

// --------------------------- Lo que se guarda aquí ---------------------------

function fakeStorage(max = Infinity) {
    const map = new Map();
    return {
        getItem: (k) => map.get(k) ?? null,
        setItem: (k, v) => {
            if (String(v).length > max) throw new Error('QuotaExceededError');
            map.set(k, String(v));
        },
        map,
    };
}

test('la mejor carrera de cada nivel: de quien la hizo, y solo mientras el nivel no cambie', () => {
    let who = null;
    let t = 0;
    const storage = fakeStorage();
    const make = () => createLocalRuns({ storage, now: () => ++t, who: () => who });
    const runs = make();
    const save = (points, hash = HASH, reached_ms = 1000) => runs.record(7, { hash, points, percentage: 10, reached_ms, tape: 'AA', skin: 'classic', outfit: null });
    save(500);
    save(300);
    assert.equal(make().get(7, HASH).points, 500);
    save(500, HASH, 2000);
    assert.equal(runs.get(7, HASH).reached_ms, 2000);
    assert.equal(runs.get(7, 'b'.repeat(64)), null, 'el nivel ha cambiado');
    save(10, 'b'.repeat(64));
    assert.equal(runs.get(7, 'b'.repeat(64)).points, 10, 'una peor en el nivel nuevo sí vale');

    who = 'ana';
    assert.equal(runs.get(7, 'b'.repeat(64)), null, 'la de otra persona no');
    for (let id = 100; id < 100 + MAX_RUNS + 5; id++) runs.record(id, { hash: HASH, points: 1, percentage: 1, reached_ms: 1, tape: 'AA' });
    assert.equal(runs.get(100, HASH), null, 'se olvida lo más viejo');
    assert.equal(runs.get(100 + MAX_RUNS + 4, HASH).points, 1);
});

test('sin sitio en el navegador se queda con lo último, y sin almacenamiento vale para esta visita', () => {
    const small = createLocalRuns({ storage: fakeStorage(1200), now: (() => { let t = 0; return () => ++t; })() });
    for (let id = 1; id <= 12; id++) small.record(id, { hash: HASH, points: id, percentage: 1, reached_ms: 1, tape: 'A'.repeat(100) });
    assert.equal(small.get(12, HASH).points, 12);
    const none = createLocalRuns({ storage: null });
    none.record(1, { hash: HASH, points: 5, percentage: 1, reached_ms: 1, tape: 'AA' });
    assert.equal(none.get(1, HASH).points, 5);
});

test('quien reta sin cuenta y entra con la suya se lleva su carrera, y nadie más ni más tarde', () => {
    let who = null;
    let t = 0;
    const runs = createLocalRuns({ storage: fakeStorage(), now: () => t, who: () => who });
    runs.record(7, { hash: HASH, points: 900, percentage: 10, reached_ms: 1, tape: 'AA' });
    who = 'ana';
    assert.equal(runs.get(7, HASH), null, 'sin haberla ofrecido, no');
    who = null;
    runs.offer(7);
    who = 'ana';
    assert.equal(runs.get(7, HASH).points, 900);
    runs.record(7, { hash: HASH, points: 1000, percentage: 10, reached_ms: 1, tape: 'BB' });
    assert.equal(runs.get(7, HASH).points, 1000, 'si la suya es mejor, la suya');
    t = 2 * 60 * 60_000;
    who = 'otra';
    assert.equal(runs.get(7, HASH), null);
});

test('la clave del navegador es siempre la misma; lo que no llegó espera a su dueño y se queda la mejor', () => {
    const storage = fakeStorage();
    let who = null;
    const make = () => createLocalChallenges({ storage, who: () => who });
    const a = make();
    assert.match(a.key(), /^[0-9a-f]{32}$/);
    assert.equal(make().key(), a.key());
    assert.equal(a.any, false);

    // Aceptó su primer reto y se quedó sin red al acabar: aún no está en él, pero hay algo que mandar.
    a.keep('otro', HASH, { points: 100 });
    assert.equal(a.any, true);
    a.forget('otro');

    a.look('uno', { rank: 1, total: 2 });
    assert.deepEqual(make().seen, { uno: { rank: 1, total: 2 } });
    a.keep('uno', HASH, { points: 500 });
    a.keep('uno', HASH, { points: 300 });
    assert.equal(make().unsent()[0][1].run.points, 500);
    who = 'ana';
    assert.deepEqual(a.unsent(), [], 'la dejó otra persona: no se manda a su nombre');
    who = null;
    a.sent('uno', { points: 400 });
    assert.equal(a.unsent().length, 1, 'llegó otra peor: la buena sigue pendiente');
    a.sent('uno', { points: 500 });
    assert.deepEqual(a.unsent(), []);
    a.forget('uno');
    assert.equal(a.any, false);

    storage.setItem('daino:challenges:2', '{roto');
    storage.setItem('daino:guest_key', 'no vale');
    assert.match(make().key(), /^[0-9a-f]{32}$/);
    assert.deepEqual(make().seen, {});
});

test('con cuenta y sin ella en el mismo navegador: cada quien, lo suyo', () => {
    const storage = fakeStorage();
    let who = null;
    let t = 0;
    const local = createLocalChallenges({ storage, who: () => who, now: () => t });

    // Sin cuenta: se pone un nombre, y falta decírselo al servidor.
    assert.deepEqual([local.name, local.nameWaits], [null, false]);
    local.setName('Leo');
    assert.deepEqual([local.name, local.nameWaits], ['Leo', true]);
    local.nameArrived('otro');
    assert.equal(local.nameWaits, true, 'llegó uno viejo');
    local.nameArrived('Leo');
    assert.equal(local.nameWaits, false);
    local.look('reto', { rank: 1, total: 2 });
    local.keep('reto', HASH, { points: 100 });

    // Entra Ana: ni ve lo de Leo como suyo, ni lo pisa.
    who = 'ana';
    assert.deepEqual([local.any, local.seen, local.unsent()], [false, {}, []]);
    local.look('reto', { rank: 4, total: 5 });
    local.joined('reto', 'ana_99');
    local.keep('reto', HASH, { points: 50 });
    assert.equal(local.accountIn('reto'), null, 'está ella');
    assert.equal(local.accountsAway, false);

    who = null;
    assert.deepEqual([local.seen, local.unsent()[0][1].run.points], [{ reto: { rank: 1, total: 2 } }, 100]);
    assert.deepEqual([local.accountIn('reto'), local.accountsAway], ['ana_99', true]);
    // Su carrera se acabó cuando ya no estaba: la espera a ella.
    local.keep('otro', HASH, { points: 70 }, 'ana');
    assert.equal(local.unsent().length, 1);
    who = 'ana';
    assert.deepEqual(local.unsent().map(([code, u]) => [code, u.run.points]).sort(), [['otro', 70], ['reto', 50]]);

    // «No era yo» vale para Ana y para ese reto.
    local.disown('reto');
    assert.deepEqual([local.disowned('reto'), local.disowned('otro')], [true, false]);
    who = 'eva';
    assert.equal(local.disowned('reto'), false);

    // Irse a iniciar sesión desde un reto es decir que lo jugado ahí es de uno: una vez y no mucho después.
    who = null;
    local.offer('reto');
    assert.equal(local.takeOffer('reto'), false, 'no ha entrado');
    who = 'ana';
    assert.equal(local.takeOffer('reto'), true);
    assert.equal(local.takeOffer('reto'), false);
    who = null;
    local.offer('reto');
    who = 'ana';
    t = 2 * 60 * 60_000;
    assert.equal(local.takeOffer('reto'), false, 'horas después ya puede ser otra persona');
});

// --------------------------- Direcciones y panel ---------------------------

test('un reto tiene dirección, y detrás de él está la lista de los míos', () => {
    assert.deepEqual(parsePath('/reto/k7m2xw9q4hbt'), { name: 'challenge', code: 'k7m2xw9q4hbt' });
    assert.deepEqual(parsePath('/reto/K7M2XW9Q4HBT.'), { name: 'challenge', code: 'k7m2xw9q4hbt' }, 'pegado con un punto o en mayúsculas');
    for (const bad of ['/reto', '/reto/', '/reto/...', '/reto/a/b']) assert.equal(parsePath(bad), null, bad);
    assert.deepEqual(parsePath('/niveles/retos'), { name: 'levels', tab: 'challenges' });
    assert.equal(routePath({ name: 'levels', tab: 'challenges' }), '/niveles/retos');

    const place = { route: { name: 'challenge', code: 'k7m2xw9q4hbt', title: 'One Day' }, playing: true };
    assert.deepEqual(placeChain(place), ['/', '/niveles/retos', '/reto/k7m2xw9q4hbt', '/reto/k7m2xw9q4hbt#play']);
    assert.deepEqual(placeOfKey(placeKey(place)), { route: { name: 'challenge', code: 'k7m2xw9q4hbt' }, playing: true });
    assert.equal(placeTitle(place), 'Reto en One Day · Daino');
    assert.equal(placeTitle({ route: MENU, playing: false }), 'Daino');
});

test('panel: «Retar» en un nivel publicado; en un reto, Esc y el botón llevan a su tabla', () => {
    const base = { mode: 'results', kind: 'collision', percentage: 50, points: 100, reachedSec: 10, durationSec: 20, attempt: 1, title: 'x', sections: [] };
    const actions = (over) => runPanelView({ ...base, ...over }).secondary.map((a) => a.action);
    assert.deepEqual(actions({}), [RUN_ACTION.PRACTICE, RUN_ACTION.LEVELS, RUN_ACTION.MENU], 'una canción propia no se puede retar');
    assert.deepEqual(actions({ dare: true }), [RUN_ACTION.PRACTICE, RUN_ACTION.DARE, RUN_ACTION.LEVELS, RUN_ACTION.MENU]);
    assert.deepEqual(actions({ dare: true, inChallenge: true }), [RUN_ACTION.PRACTICE, RUN_ACTION.CHALLENGE, RUN_ACTION.MENU]);
    const view = runPanelView({ ...base, inChallenge: true, practice: true });
    assert.equal(view.exit, RUN_ACTION.CHALLENGE, 'también practicando');
    assert.equal(keyAction('results', { key: 'Escape' }, { exit: view.exit }), RUN_ACTION.CHALLENGE);
    assert.equal(keyAction('results', { key: 'Escape' }), RUN_ACTION.LEVELS);
    // Sin nombre se pide uno, si ya se está en la tabla; y no se piden dos cosas a la vez.
    const versus = { rank: 2, rival: {}, at: 0, fell: true };
    const ask = (over) => { const v = runPanelView({ ...base, inChallenge: true, guest: true, nameless: true, challenge: versus, ...over }); return [v.askName, v.signInHint !== null]; };
    assert.deepEqual(ask({}), [true, false]);
    assert.deepEqual(ask({ nameless: false }), [false, true]);
    assert.deepEqual(ask({ challenge: { ...versus, rank: 0 } }), [false, true], 'sin puntos no está en la tabla');
    assert.deepEqual(ask({ challenge: null, inChallenge: false }), [false, true]);
    const [lesson, reward] = [{ label: 'x', text: 'y' }, { id: 'cap', label: 'Gorra' }];
    assert.deepEqual([ask({ lesson })[0], ask({ reward })[0], ask({ lesson, reward })[0]], [true, true, false], 'con dos cosas que contar, espera');
    assert.deepEqual(runPanelView({ ...base, mode: 'pause', dare: true }).secondary.map((a) => a.action), [RUN_ACTION.RETRY, RUN_ACTION.PRACTICE, RUN_ACTION.LEVELS, RUN_ACTION.MENU], 'en la pausa aún no hay carrera');
});
