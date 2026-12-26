// Quienes corren con Daino en La primera canción (T21.4): dónde está cada uno y qué hace, en
// segundos de verdad. Cuándo empieza cada momento lo dice la hora del cielo (storyBeats.js); la
// historia, en scenes/stories/firstSong.js.
//
//   crew     los de siempre: qué hacen en cada momento está en `advance` y en `begins`;
//   guests   los que diga `setArrivals`, de uno en uno. Si no hay nadie, no hay nadie: aquí no
//            se inventa a ninguno.
//
// Qué se cuenta con ellos no se explica aquí: se ve jugando. Nadie aparece ni se va si no es por
// los bordes, y con el mundo parado se paran todos.
//
// Puro y sin Pixi: lo dibuja Crew.js.

import { KIN_MOVE } from './kinPlan.js';
import { createBeats } from './storyBeats.js';
import { IMPACT } from './valleyPlan.js';

/** Los cuatro, en el orden en que vuelven. */
export const CREW = Object.freeze(['ice', 'pirate', 'city', 'prehistory']);
/** El momento en que vuelve cada uno. */
const BACK_AT = Object.freeze({ ice: 'ember', pirate: 'tide', city: 'spark', prehistory: 'root' });

export const CREW_MOVE = Object.freeze({
    ...KIN_MOVE,
    /** El sitio de cada uno, en fracción del ancho, y lo que va y viene al correr (unidades y segundos). */
    spots: Object.freeze([0.33, 0.41, 0.49, 0.57]),
    sway: 26,
    swayS: 7,
    /** Al huir, y al alcanzar su sitio. */
    flees: 175,
    catchUp: 150,
    /** De uno a otro, al salir huyendo y al brincar en cadena. */
    lateS: 0.22,
    /** Quienes llegan al alba: cuántos caben, el primero, cada cuánto y a qué velocidad. */
    arrivals: 14,
    firstS: 1.6,
    everyS: 0.62,
    arrives: 210,
    /** Hasta dónde se reparten, en fracción del ancho. */
    from: 0.12,
    to: 0.95,
    /** Por debajo de esto el mundo está parado. */
    stillFlow: 1,
});

/** De un sitio al siguiente que se ocupa: sin divisores en común con los que hay, no se repite ninguno. */
const SPOT_STEP = 5;

/** Dónde se pone cada quien llega: de fuera hacia dentro, sin pisar a los cuatro. */
export function arrivalSpots(count, M = CREW_MOVE) {
    const [a, b] = [M.spots[0] - 0.05, M.spots.at(-1) + 0.05];
    const left = a - M.from;
    const right = M.to - b;
    const n = Math.min(count, M.arrivals);
    return Array.from({ length: n }, (_, i) => {
        // Repartidos por los dos lados desde el primero: los sitios, a saltos.
        const u = ((((i + 1) * SPOT_STEP) % M.arrivals + 0.5) / M.arrivals) * (left + right);
        return u < left ? M.from + u : b + (u - left);
    });
}

/**
 * @param {{ beats: ReadonlyArray<import('./storyBeats.js').Beat>, halfW: number, arrivals?: number }} o
 */
export function createCrewWalk({ beats: list, halfW, arrivals = 0 }, M = CREW_MOVE) {
    const beats = createBeats(list);
    const order = new Map(list.map((b, i) => [b.id, i]));
    const runner = (who, spot, i) => ({ who, i, spot, /** @type {'gone' | 'comes' | 'waits' | 'along' | 'flees'} */ state: 'gone', x: 0, v: 0, face: 1, hop: 0, moving: false, stride: i * 0.37, hopT: Infinity, hops: 0, lit: false, dir: 1 });
    const crew = CREW.map((who, i) => runner(who, M.spots[i], i));
    let guests = arrivalSpots(arrivals).map((spot, i) => runner(`guest${i}`, spot, i));
    let clock = 0;
    let beat = '';
    /** Quién está llamando ahora mismo. */
    let caller = null;
    /** A quién se había encontrado ya al empezar (la práctica, a mitad de un momento). */
    let met = [];

    const jump = (r, hops = 1) => {
        r.hopT = 0;
        r.hops = hops;
    };
    /** Donde estaría cada uno si se llega a este momento sin haberlo visto. `still`: a quien le toca venir, ya está. */
    function settle(W, still) {
        const now = order.get(beats.id);
        for (const r of crew) {
            const back = order.get(BACK_AT[r.who]);
            r.lit = now >= back;
            r.state = beats.id === 'day' || beats.id === 'shadow' || now > back || met.includes(r.who) || (still && now === back) ? 'along' : 'gone';
            r.x = W * r.spot;
            r.v = 0;
            r.hopT = Infinity;
        }
        for (const r of guests) {
            r.state = now > order.get('dawn') ? 'along' : 'gone';
            r.x = W * r.spot;
        }
        caller = null;
    }

    function begins(id) {
        if (id === 'fell') for (const r of crew) r.dir = r.i < 2 ? -1 : 1;
        // Se llaman unos a otros, y a la nota que faltaba saltan todos.
        if (id === 'call') for (const r of crew) r.hopT = -r.i * M.lateS * 2;
        if (id === 'sunrise') for (const r of crew) jump(r, 3);
    }

    function goalOf(r, W, flow) {
        const at = W * r.spot + (r.state === 'along' && flow > M.stillFlow ? M.sway * Math.sin((clock / M.swayS + r.i * 0.29) * Math.PI * 2) : 0);
        const gap = at - r.x;
        switch (r.state) {
            case 'comes': return Math.sign(gap) * Math.min(M.comes, Math.max(40, Math.abs(gap) * 3));
            case 'waits': return -flow;
            case 'flees': return r.dir * M.flees;
            default: return Math.max(-M.catchUp, Math.min(M.catchUp, gap * 1.6));
        }
    }

    function step(r, dt, { W, flow }) {
        if (r.state === 'gone') return;
        const goal = goalOf(r, W, flow);
        r.v += Math.max(-M.accel * dt, Math.min(M.accel * dt, goal - r.v));
        r.x += r.v * dt;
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
        if (r.state === 'comes' && Math.abs(r.x - W * r.spot) < 6) r.state = r === caller ? 'waits' : 'along';
        if (r.state === 'flees' && (r.x < -halfW || r.x > W + halfW)) r.state = 'gone';
    }

    function enter(r, W, dir, v) {
        r.state = 'comes';
        r.x = dir > 0 ? -halfW : W + halfW;
        r.v = dir * v;
        r.hopT = Infinity;
    }

    return {
        crew,
        get guests() { return guests; },
        get beat() { return beats.id; },
        /** Cuántos llegan en este intento. */
        setGuests(count) {
            guests = arrivalSpots(count).map((spot, i) => runner(`guest${i}`, spot, i));
        },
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
                for (const r of [...crew, ...guests]) if (r.state !== 'gone') step(r, 0, { W, flow });
                return;
            }
            if (beats.id !== beat) {
                beat = beats.id;
                begins(beat);
            }
            const s = beats.s;
            for (const r of crew) {
                if (beat === 'fell' && r.state === 'along') r.state = 'waits';
                if (beat === 'fell' && r.state === 'waits' && s > IMPACT.reachS + r.i * M.lateS) r.state = 'flees';
                // Quien no llegó a llamar aquí (su era se vio por la grieta) ya está con él.
                if (r.state === 'gone' && order.get(beat) > order.get(BACK_AT[r.who])) {
                    r.lit = true;
                    enter(r, W, 1, M.comes);
                }
                step(r, dt, { W, flow });
            }
            if (order.get(beat) >= order.get('dawn')) {
                const since = beat === 'dawn' ? s : Infinity;
                for (const r of guests) {
                    if (r.state === 'gone' && since > M.firstS + r.i * M.everyS && flow > M.stillFlow) enter(r, W, 1, M.arrives);
                    const was = r.state;
                    step(r, dt, { W, flow });
                    if (was === 'comes' && r.state === 'along') jump(r);
                }
            }
        },
        /** Le toca a uno: entra y espera a que le contesten. Quien se quedó en casa viene de frente. */
        call(who, W) {
            const r = crew.find((c) => c.who === who);
            if (r === undefined) return;
            caller = r;
            r.lit = true;
            enter(r, W, who === 'prehistory' ? -1 : 1, M.comes);
        },
        get caller() { return caller; },
        answered() {
            if (caller === null) return;
            const r = caller;
            caller = null;
            r.state = 'along';
            jump(r, M.hops);
        },
        /** Un brinco, si van corriendo. */
        cheer() {
            for (const r of [...crew, ...guests]) if (r.state === 'along' && r.hopT >= M.hopS) r.hopT = -((r.i * 0.37) % 1) * 0.4;
        },
        clear() {
            caller = null;
        },
    };
}
