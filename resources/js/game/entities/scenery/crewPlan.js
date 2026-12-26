// Quienes corren con Daino por la otra orilla en La primera canción (T21.4): dónde está cada uno
// y qué hace, en segundos de verdad. Cuándo empieza cada momento lo dice la hora del cielo
// (storyBeats.js); la historia, en scenes/stories/firstSong.js. Los del último tramo, por su
// mismo suelo, en packPlan.js.
//
// Qué se cuenta con ellos no se explica aquí: se ve jugando. Nadie aparece ni se va si no es por
// los bordes, y con el mundo parado se paran todos.
//
// Puro y sin Pixi: lo dibuja Crew.js.

import { KIN_MOVE } from './kinPlan.js';
import { createBeats } from './storyBeats.js';
import { IMPACT } from './valleyPlan.js';

/** Los cuatro, en el orden en que se les encuentra. */
export const CREW = Object.freeze(['ice', 'pirate', 'city', 'prehistory']);
/** El momento en que llama cada uno. */
const CALLS_AT = Object.freeze({ ice: 'ember', pirate: 'tide', city: 'spark', prehistory: 'root' });

export const CREW_MOVE = Object.freeze({
    ...KIN_MOVE,
    /** El sitio de cada uno, en fracción del ancho, y lo que va y viene al correr (unidades y segundos). */
    spots: Object.freeze([0.33, 0.41, 0.49, 0.57]),
    sway: 26,
    swayS: 7,
    /** Al huir, y al alcanzar su sitio. */
    flees: 175,
    catchUp: 150,
    /** De uno a otro, al salir huyendo. */
    lateS: 0.22,
    /** Por debajo de esto el mundo está parado. */
    stillFlow: 1,
});

/**
 * @param {{ beats: ReadonlyArray<import('./storyBeats.js').Beat>, halfW: number }} o
 */
export function createCrewWalk({ beats: list, halfW }, M = CREW_MOVE) {
    const beats = createBeats(list);
    const order = new Map(list.map((b, i) => [b.id, i]));
    const crew = CREW.map((who, i) => ({ who, i, spot: M.spots[i], /** @type {'gone' | 'comes' | 'waits' | 'along' | 'flees' | 'stays'} */ state: 'gone', x: 0, v: 0, face: 1, hop: 0, moving: false, stride: i * 0.37, hopT: Infinity, hops: 0, lit: false, coldS: null, dir: 1 }));
    let clock = 0;
    let beat = '';
    /** Quién está llamando ahora mismo. */
    let caller = null;
    /** A quién se había encontrado ya al empezar (la práctica, a mitad de un momento). */
    let met = [];

    /** Da su luz y se queda donde está. */
    const stay = (r, coldS = 0) => {
        r.state = 'stays';
        r.lit = false;
        r.coldS = coldS;
    };
    /** Donde estaría cada uno si se llega a este momento sin haberlo visto. `still`: a quien le toca venir, ya está. */
    function settle(W, still) {
        const now = order.get(beats.id);
        for (const r of crew) {
            r.state = beats.id === 'day' || beats.id === 'shadow' ? 'along' : 'gone';
            r.x = W * r.spot;
            r.v = 0;
            r.lit = false;
            r.coldS = null;
            r.hopT = Infinity;
            if (now === order.get(CALLS_AT[r.who]) && (still || met.includes(r.who))) stay(r, Infinity);
        }
        caller = null;
    }

    function goalOf(r, W, flow) {
        const at = W * r.spot + (r.state === 'along' && flow > M.stillFlow ? M.sway * Math.sin((clock / M.swayS + r.i * 0.29) * Math.PI * 2) : 0);
        const gap = at - r.x;
        switch (r.state) {
            case 'comes': return Math.sign(gap) * Math.min(M.comes, Math.max(40, Math.abs(gap) * 3));
            case 'waits':
            case 'stays': return -flow;
            case 'flees': return r.dir * M.flees;
            default: return Math.max(-M.catchUp, Math.min(M.catchUp, gap * 1.6));
        }
    }

    function step(r, dt, { W, flow }) {
        if (r.state === 'gone') return;
        const goal = goalOf(r, W, flow);
        r.v += Math.max(-M.accel * dt, Math.min(M.accel * dt, goal - r.v));
        r.x += r.v * dt;
        if (r.coldS !== null) r.coldS += dt;
        const ground = r.v + flow;
        const still = flow <= M.stillFlow;
        // Al lado de Daino se corre: el paso es el suyo, no el del suelo lejano.
        const running = r.state === 'along' && !still;
        r.moving = running || Math.abs(ground) > 8;
        if (running) r.face = 1;
        else if (r.moving) r.face = ground > 0 ? 1 : -1;
        else r.face = r.x > W * 0.2 ? -1 : 1;
        const pace = running ? 1 + r.v / 400 : Math.max(0.6, Math.min(1.5, Math.abs(ground) / M.cruise));
        r.stride = r.moving ? (r.stride + (dt / M.strideS) * pace) % 2 : 0;
        r.hopT += dt;
        if (r.hopT >= M.hopS && r.hops > 1) {
            r.hops--;
            r.hopT = 0;
        }
        r.hop = r.hopT >= 0 && r.hopT < M.hopS ? M.hop * Math.sin((r.hopT / M.hopS) * Math.PI) : 0;
        if (r.state === 'comes' && Math.abs(r.x - W * r.spot) < 6) r.state = 'waits';
        if ((r.state === 'flees' && (r.x < -halfW || r.x > W + halfW)) || (r.state === 'stays' && r.x < -halfW)) r.state = 'gone';
    }

    return {
        crew,
        get beat() { return beats.id; },
        /** @param {ReadonlyArray<string>} who */
        setMet(who) {
            met = who;
        },
        /**
         * @param {number} hour
         * @param {number} dt
         * @param {{ W: number, flow: number, still?: boolean }} view  `flow`: a qué velocidad se va el suelo
         *   que pisan; `still`: movimiento reducido.
         */
        advance(hour, dt, { W, flow, still = false }) {
            clock += still ? 0 : dt;
            if (still) beats.settle(hour);
            if (still || beats.advance(hour, dt)) {
                settle(W, still);
                beat = beats.id;
                for (const r of crew) if (r.state !== 'gone') step(r, 0, { W, flow });
                return;
            }
            if (beats.id !== beat) {
                beat = beats.id;
                if (beat === 'fell') for (const r of crew) r.dir = r.i < 2 ? -1 : 1;
            }
            const s = beats.s;
            for (const r of crew) {
                if (beat === 'fell' && r.state === 'along') r.state = 'waits';
                if (beat === 'fell' && r.state === 'waits' && s > IMPACT.reachS + r.i * M.lateS) r.state = 'flees';
                step(r, dt, { W, flow });
            }
        },
        /** Le toca a uno: entra y espera a que le contesten. Quien se quedó en casa viene de frente. */
        call(who, W) {
            const r = crew.find((c) => c.who === who);
            if (r === undefined) return;
            const dir = who === 'prehistory' ? -1 : 1;
            caller = r;
            Object.assign(r, { state: 'comes', lit: true, coldS: null, hopT: Infinity, x: dir > 0 ? -halfW : W + halfW, v: dir * M.comes });
        },
        get caller() { return caller; },
        answered() {
            if (caller === null) return;
            const r = caller;
            caller = null;
            stay(r);
        },
        /** Un brinco, si van corriendo. */
        cheer() {
            for (const r of crew) if (r.state === 'along' && r.hopT >= M.hopS) r.hopT = -((r.i * 0.37) % 1) * 0.4;
        },
        clear() {
            caller = null;
        },
    };
}
