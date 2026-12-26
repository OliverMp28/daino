// Repasa toda la interfaz en muchos tamaños y escalas de pantalla y dice qué texto se sale
// de su caja, se pisa con otro o se corta (T14.4).
//
// Existe porque a la vista no se nota hasta que lo ve otra persona: la letra de celdas ni se
// parte ni encoge, y a 125-175 % de escala (lo normal en un portátil) cada celda se redondea
// hacia arriba, así que un rótulo que cabía justo deja de caber.
//
//   VITE_DEV_SERVER=… en .env, `bun run dev`, y:
//   node scripts/check-ui.mjs                        todo (unos 4 min)
//   node scripts/check-ui.mjs --only panel,hud       solo unas partes
//   node scripts/check-ui.mjs --size 360x640@3t      solo un tamaño (la t: táctil)
//   node scripts/check-ui.mjs --shots <carpeta>      y además, una captura de cada pantalla
//
// Lo que se enseña es la interfaz de verdad con datos incómodos: títulos y nombres largos,
// niveles en todos los estados, paneles con todo a la vez. La sesión es de mentira
// (lib/uiFakes.mjs) y no llega nada al servidor.

import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { openBrowser, sleep } from './lib/browser.mjs';
import { fakeChallenges, fakeSession } from './lib/uiFakes.mjs';
import { uiMisfits } from './lib/uiMisfits.mjs';

const APP = process.env.APP_URL ?? 'http://localhost:8090';
/** Para mirar varios tamaños a la vez, cada proceso con su navegador. */
const FIRST_PORT = Number(process.env.CDP_PORT ?? 9470);

/** Lo que mide la ventana, ya sin las barras del navegador. */
const SIZES = [
    '1920x950', '1280x650', '2560x1300',                   // a escala 100 %
    '1536x730@1.25', '1280x600@1.5', '1097x520@1.75',      // un portátil de 1080p, a la suya
    '844x390@3t', '667x375@2t', '640x360@3t',              // móvil apaisado
    '390x700@3t', '360x640@3t',                            // y en vertical
];

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1]; };
const only = arg('only')?.split(',') ?? null;
const shots = arg('shots');
if (shots) mkdirSync(shots, { recursive: true });
const sizes = (arg('size')?.split(',') ?? SIZES).map((text) => {
    const m = /^(\d+)x(\d+)(?:@([\d.]+))?(t)?$/.exec(text);
    if (m === null) throw new Error(`Tamaño que no entiendo: ${text}`);
    return { text, width: Number(m[1]), height: Number(m[2]), density: Number(m[3] ?? 1), touch: m[4] === 't' };
});

// --------------------------- Lo que se mira ---------------------------

const openMenu = (key) => document.querySelector(`[data-action="${key}"]`).click();
const closeAll = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close());

/** El menú y todo lo que se abre desde él. */
async function menus({ page, look, vite, signedIn }) {
    await look('menú', 'body');
    for (const key of ['dino', 'ranking', 'profile', 'settings', 'upload', 'play']) {
        await page.run(openMenu, key);
        await sleep(500);
        await look(key);
        if (key === 'play' && signedIn) {
            for (const tab of ['mine', 'moderate']) {
                await page.run((id) => document.querySelector(`.daino-catalog__tab[data-tab="${id}"]`).click(), tab);
                await sleep(600);
                await look(`niveles: ${tab}`);
            }
            for (let i = 0; i < 5; i++) {
                await page.run((n) => document.querySelectorAll('.daino-mod__filters button')[n]?.click(), i);
                await sleep(250);
                await look(`moderar: lista ${i + 1}`);
            }
        }
        await page.run(closeAll);
        await sleep(200);
    }
    if (!signedIn) await fourLights({ page, look, vite });
}

/** Lo que cambia según a cuántos de los que llaman se ha contestado (T21.4). */
async function fourLights({ page, look, vite }) {
    const four = ['call-ice', 'call-pirate', 'call-city', 'call-prehistory'];
    for (const [name, finds] of [['uno de cuatro', four.slice(0, 1)], ['los cuatro', four], ['el final visto', [...four, 'together']], ['nadie', []]]) {
        await page.run(async (from, ids) => {
            const { myFinds } = await import(`${from}ui/myDino.js`);
            myFinds.has = (id) => ids.includes(id);
            window.__daino.engine.setCompany(ids.includes('together'));
        }, vite, finds);
        if (finds.length === 0) return;
        await page.run(openMenu, 'play');
        await page.until(() => document.querySelector('.daino-era[data-era="secret"]') !== null, 20000);
        // Solo esa parte: con la lista corrida, el borde de arriba corta una tarjeta por la mitad.
        await page.run(() => document.querySelectorAll('.daino-era:not([data-era="secret"])').forEach((e) => { e.style.display = 'none'; }));
        await sleep(300);
        await look(`niveles: ${name}`);
        await page.run(closeAll);
        await sleep(200);
        await look(`menú: ${name}`);
    }
}

/** La ficha de un nivel, en cada estado, y con sus botones de dos pasos a medias. */
async function details({ page, look, vite, signedIn, base }) {
    for (const id of signedIn ? [901, 902, 903, 904, 905, 906, 907, 908] : [base.id]) {
        await page.run(async (from, levelId) => {
            document.querySelectorAll('dialog[open]').forEach((d) => d.close());
            const { openCatalog } = await import(`${from}ui/catalog.js`);
            openCatalog({ levelId });
        }, vite, id);
        await page.until(() => document.querySelector('.daino-detail') !== null, 20000);
        await sleep(250);
        await look(`ficha ${id}`);
        for (const word of ['borrar', 'nombre']) {
            const there = await page.run((text) => {
                const b = [...document.querySelectorAll('.daino-detail button')].find((x) => x.textContent.toLowerCase().includes(text));
                b?.click();
                return b !== undefined;
            }, word);
            if (there) await look(`ficha ${id}, ${word}`);
        }
    }
    await page.run(closeAll);
    await sleep(200);
}

/** Pausa y resultados, con todo lo que pueden llegar a decir. */
async function panels({ page, look, vite }) {
    const names = await page.run(async (from) => {
        const [{ runPanelView }, { openRunPanel, closeRunPanel }] = await Promise.all([import(`${from}ui/runPanelModel.js`), import(`${from}ui/runPanel.js`)]);
        const run = {
            mode: 'results', kind: 'collision', percentage: 42, points: 123456, reachedSec: 91, durationSec: 216, attempt: 12, checkpointSec: 80,
            previousBest: { points: 99999, percentage: 38 }, title: 'Una canción con un título verdaderamente largo y su artista',
            sections: [{ t: 0, level: 2 }, { t: 60, level: 4 }, { t: 90, level: 5, climax: true }], onBeat: { hits: 212, cleared: 276 },
        };
        const lesson = { label: 'Muro duro', text: 'Demasiado pronto: espera a que sus grietas ardan en blanco y dale justo ahí.' };
        const fossils = { had: 1, found: 3 };
        const versus = { rival: { me: false, skin: 'gold', outfit: 'explorer' }, at: 0.4, fell: true, rank: 12 };
        const all = {
            récord: run,
            lección: { ...run, previousBest: { points: 9, percentage: 80 }, lesson, fossils },
            'lección y ropa': { ...run, lesson, fossils, reward: { id: 'explorer', label: 'Sombrero de explorador' } },
            invitado: { ...run, guest: true, previousBest: null, fossils },
            superado: { ...run, kind: 'win', percentage: 100, guest: true, fossils, reward: { id: 'pirate', label: 'Sombrero pirata' } },
            llamada: { ...run, lesson, fossils, reward: { call: { id: 'city', got: 4, of: 4 } } },
            'reto ganado': { ...run, lesson, fossils, dare: true, inChallenge: true, challenge: { ...versus, won: true, title: '¡Pasas a Usuario_con_nombre_largo!', text: 'Le sacas 123.456 puntos. Vas 12.º de 100. Ahora, a por Otra_persona_con_nombre_largo.' } },
            'reto perdido': { ...run, reward: { call: { id: 'city', got: 4, of: 4 } }, fossils, inChallenge: true, challenge: { ...versus, won: false, title: 'Usuario_con_nombre_largo sigue delante', text: 'Te han faltado 123.456 puntos. Vas 100.º de 100.' } },
            'reto superado': { ...run, kind: 'win', percentage: 100, fossils, inChallenge: true, challenge: { ...versus, won: true, title: '¡Te superas!', text: '1234 puntos más que en tu mejor carrera. Vas en cabeza de 100.' } },
            'reto sin nombre': { ...run, fossils, nameless: true, inChallenge: true, reward: { call: { id: 'city', got: 4, of: 4 } }, challenge: { ...versus, won: false, title: 'Usuario_con_nombre_largo sigue delante', text: 'Te han faltado 123.456 puntos. Vas 100.º de 100.' } },
            final: { ...run, kind: 'win', percentage: 100, guest: true, fossils, ending: { total: 12345, signedIn: false } },
            'los cuatro': { ...run, lesson, fossils, reward: { call: { id: 'prehistory', got: 4, of: 4, first: true } } },
            retar: { ...run, dare: true },
            práctica: { ...run, practice: true },
            'práctica hasta el final': { ...run, practice: true, kind: 'win', percentage: 100 },
            pausa: { ...run, mode: 'pause' },
            'pausa en práctica': { ...run, mode: 'pause', practice: true },
            'girar el móvil': { ...run, rotate: true },
        };
        window.__openPanel = (name) => {
            closeRunPanel();
            openRunPanel(runPanelView(all[name]), { onAction() {}, autoRetry: { checked: true, onChange() {} }, onName: (t) => t, volume: { value: 0.5, onInput() {} } });
        };
        return Object.keys(all);
    }, vite);
    for (const name of names) {
        await page.run((n) => window.__openPanel(n), name);
        await sleep(200);
        await look(`panel: ${name}`);
    }
    await page.run(closeAll);
    await sleep(200);
}

/** Los retos (T20): la lista, uno en cada estado y «Retar», con nombres largos y una tabla llena. */
async function challenges({ page, look, vite, base }) {
    const codes = await page.run(fakeChallenges, base);
    const open = (opts) => page.run(async (from, o) => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const { openCatalog } = await import(`${from}ui/catalog.js`);
        openCatalog(o);
    }, vite, opts);
    await open({ tab: 'challenges' });
    await page.until(() => document.querySelector('.daino-dare__item') !== null, 20000);
    await look('retos');
    for (const code of codes) {
        await open({ challenge: { code } });
        await page.until(() => document.querySelector('.daino-dare__board') !== null, 20000);
        await sleep(200);
        await look(`reto: ${code}`);
        const leaves = await page.run(() => {
            const b = document.querySelector('.daino-dare [data-id="leave"]');
            b?.click();
            return b !== null;
        });
        if (leaves) await look(`reto: ${code}, dejarlo`);
    }
    // Con nombre puesto, cambiándolo, y donde ya jugó alguien con su cuenta.
    for (const [what, code] of [['con nombre', 'segundo'], ['cambiar nombre', 'segundo'], ['de otra sesión', 'retado']]) {
        await page.run(async (from, step) => {
            const { myChallenges } = await import(`${from}ui/myChallenges.js`);
            if (step === 'con nombre') myChallenges.setName('WWWWWWWW WWWWWWW');
            if (step === 'de otra sesión') {
                myChallenges.setName('');
                Object.defineProperty(myChallenges, 'accountIn', { value: () => 'Bartolomeo_Fernandez_99', configurable: true });
            }
        }, vite, what);
        if (what !== 'cambiar nombre') await open({ challenge: { code } });
        await page.until(() => document.querySelector('.daino-dare__who') !== null, 20000);
        await sleep(200);
        if (what === 'cambiar nombre') await page.run(() => document.querySelector('.daino-dare [data-id="rename"]').click());
        await look(`reto: ${what}`);
    }
    for (const step of ['sin carrera', 'con carrera', 'sin nombre', 'enlace listo']) {
        await page.run(async (from, id, hash, what) => {
            if (what === 'sin nombre' || what === 'enlace listo') {
                document.querySelector('#modal-dare .daino-btn--primary').click();
                return;
            }
            document.querySelectorAll('dialog[open]').forEach((d) => d.close());
            const [{ openDareDialog }, { myRuns }] = await Promise.all([import(`${from}ui/dareDialog.js`), import(`${from}ui/myChallenges.js`)]);
            if (what === 'con carrera') myRuns.record(id, { hash, points: 123456, percentage: 87, reached_ms: 91000, tape: 'AA', skin: 'gold', outfit: 'explorer' });
            void openDareDialog({ level: { id, title: 'Una canción con un título verdaderamente largo y su artista', chart_hash: hash }, onPlay() {}, onSee() {} });
        }, vite, 990 + Math.floor(Math.random() * 1e6), 'a'.repeat(64), step);
        await sleep(500);
        await look(`retar: ${step}`);
    }
    await page.run(closeAll);
    await sleep(200);
}

/** Elegir qué se practica, con más trozos de los que tiene ningún nivel. */
async function practice({ page, look, vite }) {
    await page.run(async (from) => {
        const { openPracticePicker } = await import(`${from}ui/practicePanel.js`);
        const labels = ['Principio', '', '', 'Duelo de ecos', 'Duelo de ecos 2', '', 'Antigravedad', 'Clímax', 'Embestida 3'];
        const spots = Array.from({ length: 24 }, (_, i) => ({
            checkpoint: { at: i, t: i, from: i }, time: `${Math.floor(i / 5)}:${String((i * 12) % 60).padStart(2, '0')}`,
            label: labels[i % labels.length], color: labels[i % labels.length] && i > 0 ? 0xff8434 : null, here: i === 11,
        }));
        void openPracticePicker({ title: 'Una canción con un título verdaderamente largo y su artista', spots, safe: { checked: true, onChange() {} } });
    }, vite);
    await sleep(200);
    await look('practicar');
    await page.run(closeAll);
    await sleep(200);
}

/** El marcador de la partida con cada explicación, y lo que se ve al cargar. */
async function hud({ page, look, vite }) {
    const hints = await page.run(async (from) => {
        const [{ createHud }, config, { MOVEMENT_MODES }] = await Promise.all(['ui/hud.js', 'game/config.js', 'game/systems/modes/index.js'].map((f) => import(from + f)));
        const list = [...Object.values(config.OBSTACLE_KIND), ...Object.values(MOVEMENT_MODES).filter((m) => m.id !== 'run').map((m) => ({ hint: { label: m.label, ...m.hint } }))]
            .map((d) => d.hint).filter((h, i, a) => h !== undefined && a.findIndex((x) => x?.label === h.label) === i);
        for (const el of document.querySelectorAll('.daino-menu, #auth-anchor')) el.style.display = 'none';
        document.body.dataset.appState = document.documentElement.dataset.appState = 'PLAYING';
        const root = document.getElementById('hud-root');
        root.style.cssText += ';opacity:1;visibility:visible;display:block';
        window.__hud?.dispose();
        window.__hud = createHud();
        window.__hud.setSong('Una canción con un título verdaderamente largo');
        window.__hud.setFossils([{ id: 0, state: 'had' }, { id: 1, state: 'missing' }, { id: 2, state: 'had' }]);
        window.__hud.setRival('Usuario_con_nombre_largo');
        window.__hud.setRivalGap(-123456);
        window.__hud.setGear(4);
        window.__hud.setStreak(188, 4);
        window.__hud.update(123456, 91, 216);
        window.__hud.setBanner('Mares piratas');
        window.__hud.setCaption('Un día en tierra, diez años en el mar.');
        window.__hud.setControls(true);
        const touch = matchMedia('(pointer: coarse)').matches;
        return list.map((h) => ({ label: h.label, hint: touch ? h.touch : h.keys }));
    }, vite);
    await sleep(1500);   // los rótulos entran despacio
    await look('partida, al empezar', '#hud-root');
    await page.run(() => { for (const set of ['setBanner', 'setCaption']) window.__hud[set](''); window.__hud.setControls(false); });
    await sleep(1500);
    await page.run(() => window.__hud.setRivalNote('Pasas a Usuario_con_nombre_largo y 12 más'));
    await look('partida: pasas a alguien', '#hud-root');
    for (const { label, hint } of hints) {
        await page.run((l, h) => window.__hud.setMode({ state: 'on', label: l, hint: h, color: 0xff5d7e }), label, hint);
        await look(`partida: ${label}`, '#hud-root');
    }
    await page.run(async (from) => {
        window.__hud.dispose();
        window.__hud = undefined;
        document.getElementById('hud-root').removeAttribute('style');
        const [{ showLoader }, { showToast }] = await Promise.all([import(`${from}ui/loader.js`), import(`${from}ui/toast.js`)]);
        showLoader('Analizando la canción… 87 %');
        showToast('No se pudo generar un nivel con esta canción. Inténtalo otra vez en un rato.', 'error', 1200);
        showToast('Usuario_con_nombre_largo te ha pasado en «Una canción con un título verdaderamente largo».', 'info', 1200, { label: 'Ver', onClick() {} });
    }, vite);
    await look('cargando', 'body');
    await page.run(async (from) => {
        const { hideLoader } = await import(`${from}ui/loader.js`);
        hideLoader();
        for (const el of document.querySelectorAll('.daino-menu, #auth-anchor')) el.style.display = '';
        document.body.dataset.appState = document.documentElement.dataset.appState = 'MENU';
    }, vite);
    await sleep(1300);
}

/** El principio del juego: la tecla encima del Dino y "Omitir". */
async function opening({ page, look, vite }) {
    await page.run(async (from) => {
        for (const el of document.querySelectorAll('.daino-menu, #auth-anchor')) el.style.display = 'none';
        const { playOpening } = await import(`${from}ui/opening.js`);
        window.__opening = playOpening({ engine: window.__daino.engine, look: { skin: 'classic', outfit: null }, onBloom() {} });
    }, vite);
    await page.until(() => document.querySelector('.daino-opening__hint')?.dataset.shown === 'true', 15000);
    await look('el principio', '.daino-opening');
    await page.run(async () => {
        document.querySelector('.daino-opening__skip').click();
        await window.__opening;
        for (const el of document.querySelectorAll('.daino-menu, #auth-anchor')) el.style.display = '';
    });
}

const PARTS = { menu: menus, ficha: details, panel: panels, practicar: practice, reto: challenges, hud, principio: opening };
/** Lo que cambia con una sesión. */
const SIGNED_PARTS = ['menu', 'ficha'];

// --------------------------- Repaso ---------------------------

/** Defecto → dónde se ha visto. */
const found = new Map();
let screens = 0;

/** Un navegador: carga la app una vez y la recorre en sus tamaños. */
async function work({ parts, signedIn, sizes: mine }, port, base) {
    const page = await openBrowser({ port });
    let at = 'al cargar';
    try {
        // Sin el principio del juego por delante: tiene su propia parte.
        await page.before(() => localStorage.setItem('daino:opening', '1'));
        if (signedIn) await page.before(fakeSession, base);
        await page.goto(APP);
        await page.until(() => Boolean(document.querySelector('[data-action="dino"]') && window.__daino?.engine), 60000);
        const vite = await page.run(() => {
            const url = performance.getEntriesByType('resource').map((e) => e.name).find((name) => name.includes('/resources/js/'));
            return url ? url.slice(0, url.indexOf('/resources/js/') + '/resources/js/'.length) : null;
        });
        if (vite === null) throw new Error('La app no va con Vite: pon VITE_DEV_SERVER en .env y `bun run dev`.');
        for (const size of mine) {
            at = size.text;
            await page.resize(size);
            await sleep(250);
            const look = async (name, root = 'dialog[open]') => {
                await sleep(150);
                screens += 1;
                const full = signedIn ? `${name} (con cuenta)` : name;
                at = `${full}, ${size.text}`;
                for (const line of await page.run(uiMisfits, root)) {
                    const [, what, px] = /^(.*?) (-?[\d.]+)$/.exec(line);
                    if (!found.has(what)) found.set(what, []);
                    found.get(what).push(`${full} a ${size.text}: ${px}`);
                }
                if (shots) await page.shot(path.join(shots, `${full} ${size.text}.png`.replace(/[^\p{L}\p{N}.@-]+/gu, '_')));
            };
            for (const part of parts) await PARTS[part]({ page, look, vite, signedIn, base });
        }
    } catch (err) {
        throw new Error(`más allá de «${at}»: ${err.message}`);
    } finally {
        await page.close();
    }
}

const { items } = await (await fetch(`${APP}/api/levels?scope=public&limit=1&offset=0`)).json();
if (items.length === 0) throw new Error('No hay ningún nivel publicado: `composer seed:official` primero.');
const wanted = Object.keys(PARTS).filter((part) => only === null || only.includes(part));
// Un navegador sin sesión y dos con ella, que tiene más que mirar: con más, es el equipo el
// que no llega.
const halves = [sizes.filter((_, i) => i % 2 === 0), sizes.filter((_, i) => i % 2 === 1)].filter((half) => half.length > 0);
const jobs = [
    { parts: wanted, signedIn: false, sizes },
    ...halves.map((half) => ({ parts: wanted.filter((part) => SIGNED_PARTS.includes(part)), signedIn: true, sizes: half })),
].filter((job) => job.parts.length > 0);
const failures = [];
await Promise.all(jobs.map((job, i) => work(job, FIRST_PORT + i, items[0]).catch((err) => failures.push(err.message))));

for (const [what, where] of [...found].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`${what}\n    ${where.slice(0, 4).join('\n    ')}${where.length > 4 ? `\n    … y ${where.length - 4} más` : ''}`);
}
for (const text of failures) console.error(`NO SE PUDO MIRAR ${text}`);
console.log(`\n${screens} pantallas en ${sizes.length} tamaños: ${found.size === 0 ? 'todo en su sitio' : `${found.size} defectos`}${failures.length > 0 ? ', y sin terminar de mirar' : ''}.`);
process.exit(found.size + failures.length > 0 ? 1 : 0);
