// Quienes corren al lado de Daino en el último tramo de La primera canción (T21.5), por el mismo
// suelo que él: de dónde sale cada uno, dónde corre y dónde se sienta. En segundos de verdad y
// en unidades de mundo; cuándo pasa cada cosa lo dice quien lo dirige (game/Finale.js).
//
//   friends  los cuatro de siempre (assets/kin.js);
//   mine     los que diga `setMine`;
//   seated   los de `setArrivals`, que ya estaban allí. Si no hay nadie, no hay nadie.
//
// Nadie aparece de la nada: salen de un sitio (`free`) o entran por el borde izquierdo, y al irse
// (`leave`) salen corriendo por la derecha.
//
// Puro y sin Pixi: lo dibuja Pack.js.

export const PACK = Object.freeze({
    /** Cuántos caben de cada clase, además de los cuatro. */
    mine: 12,
    seated: 12,
    /** Lo que tarda en caer quien sale despedido, y lo que sube. */
    throwS: 0.86,
    throwUp: 190,
    /** Cae de espaldas y se endereza (radianes). */
    tilt: 0.5,
    /** Mientras quien juega tiene algo que esquivar, todos por detrás de él. */
    behind: Object.freeze([-46, 74]),
    /** Dónde está el Dino: ahí no se pone nadie. */
    dino: Object.freeze([70, 236]),
    /** Los cuatro, por delante: el primero y de uno a otro, en fracción de lo que queda de ancho. */
    friends: Object.freeze([0.09, 0.19, 0.29, 0.39]),
    /** El fuego, en fracción de lo que queda a la derecha del Dino, y sus asientos a cada lado (unidades). */
    fire: 0.33,
    near: Object.freeze([-154, -84, 92, 162]),
    /** Quienes ya estaban: el primero, y de uno a otro. */
    far: 246,
    seatGap: 58,
    /** Lo que se deja libre a cada lado del fuego, para verlo. */
    clearing: 212,
    /** Filas de delante a atrás, y lo que sube cada una hacia el fondo. */
    rows: 3,
    rowUp: Object.freeze([0, 8, 16]),
    /** Con menos que estos, nadie va tan atrás que parezca andar por el agua. */
    crowd: 7,
    /** Velocidades en la pantalla y lo que se tarda en alcanzarlas. */
    surge: 330,
    walks: 150,
    accel: 760,
    sway: 13,
    swayS: 4.6,
    hop: 40,
    hopS: 0.4,
    /** El brinco corre de uno a otro a esta velocidad. */
    waveS: 1 / 900,
    strideS: 0.115,
    /** Al sentarse, uno detrás de otro. */
    sitS: 0.55,
    /** Al irse: entre qué velocidades y con qué arranque. Primero los demás, repartidos en estos segundos; los cuatro, después y de uno en uno. */
    leaves: Object.freeze([430, 560]),
    leavesAccel: 620,
    lateS: 2.6,
    friendsS: 4.5,
    friendGapS: 0.24,
});

/** Reparte `n` sitios entre `a` y `b` sin que dos seguidos caigan juntos (razón áurea). */
const spread = (i, a, b) => a + (((i + 0.5) * 0.6180339887) % 1) * (b - a);

/** @param {number} W */
export function campAt(W, M = PACK) {
    return M.dino[1] + (W - M.dino[1]) * M.fire;
}

/**
 * @param {{ who: ReadonlyArray<string>, halfW: number }} o  `who`: los cuatro.
 */
export function createPackWalk({ who: names, halfW }, M = PACK) {
    const runner = (kind, i, row) => ({
        kind, i, row, /** @type {'gone' | 'thrown' | 'along' | 'sits' | 'leaves'} */ state: 'gone',
        x: 0, y: 0, v: 0, t: 0, late: 0, fromX: 0, fromUp: 0, toX: 0, face: 1, hop: 0, hopT: Infinity, hops: 0,
        moving: false, stride: i * 0.37, warm: false, sat: false, sings: false, spin: 0,
    });
    const friends = names.map((who, i) => ({ ...runner('friend', i, 0), who }));
    let mine = [];
    let seated = [];
    /** 'behind' | 'wide' | 'camp' */
    let place = 'behind';
    let clock = 0;
    /** Lo que falta para llegar al fuego (unidades); null: aún no se ve. */
    let left = null;
    let restT = Infinity;

    const all = () => [...friends, ...mine];
    const jump = (r, late = 0, hops = 1) => {
        if (r.state === 'gone' || r.state === 'thrown') return;
        r.hopT = -late;
        r.hops = hops;
    };

    /** Dónde le toca estar. */
    function spotOf(r, W) {
        const [a, b] = M.dino;
        const room = W - b;
        if (r.kind === 'seated') {
            const first = campAt(W, M) + M.far;
            return first + r.i * Math.min(M.seatGap, Math.max(12, (W - 26 - first) / Math.max(1, seated.length - 1)));
        }
        if (place === 'behind') return spread(r.i + (r.kind === 'friend' ? 0 : 4), ...M.behind);
        if (r.kind === 'friend') return place === 'camp' ? campAt(W, M) + M.near[r.i] : b + room * M.friends[r.i];
        // Repartidos por igual, saltándose donde está el Dino y, al parar, lo que rodea al fuego.
        const fire = campAt(W, M);
        const gaps = place === 'camp' ? [[a, b], [Math.max(b, fire - M.clearing), fire + M.clearing]] : [[a, b]];
        const free = W + 60 - gaps.reduce((n, [g0, g1]) => n + g1 - g0, 0);
        let x = -40 + ((r.order + 0.5) / Math.max(1, mine.length)) * free;
        for (const [g0, g1] of gaps) if (x > g0) x += g1 - g0;
        return x;
    }

    function step(r, dt, { W, flow }) {
        if (r.state === 'gone') return;
        r.t += dt;
        r.hopT += dt;
        if (r.hopT >= M.hopS && r.hops > 1) {
            r.hops--;
            r.hopT = 0;
        }
        r.hop = r.hopT >= 0 && r.hopT < M.hopS ? M.hop * Math.sin((r.hopT / M.hopS) * Math.PI) : 0;
        if (r.state === 'thrown') {
            const k = Math.min(1, r.t / M.throwS);
            r.x = r.fromX + (r.toX - r.fromX) * k;
            r.y = r.fromUp * (1 - k) + M.throwUp * 4 * k * (1 - k);
            r.spin = -M.tilt * Math.sin(k * Math.PI);
            r.moving = false;
            if (k < 1) return;
            r.state = 'along';
            r.y = r.spin = 0;
            r.v = 0;
            return;
        }
        if (r.state === 'sits' && r.kind === 'seated') return;
        if (r.state === 'leaves') {
            r.late -= dt;
            const chance = (r.i * 0.6180339887 + (r.kind === 'mine' ? 0.4 : 0)) % 1;
            if (r.late <= 0) r.v = Math.min(M.leaves[0] + (M.leaves[1] - M.leaves[0]) * chance, r.v + M.leavesAccel * dt);
            r.x += r.v * dt;
            r.moving = r.v > 12;
            // Se levantan y miran adónde van antes de echar a correr.
            if (r.late < 0.5) r.sat = false;
            if (r.late < 0.35) r.face = 1;
            if (r.moving) r.stride = (r.stride + (dt / M.strideS) * Math.max(0.5, r.v / 440)) % 2;
            if (r.x > W + halfW * 1.5) r.state = 'gone';
            return;
        }
        const sway = flow > 1 && place !== 'behind' ? M.sway * Math.sin((clock / M.swayS + r.i * 0.29) * Math.PI * 2) : 0;
        const gap = spotOf(r, W) + sway - r.x;
        const top = flow > 1 ? M.surge : M.walks;
        const goal = Math.max(-top, Math.min(top, gap * 2.2));
        r.v += Math.max(-M.accel * dt, Math.min(M.accel * dt, goal - r.v));
        r.x += r.v * dt;
        const ground = r.v + flow;
        r.moving = Math.abs(ground) > 12;
        if (r.moving) {
            r.face = ground > 0 ? 1 : -1;
            r.stride = (r.stride + (dt / M.strideS) * Math.max(0.55, Math.min(1.25, Math.abs(ground) / 420))) % 2;
        } else r.face = r.x < campAt(W, M) ? 1 : -1;
        r.sat = !r.moving && place === 'camp' && clock - restT > M.sitS + ((r.i * 0.381) % 1) * 0.9;
    }

    return {
        friends,
        get mine() { return mine; },
        get seated() { return seated; },
        get place() { return place; },
        /** A cuánto queda el fuego; null, no se ve. */
        get left() { return left; },
        /** Otro intento. */
        reset() {
            place = 'behind';
            left = null;
            restT = Infinity;
            for (const r of all()) Object.assign(r, { state: 'gone', warm: false, sat: false, sings: false, hop: 0, hopT: Infinity, spin: 0, y: 0, v: 0 });
            for (const r of seated) Object.assign(r, { state: 'sits', sat: true, face: -1, v: 0, moving: false });
        },
        setMine(count) {
            mine = Array.from({ length: Math.min(count, M.mine) }, (_, i) => runner('mine', i, count < M.crowd ? 1 : 1 + (i % (M.rows - 1))));
            // Salen de uno en uno, y cada uno va a un sitio lejos del anterior.
            mine.forEach((r, i) => { r.order = (i * 7) % mine.length; });
            if (mine.length % 7 === 0) mine.forEach((r, i) => { r.order = i; });
        },
        setSeated(count) {
            seated = Array.from({ length: Math.min(count, M.seated) }, (_, i) => ({ ...runner('seated', i, count < M.crowd ? 0 : i % 2), state: 'sits', warm: true, sat: true, face: -1 }));
        },
        /**
         * Sale uno: el que se diga, o el siguiente de los de `mine`.
         * @param {string | null} who  @param {{ x: number, up: number }} from
         * @returns {object | null}  Quién ha sido; null, ya no quedaba.
         */
        free(who, from) {
            const r = who === null ? mine.find((m) => m.state === 'gone') : friends.find((f) => f.who === who && f.state === 'gone');
            if (r === undefined) return null;
            const [a, b] = M.behind;
            Object.assign(r, { state: 'thrown', t: 0, fromX: from.x, fromUp: from.up, x: from.x, y: from.up, toX: spread(r.i + (r.kind === 'friend' ? 0 : 4), a, b), face: 1, warm: false, sat: false, hopT: Infinity });
            return r;
        },
        /** Ya está con él, sin haberlo visto salir (práctica, movimiento reducido). */
        settle(W, { who = names, count = 0 } = {}) {
            for (const r of [...friends.filter((f) => who.includes(f.who)), ...mine.slice(0, count)]) {
                if (r.state !== 'gone') continue;
                Object.assign(r, { state: 'along', warm: true, x: spotOf(r, W), v: 0 });
            }
        },
        /** Cada uno en su sitio, sin moverse (movimiento reducido). */
        arrange(W) {
            clock += PACK.sitS;
            for (const r of all()) {
                if (r.state === 'gone') continue;
                Object.assign(r, { state: 'along', warm: true, x: spotOf(r, W), y: 0, spin: 0, v: 0, moving: false });
                r.sat = place === 'camp' && restT < Infinity;
            }
            for (const r of seated) r.x = spotOf(r, W) + (left ?? Infinity);
        },
        /** Vuelve su color. */
        warm(r) {
            r.warm = true;
        },
        /** Ya no hay nada que esquivar: por todo el ancho. Quien faltara por salir entra por la izquierda. */
        wide() {
            place = 'wide';
            for (const r of all()) if (r.state === 'gone') Object.assign(r, { state: 'along', warm: true, x: -halfW - 12 - ((r.i * 37) % 90), v: M.surge });
        },
        /** Se ve el fuego, a `distance` unidades de su sitio. */
        nears(distance) {
            left = Math.max(0, distance);
            if (place !== 'camp') place = 'camp';
        },
        /** Se paran, y se van sentando. */
        rest() {
            left = 0;
            place = 'camp';
            if (restT === Infinity) restT = clock;
        },
        /** De pie otra vez. */
        rise() {
            restT = Infinity;
        },
        /** Se van todos, por la derecha. */
        leave() {
            for (const r of [...all(), ...seated]) {
                if (r.state === 'gone') continue;
                const late = r.kind === 'friend' ? M.friendsS + r.i * M.friendGapS : M.lateS * ((r.i * 0.5698402910 + (r.kind === 'mine' ? 0 : 0.3)) % 1);
                Object.assign(r, { state: 'leaves', late, v: 0, sings: false });
            }
        },
        /** ¿Queda alguien a la vista? */
        get gone() { return [...all(), ...seated].every((r) => r.state === 'gone'); },
        /** Un brinco que corre desde `x`. */
        cheer(x, hops = 1) {
            for (const r of [...all(), ...seated]) if (r.hopT >= M.hopS) jump(r, Math.abs(r.x - x) * M.waveS, hops);
        },
        hopOne: (r, hops = 2) => jump(r, 0, hops),
        /** @param {number} dt @param {{ W: number, flow: number }} view  `flow`: a qué velocidad se va el suelo. */
        advance(dt, view) {
            clock += dt;
            for (const r of all()) step(r, dt, view);
            for (const r of seated) {
                if (r.state === 'sits') r.x = spotOf(r, view.W) + (left ?? Infinity);
                step(r, dt, view);
            }
        },
    };
}
