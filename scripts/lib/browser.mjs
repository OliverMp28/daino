// Un Chrome sin ventana y lo justo de su protocolo de depuración (CDP) para mirar la
// interfaz desde un script. Sin dependencias: Node trae `WebSocket` y `fetch`.
//
// `CHROME` dice dónde está el navegador si no está en el sitio de siempre.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PLACES = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
];

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * @param {{ port: number }} cfg  Puerto de depuración: uno distinto por navegador a la vez.
 */
export async function openBrowser({ port }) {
    const chrome = PLACES.find((p) => p && existsSync(p));
    if (!chrome) throw new Error('No encuentro Chrome: dilo con la variable CHROME.');
    const profile = mkdtempSync(path.join(tmpdir(), 'daino-ui-'));
    const proc = spawn(chrome, [
        '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run',
        '--no-default-browser-check', '--mute-audio', '--disable-background-timer-throttling',
        // Con la gráfica de verdad: sin ella pinta la escena el procesador, y va diez veces más lento.
        '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), 'about:blank',
    ], { stdio: 'ignore' });

    let target;
    for (let i = 0; i < 75 && !target; i++) {
        await sleep(200);
        const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => []);
        target = list.find((t) => t.type === 'page');
    }
    if (!target) throw new Error('Chrome no arrancó.');

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => { ws.onopen = done; ws.onerror = fail; });
    let lastId = 0;
    const waiting = new Map();
    ws.onmessage = ({ data }) => {
        const { id, result, error } = JSON.parse(data);
        const call = waiting.get(id);
        if (call === undefined) return;
        waiting.delete(id);
        if (error) call.fail(new Error(error.message));
        else call.done(result);
    };
    // Si el navegador se va, nadie se queda esperando una respuesta que no llega.
    let closed = false;
    ws.onclose = () => {
        closed = true;
        for (const { fail } of waiting.values()) fail(new Error('Chrome se cerró.'));
        waiting.clear();
    };
    const send = (method, params = {}) => new Promise((done, fail) => {
        if (closed) { fail(new Error('Chrome se cerró.')); return; }
        lastId += 1;
        waiting.set(lastId, { done, fail });
        ws.send(JSON.stringify({ id: lastId, method, params }));
    });
    await send('Runtime.enable');
    await send('Page.enable');

    /** Ejecuta una función en la página; sus argumentos y lo que devuelve viajan como JSON. */
    async function run(fn, ...args) {
        const { result, exceptionDetails } = await send('Runtime.evaluate', {
            expression: `(${fn})(${args.map((a) => JSON.stringify(a)).join(',')})`, awaitPromise: true, returnByValue: true, userGesture: true,
        });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    }

    return {
        run,
        /** Se ejecuta en cada página antes que nada suyo. */
        before: (fn, ...args) => send('Page.addScriptToEvaluateOnNewDocument', { source: `(${fn})(${args.map((a) => JSON.stringify(a)).join(',')})` }),
        goto: (url) => send('Page.navigate', { url }),
        /** Espera a que una función de la página devuelva algo que valga. */
        async until(fn, ms, ...args) {
            for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
                if (await run(fn, ...args).catch(() => false)) return;
            }
            throw new Error(`No llegó a pasar: ${String(fn).slice(0, 120)}`);
        },
        async resize({ width, height, density, touch }) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: density, mobile: touch });
            await send('Emulation.setTouchEmulationEnabled', { enabled: touch });
        },
        async shot(file) {
            const { data } = await send('Page.captureScreenshot', { format: 'png' });
            writeFileSync(file, Buffer.from(data, 'base64'));
        },
        async close() {
            const gone = new Promise((done) => { proc.once('exit', done); });
            await send('Browser.close').catch(() => {});
            ws.close();
            await Promise.race([gone, sleep(3000)]);
            proc.kill();
            // En Windows el perfil puede seguir cogido un momento: es de usar y tirar.
            try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* ya lo limpiará el sistema */ }
        },
    };
}
