// Jugar un reto (T20): contra quién se corre en cada intento, qué se hace con cada carrera que
// se acaba y quién viene después. AppController tiene uno mientras dura la partida.
//
// Nada de aquí hace esperar a quien juega. La carrera del rival se trae mientras carga el
// nivel; la del siguiente, mientras se mira el panel; y la propia se manda sin parar nada. Si
// la del siguiente aún no ha llegado al reintentar, se corre otra vez contra el mismo.

import { decodeTape, tapePoints } from '../game/systems/tape.js';
import { asStranger, entryName, fallenOf, improves, inSentence, pickRival, renamed, resultView, withRun } from './challengeModel.js';

/** Lo que se espera la carrera del rival antes de empezar sin ella. */
const TAPE_WAIT_MS = 6000;

/**
 * @typedef {import('./challengeModel.js').Challenge} Challenge
 * @typedef {import('./challengeModel.js').Entry} Entry
 *
 * @param {object} cfg
 * @param {Challenge} cfg.data
 * @param {number | null} [cfg.rivalId]  A quién se ha elegido; null: a quien toque.
 * @param {typeof import('./myChallenges.js').myChallenges} cfg.api
 * @param {{ get: (levelId: number, hash: string) => import('../storage/localRuns.js').SavedRun | null }} cfg.runs
 * @param {(text: string) => void} cfg.say  Algo que hay que saber y no cabe en el panel.
 */
export function createChallengeRun({ data, rivalId = null, api, runs, say }) {
    const { code, level } = data;
    const hash = level.chart_hash;
    let challenge = data;
    let picked = rivalId;
    /** Contra quién se corre en este intento, y contra quién en el que viene. */
    let now = null;
    let next = null;
    let prepared = 0;
    let sent = 0;
    /** El reto ya no admite más carreras (se cerró, cambió el nivel): se sigue jugando igual. */
    let closed = false;
    let told = false;
    /** Quién juega. Puede cambiar con la partida abierta: se acaba la sesión, o se entra en Vout. */
    let who = api.who();

    /** ¿Juega otra persona? Entonces la tabla que se tiene no es la suya. */
    function noticeWho() {
        if (api.who() === who) return;
        who = api.who();
        challenge = asStranger(challenge);
        picked = null;
        // El Dino que ya se tiene preparado vale, pero quizá era la mejor carrera de quien se ha ido.
        if (next !== null) next.rival = challenge.entries.find((e) => e.id === next.rival.id) ?? next.rival;
        void api.open(code).then((res) => {
            if (res.ok) challenge = res.data;
            return prepare();
        });
    }

    const wanted = () => challenge.entries.find((e) => e.id === picked) ?? pickRival(challenge);

    /** La carrera de alguien, lista para repetirse; null si no se puede traer. */
    async function tapeOf(entry) {
        // La propia ya está aquí: ni se pide, ni hace falta que haya llegado al servidor.
        const mine = entry.me ? runs.get(level.id, hash) : null;
        if (mine?.points === entry.points) return decodeTape(mine.tape);
        return decodeTape(await api.tape(code, entry));
    }

    async function prepare() {
        const turn = ++prepared;
        let rival = wanted();
        if (rival === null) return;
        let tape = await tapeOf(rival);
        if (turn !== prepared) return;
        if (tape !== null && tapePoints(tape) !== rival.points) {
            // Se ha superado desde que se miró la tabla: hay que mirarla otra vez.
            const res = await api.open(code);
            if (turn !== prepared) return;
            if (res.ok) challenge = res.data;
            rival = challenge.entries.find((e) => e.id === rival.id) ?? wanted();
            tape = await tapeOf(rival);
            if (turn !== prepared) return;
            if (tape !== null && tapePoints(tape) !== rival.points) tape = null;
        }
        next = { rival, tape };
    }

    /** Manda una carrera; la tabla que vuelve es la buena. */
    async function send(run, by) {
        const turn = ++sent;
        const res = await api.submit(code, hash, run, by);
        if (res.ok) {
            // Con otra mejor ya en camino, esta tabla es vieja.
            if (turn === sent) {
                challenge = res.data;
                void prepare();
            }
            return;
        }
        if (res.signedOut) {
            say('Tu carrera está guardada aquí: entrará en la tabla del reto cuando vuelvas a iniciar sesión.');
            noticeWho();
            return;
        }
        if (!res.retry) closed = true;
        if (told) return;
        told = true;
        say(res.retry ? 'No hay conexión: tu carrera queda guardada aquí y se manda sola en cuanto vuelva.' : res.message);
    }

    return {
        code,
        title: level.title,

        /** El reto como está ahora, con lo último que se haya hecho, para quien juega ahora. */
        get data() {
            noticeWho();
            return challenge;
        },

        /** Trae al primer rival. Nunca espera más de la cuenta: sin él, se juega igual. */
        async ready() {
            await Promise.race([prepare(), new Promise((resolve) => { setTimeout(resolve, TAPE_WAIT_MS); })]);
            if ((next?.tape ?? null) === null) say(`No se ha podido traer la carrera de ${inSentence(wanted())}: esta la corres sin verla.`);
        },

        /** Se ha puesto un nombre al acabar una carrera. @returns {string | null}  Como queda. */
        rename(text) {
            const { name } = api.setName(text);
            challenge = renamed(challenge, name);
            return name;
        },

        /** Empieza un intento: lo que necesita la partida (GameSession, `cfg.challenge`). */
        start() {
            noticeWho();
            if (next !== null) [now, next] = [next, null];
            now ??= { rival: wanted(), tape: null };
            const { rival, tape } = now;
            return {
                rival: tape === null ? null : { name: rival.me ? 'Tu mejor' : entryName(rival), skin: rival.skin, outfit: rival.outfit, won: rival.percentage >= 100, fellText: rival.me ? '¡Más lejos que nunca!' : `Pasas a ${inSentence(rival)}`, tape },
                fallen: fallenOf(challenge, tape === null ? null : rival.id),
            };
        },

        /**
         * Acaba un intento de verdad: se apunta, se manda si mejora y se busca al siguiente rival.
         *
         * @param {{ points: number, percentage: number, reached_ms: number, tape: string | null, skin: string, outfit: string | null }} run
         * @returns {ReturnType<typeof resultView>}  Lo que dice el panel.
         */
        finish(run) {
            const before = challenge;
            const better = !closed && run.tape !== null && run.points > 0 && improves(before, run);
            if (better) {
                const { tape, ...shown } = run;
                challenge = withRun(before, shown, api.me);
            }
            // Como está ahora: puede haber mejorado mientras se corría contra la carrera de antes.
            const rival = before.entries.find((e) => e.id === now.rival.id) ?? now.rival;
            if (run.points > rival.points) picked = null;
            const view = resultView({ before, after: challenge, rival, run, next: wanted() });
            void prepare();
            if (better) void send(run, who);
            return view;
        },
    };
}
