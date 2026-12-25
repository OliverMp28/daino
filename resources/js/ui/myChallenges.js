// Los retos de quien juega (T20): lo que se pide y se manda al servidor, y lo que se recuerda
// aquí. Lo usan la pantalla de un reto (challengeView.js), «Retar» (dareDialog.js) y la partida
// (AppController).
//
// Vale con cuenta y sin ella: además del token, si lo hay, va siempre la clave de este
// navegador (storage/localChallenges.js).
//
// Una carrera es de quien la empezó. Si la sesión se acaba a mitad, o justo al mandarla, espera
// aquí a que esa persona vuelva a entrar: apuntarla como de un invitado le daría dos filas en
// la tabla y ninguna sería la suya.

import { getUser, isAuthenticated, request } from '../api/client.js';
import { SCORE_VERSION } from '../game/systems/scoring.js';
import { createLocalChallenges } from '../storage/localChallenges.js';
import { createLocalRuns } from '../storage/localRuns.js';
import { challengeNews, cleanName } from './challengeModel.js';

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

/**
 * @typedef {{ ok: true, data: any }
 *   | { ok: false, gone: boolean, retry: boolean, signedOut?: boolean, message: string }} Answer
 *   `signedOut`: la sesión de quien la hizo se ha acabado; la carrera espera a que vuelva.
 */

/** @param {string} [code]  El reto del que se habla, si es de uno. */
async function call(method, path, body, code) {
    // Quien ha dicho que lo jugado aquí sin cuenta no es suyo, va solo con su cuenta.
    const headers = code !== undefined && local.disowned(code) ? {} : { 'X-Daino-Key': local.key() };
    const res = await request(method, `/api/challenges${path}`, { headers, ...(body ? { body } : {}) });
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

/** Con cada carrera va el nombre: quien juega sin cuenta se lo ha podido poner antes de entrar. */
const named = (body) => (isAuthenticated() || local.name === null ? body : { ...body, name: local.name });

const remember = (challenge) => {
    const at = challenge.entries.findIndex((e) => e.me);
    if (at < 0) return;
    local.look(challenge.code, { rank: at + 1, total: challenge.entries.length });
    const user = getUser();
    if (user !== null && challenge.entries[at].account) local.joined(challenge.code, user.username);
    setFresh(fresh.filter((code) => code !== challenge.code));
};

function setFresh(codes) {
    if (codes.length === fresh.length) return;
    fresh = codes;
    window.dispatchEvent(new CustomEvent(CHALLENGE_NEWS_EVENT, { detail: { count: fresh.length } }));
}

export const myChallenges = {
    /** Quién juega ahora: cambia al entrar, al salir y si se acaba la sesión. */
    who,

    /** Con qué nombre se entra en la tabla. */
    get me() {
        const user = getUser();
        return user === null ? { name: local.name, account: false } : { name: user.username, account: true };
    },

    /** Cómo se llama quien juega sin cuenta; null: no se lo ha puesto. */
    get name() {
        return local.name;
    },

    /**
     * Se pone un nombre, para este reto y todos los suyos.
     * @param {string} text  Lo que ha escrito.
     * @returns {{ name: string | null, sent: Promise<void> }}  Como queda, y cuando ya lo saben los demás.
     */
    setName(text) {
        const name = cleanName(text);
        local.setName(name);
        return { name, sent: this.sendName() };
    },

    /** Si no llega ahora, irá con la próxima carrera o al volver la conexión. */
    async sendName() {
        // Sin haber entrado en ningún reto no hay nada que cambiar: irá con la primera carrera.
        if (isAuthenticated() || !local.nameWaits || (!local.any && sending.size === 0)) return;
        await Promise.all(sending.values());
        const { name } = local;
        const res = await call('PUT', '/name', { name });
        if (res.ok) local.nameArrived(name);
    },

    /** Sin cuenta: quién jugó ese reto en este navegador con la suya. */
    accountIn: (code) => local.accountIn(code),
    /** ¿Hay retos aquí de una cuenta que ahora no está? */
    get accountsAway() {
        return local.accountsAway;
    },

    /** Se va a iniciar sesión desde ese reto: lo que ha jugado sin cuenta se va con él. */
    offer: (code) => local.offer(code),

    /** Cuántos tienen algo nuevo desde la última vez que se miraron. */
    get newsCount() {
        return fresh.length;
    },
    isNew: (code) => fresh.includes(code),

    /** @returns {Promise<Answer>} */
    async open(code) {
        await sending.get(code);
        await this.flush();
        if (local.takeOffer(code)) {
            const res = await this.claim(code);
            if (res.ok) return res;
        }
        const res = await call('GET', `/${encodeURIComponent(code)}`, undefined, code);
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
        const res = await call('POST', '', named({ level_id: level.id, chart_hash: level.chart_hash, run: asBody(run) }));
        if (res.ok) remember(res.data);
        return res;
    },

    /**
     * Deja una carrera en un reto. Si no llega, se guarda y se manda más tarde.
     * @param {string | null} [by]  Quién la hizo (`who()` al empezarla).
     * @returns {Promise<Answer & { kept?: boolean }>}
     */
    submit(code, hash, run, by = who()) {
        const signedOut = () => by !== null && by !== who();
        const wait = () => {
            local.keep(code, hash, run, by);
            return { ok: false, gone: false, retry: true, signedOut: true, message: 'Tu sesión ha terminado.' };
        };
        const going = (async () => {
            // De una en una: la tabla que vuelve de la última es la buena.
            await sending.get(code);
            if (signedOut()) return wait();
            const { name } = local;
            const res = await call('POST', `/${code}/runs`, named({ chart_hash: hash, run: asBody(run) }), code);
            // Se ha acabado justo ahora, al ir a mandarla.
            if (!res.ok && signedOut()) return wait();
            if (res.ok) {
                remember(res.data);
                // Con ella ha ido el nombre, y el servidor lo pone en todos sus retos.
                if (!isAuthenticated() && name !== null) local.nameArrived(name);
            }
            if (!res.ok && res.retry) local.keep(code, hash, run, by);
            else local.sent(code, run, by);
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
        await this.sendName();
    },

    /** La cinta de una carrera, o null si no se puede traer. */
    async tape(code, entry) {
        const key = `${entry.id}@${entry.set_at}`;
        if (!tapes.has(key)) {
            const res = await call('GET', `/${code}/runs/${entry.id}`, undefined, code);
            if (!res.ok || typeof res.data?.tape !== 'string') return null;
            if (tapes.size > 20) tapes.clear();
            tapes.set(key, res.data.tape);
        }
        return tapes.get(key);
    },

    /** «Era yo»: lo que se jugó aquí sin cuenta pasa a la cuenta con la que se ha entrado. */
    async claim(code) {
        const res = await call('POST', `/${code}/claim`, {});
        if (res.ok) remember(res.data);
        return res;
    },
    /** «No era yo»: esa carrera es de otra persona, y se juega aparte. */
    disown: (code) => local.disown(code),

    /** Cerrarlo, si es de quien juega; si no, salir de él. */
    async leave(code) {
        const res = await call('DELETE', `/${code}`, undefined, code);
        if (res.ok || res.gone) local.forget(code);
        return res;
    },

    /** Los míos, de los últimos que se han movido a los más parados. */
    async mine() {
        const res = await call('GET', '');
        if (res.ok) res.data.items = res.data.items.filter((item) => item.me.account || !local.disowned(item.code));
        return res;
    },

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
        if (!local.any && !isAuthenticated()) {
            setFresh([]);
            return null;
        }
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
