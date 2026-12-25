// Los retos de quien juega (T20): lo que se pide y se manda al servidor, y lo que se recuerda
// aquí. Lo usan la pantalla de un reto (challengeView.js), «Retar» (dareDialog.js) y la partida
// (AppController).
//
// Vale con cuenta y sin ella: además del token, si lo hay, va siempre la clave de este
// navegador (storage/localChallenges.js).

import { getUser, isAuthenticated, request } from '../api/client.js';
import { SCORE_VERSION } from '../game/systems/scoring.js';
import { createLocalChallenges } from '../storage/localChallenges.js';
import { createLocalRuns } from '../storage/localRuns.js';
import { challengeNews } from './challengeModel.js';

const who = () => getUser()?.vout_id ?? null;

/** La mejor carrera de cada nivel, para retar con ella. */
export const myRuns = createLocalRuns({ who });

const local = createLocalChallenges({ who });

/** Han cambiado los retos con algo nuevo. */
export const CHALLENGE_NEWS_EVENT = 'daino:challenge-news';
let fresh = [];

/** Cintas ya bajadas: no cambian mientras no cambie la carrera (`set_at`). */
const tapes = new Map();

/** Carreras que van de camino, por reto: mirar la tabla antes de que lleguen la enseñaría vieja. */
const sending = new Map();

/** @typedef {{ ok: true, data: any } | { ok: false, gone: boolean, retry: boolean, message: string }} Answer */

async function call(method, path, body) {
    const res = await request(method, `/api/challenges${path}`, { headers: { 'X-Daino-Key': local.key() }, ...(body ? { body } : {}) });
    if (res.ok) return { ok: true, data: res.data };
    // Un 401 es una sesión que no se ha podido renovar ahora mismo: tampoco es para siempre.
    const offline = res.status === 0 || res.status >= 500 || res.status === 429 || res.status === 401;
    return {
        ok: false,
        /** Ya no existe, o su nivel no está: no hay nada que volver a intentar. */
        gone: res.status === 404 || res.status === 410,
        retry: offline,
        error: res.data?.error ?? null,
        message: res.data?.message ?? (offline ? 'No hay conexión con el servidor. Prueba otra vez.' : 'No se ha podido.'),
    };
}

const asBody = ({ points, percentage, tape, skin, outfit }) => ({ points, percentage, tape, skin, outfit, scoring: SCORE_VERSION });

const remember = (challenge) => {
    const at = challenge.entries.findIndex((e) => e.me);
    if (at < 0) return;
    local.look(challenge.code, { rank: at + 1, total: challenge.entries.length });
    setFresh(fresh.filter((code) => code !== challenge.code));
};

function setFresh(codes) {
    if (codes.length === fresh.length) return;
    fresh = codes;
    window.dispatchEvent(new CustomEvent(CHALLENGE_NEWS_EVENT, { detail: { count: fresh.length } }));
}

export const myChallenges = {
    /** Cuántos tienen algo nuevo desde la última vez que se miraron. */
    get newsCount() {
        return fresh.length;
    },
    isNew: (code) => fresh.includes(code),

    /** @returns {Promise<Answer>} */
    async open(code) {
        await sending.get(code);
        await this.flush();
        const res = await call('GET', `/${encodeURIComponent(code)}`);
        if (res.ok) remember(res.data);
        else if (res.gone) local.forget(code);
        return res;
    },

    /**
     * Abre un reto con una carrera.
     * @param {{ id: number, chart_hash: string }} level
     * @param {import('../storage/localRuns.js').SavedRun} run
     */
    async create(level, run) {
        const res = await call('POST', '', { level_id: level.id, chart_hash: level.chart_hash, run: asBody(run) });
        if (res.ok) remember(res.data);
        return res;
    },

    /**
     * Deja una carrera en un reto. Si no llega, se guarda y se manda más tarde.
     * @returns {Promise<Answer & { kept?: boolean }>}
     */
    submit(code, hash, run) {
        const going = (async () => {
            // De una en una: la tabla que vuelve de la última es la buena.
            await sending.get(code);
            const res = await call('POST', `/${code}/runs`, { chart_hash: hash, run: asBody(run) });
            if (res.ok) remember(res.data);
            if (!res.ok && res.retry) local.keep(code, hash, run);
            else local.sent(code, run);
            return res;
        })();
        sending.set(code, going);
        void going.finally(() => { if (sending.get(code) === going) sending.delete(code); });
        return going;
    },

    /** Manda lo que se quedó sin mandar. */
    async flush() {
        for (const [code, { hash, run }] of local.unsent()) {
            const res = await this.submit(code, hash, run);
            if (!res.ok && res.retry) return;
        }
    },

    /** La cinta de una carrera, o null si no se puede traer. */
    async tape(code, entry) {
        const key = `${entry.id}@${entry.set_at}`;
        if (!tapes.has(key)) {
            const res = await call('GET', `/${code}/runs/${entry.id}`);
            if (!res.ok || typeof res.data?.tape !== 'string') return null;
            if (tapes.size > 20) tapes.clear();
            tapes.set(key, res.data.tape);
        }
        return tapes.get(key);
    },

    /** Ponerle el nombre de la cuenta a la carrera que se dejó sin ella. */
    claim: (code) => call('POST', `/${code}/claim`, {}),

    /** Cerrarlo, si es de quien juega; si no, salir de él. */
    async leave(code) {
        const res = await call('DELETE', `/${code}`);
        if (res.ok || res.gone) local.forget(code);
        return res;
    },

    /** Los míos, de los últimos que se han movido a los más parados. */
    mine: () => call('GET', ''),

    /** Vistos en la lista: lo que hubiera de nuevo ya se sabe. */
    markSeen(items) {
        for (const { code, rank, total } of items) local.look(code, { rank, total });
        setFresh([]);
    },

    /**
     * ¿Ha pasado algo desde la última vez? No pregunta a quien nunca ha jugado un reto.
     * @returns {Promise<string | null>}  Lo más importante, dicho.
     */
    async news() {
        if (!local.any && !isAuthenticated()) return null;
        await this.flush();
        const res = await this.mine();
        if (!res.ok) return null;
        const { codes, text } = challengeNews(res.data.items, local.seen);
        // Los que este navegador no conocía (jugados en otro) quedan vistos como están.
        for (const { code, rank, total } of res.data.items) if (local.seen[code] === undefined) local.look(code, { rank, total });
        setFresh(codes);
        return text;
    },
};
