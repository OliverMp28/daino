// El mapa de la Era glacial (T12.2, doc 13): qué hay, a qué distancia y a qué paso
// cruza la pantalla. Las piezas las dibuja glacierArt.js y su luz, glacierLight.js.
//
// PLANOS, de lejos a cerca: los picos, la orilla helada por la que anda la manada
// (los dos apoyados en el horizonte), el mar con sus icebergs y, delante, la costa.
// Cada plano corre a su paso: el Dino recorre un sitio, no pasa delante de un
// decorado quieto. Un plano se repite cada `period` unidades, y los periodos no
// encajan entre sí: la misma combinación no vuelve en toda la canción.
//
// Puro y sin Pixi: la capa, la portada de los niveles y el guardián leen lo mismo.

import { GLACIER_INKS, floes, frozenRunner, iceArch, iceCoast, iceShelf, iceberg, peakRange, ribcage } from './glacierArt.js';
import { GLACIER_LIGHT, herdColors } from './glacierLight.js';
import { lane, pieceBook } from './landKit.js';
import { HERD_POSES, MAMMOTH_INKS, mammothRows } from './mammothArt.js';
import { cue } from './storyBeats.js';

/** Desde que la cría se cae hasta que siguen todos juntos, el mar se queda abierto: es lo que hay que ver. */
const OPEN_ICE = Object.freeze({ above: 118, hours: Object.freeze([Object.freeze([17.75, 30])]) });

/** Los planos (landKit.js explica cada campo). */
const GLACIER_LANES = Object.freeze({
    peaks: lane({ lift: 118, parallax: 0.016, haze: 0.34, period: 1680, mist: { amount: 0.7, reach: 80 }, items: [['peaks', 0]] }),
    shelf: lane({ lift: 112, parallax: 0.03, haze: 0.36, period: 1200, mist: { amount: 0, reach: 1 }, items: [['shelf', 0]] }),
    sea: lane({
        lift: 82, parallax: 0.06, haze: 0.18, period: 4300, mist: { amount: 0.2, reach: 60 }, reflect: true, yields: OPEN_ICE,
        items: [['floesA', 150], ['bergWide', 560], ['arch', 860], ['bergSmall', 1290], ['floesB', 1500], ['bergTall', 1800], ['bergSmall', 2030], ['frozen', 2350], ['floesA', 2660], ['arch', 3000], ['bones', 3460], ['bergWide', 3900]],
    }),
    coast: lane({
        lift: 34, parallax: 0.115, haze: 0, period: 6100, mist: { amount: 0, reach: 1 }, reflect: true, yields: OPEN_ICE,
        // Antes de que la cría se caiga se pasa por delante de la cueva de la lumbre: la hay esa
        // tarde en todas las canciones, y ya ha quedado atrás cuando empieza lo otro.
        cameo: Object.freeze({ piece: 'haven', by: 17.75, clearOf: (W) => Math.max(0, calfOut(W) - 30) }),
        items: [['haven', 190], ['floesB', 1080], ['bergSmall', 1500], ['point', 1950], ['floesA', 2560], ['forest', 3100], ['bergWide', 3900], ['floesB', 4300], ['bergSmall', 4800], ['floesA', 5300]],
    }),
});

const glacierPiece = pieceBook('glaciar', {
    peaks: () => peakRange({ width: 840, seed: 5, peaks: [[74, 62, 1.7], [196, 96, 1.75], [306, 52, 1.6], [414, 80, 1.8], [520, 48, 1.6], [628, 108, 1.7], [742, 66, 1.8], [806, 44, 1.5]] }),
    shelf: () => iceShelf(600, 3),
    // El abrigo: tres pinos en la nieve, la meseta con su cueva (y su lumbre) y, delante, una repisa de hielo.
    haven: () => iceCoast({
        width: 334, seed: 7, shelves: [
            { x0: 132, x1: 292, up: 66, field: 15, wall: 'rock', long: 22, tufts: [156, 268], cave: { x: 184, w: 48, h: 36, up: 14 } },
            { x0: 0, x1: 168, up: 44, field: 27, wall: 'rock', long: 26, pines: [[38, 92, 10], [84, 64, 19], [126, 42, 13]], tufts: [62] },
            { x0: 150, x1: 333, up: 14, field: 13, long: 11, shade: 2 },
        ],
    }),
    // Un bosque sobre un banco de hielo.
    forest: () => iceCoast({
        width: 270, seed: 31, shelves: [
            { x0: 34, x1: 232, up: 50, field: 24, wall: 'rock', long: 20, pines: [[62, 58, 19], [92, 88, 12], [130, 62, 18], [160, 78, 9], [198, 48, 16]] },
            { x0: 0, x1: 96, up: 34, field: 17, long: 14, pines: [[24, 46, 9], [66, 34, 6]] },
            { x0: 184, x1: 269, up: 32, field: 15, long: 14, pines: [[236, 40, 7]] },
        ],
    }),
    // Un cabo alto con un pino solo.
    point: () => iceCoast({
        width: 180, seed: 53, shelves: [
            { x0: 44, x1: 142, up: 64, field: 16, wall: 'rock', long: 26, pines: [[104, 56, 8]] },
            { x0: 0, x1: 84, up: 35, field: 15, long: 16, tufts: [30] },
            { x0: 112, x1: 179, up: 33, field: 14, long: 14, pines: [[152, 38, 6]] },
        ],
    }),
    // Un banco bajo con los huesos de algo enorme.
    bones: () => withStamp(iceCoast({ width: 150, seed: 77, shelves: [{ x0: 0, x1: 149, up: 16, field: 13, long: 9, pines: [[126, 34, 7]] }] }), ribcage(), 38, 21),
    arch: () => iceArch({ width: 176, height: 128, seed: 3 }),
    bergWide: () => iceberg({ width: 92, height: 36, tilt: 0.42, seed: 12 }),
    bergTall: () => iceberg({ width: 62, height: 56, tilt: -0.35, seed: 18 }),
    bergSmall: () => iceberg({ width: 40, height: 14, tilt: -0.3, seed: 15 }),
    // Alguien como Daino, que dejó de correr.
    frozen: () => iceberg({ width: 104, height: 62, tilt: 0.18, seed: 21, frozen: frozenRunner() }),
    floesA: () => floes(150, 4),
    floesB: () => floes(110, 9),
});

/** Una pieza con otra encima (`up`: filas sobre el agua). */
function withStamp(base, rows, x0, up0) {
    const height = Math.max(base.height, up0 + rows.length);
    const g = Array.from({ length: height }, (_, y) => (y < height - base.height ? new Array(base.width).fill('.') : [...base.rows[y - (height - base.height)]]));
    rows.forEach((r, j) => [...r].forEach((c, i) => {
        if (c !== '.' && x0 + i < base.width) g[height - up0 - rows.length + j][x0 + i] = c;
    }));
    return Object.freeze({ ...base, height, rows: Object.freeze(g.map((r) => r.join(''))) });
}

/** @type {import('./landKit.js').Land} */
export const ICE_LAND = Object.freeze({
    id: 'glacier',
    lanes: GLACIER_LANES,
    piece: glacierPiece,
    inks: GLACIER_INKS,
    light: GLACIER_LIGHT,
    /** El reflejo en el agua: qué tintas son claras, y cuánto llevan de qué material. */
    reflection: Object.freeze({ inks: 'SmsLIQ', light: Object.freeze(['ice', 0.42]), dark: Object.freeze(['iceDeep', 0.5]) }),
    /** Lo que late con la música (efecto 'ridgePulse'), en vez del filo de las crestas. */
    pulse: 'snow',
    /** Para el guardián: cuánto pesa cada material al buscar la mancha más clara, y el tono de fondo. */
    bright: Object.freeze({ snow: 1, snowMid: 0.72, iceLight: 0.7, snowShade: 0.5, snowDeep: 0.35, ice: 0.5, stone: 0.42, iceMid: 0.3, rock: 0.22, rockMid: 0.18, iceDeep: 0.08, wood: 0.08, pine: 0.08, ghost: 0.05 }),
    deep: 'iceDeep',
});

/**
 * La historia del hielo, para CUALQUIER canción, sin una palabra. Cuándo pasa cada cosa lo
 * dice la hora del cielo (la pone la canción: skyClock.js); cuánto dura y a qué paso, lo que
 * se cuenta (storyBeats.js, walker.js):
 *
 *   together   de día cruzan el horizonte juntos; la cría va la última y se entretiene
 *   stumble    al ponerse el sol se cae en la nieve, y nadie lo ve
 *   parting    se levanta, corre, llama; los demás siguen y la nevada se los traga
 *   alone      de noche: anda cabizbaja, llama, escucha, se tumba. No contesta nadie
 *   heard      antes del alba, una voz desde la niebla. Levanta la cabeza y contesta
 *   return     la madre sale de la niebla hacia ella, y ella echa a correr
 *   reunion    la madre la toca con la trompa; llegan los demás
 *   onward     siguen todos juntos, y la cría ya no va la última: va en medio
 *
 * Hasta el T12.9 el sitio de cada uno salía de la hora del cielo: con una noche corta se
 * cruzaban la pantalla corriendo y no se entendía que se había perdido (playtest).
 */
const ICE_BEATS = Object.freeze([
    { id: 'together', hour: 0 },
    { id: 'stumble', hour: 17.75, minS: 2.6 },
    { id: 'parting', hour: 18.05, minS: 5 },
    { id: 'alone', hour: 19.6, minS: 5 },
    { id: 'heard', hour: 27.4, minS: 2.8 },
    { id: 'return', hour: 28, minS: 3 },
    { id: 'reunion', hour: 28.3, minS: 4.6 },
    { id: 'onward', hour: 28.6 },
].map(Object.freeze));

/**
 * Dónde va cada uno, desde el sitio de la primera (en fracción del ancho; de ida y de vuelta).
 * Al final la cría va por delante de su madre.
 */
const FAMILY = Object.freeze({
    out: Object.freeze({ at: 0.66, second: -128, mother: -250, calf: -322 }),
    home: Object.freeze({ at: 0.8, second: -126, calf: -204, mother: -302 }),
});
/** Dónde va la cría de día, y donde se cae. */
const calfOut = (W) => FAMILY.out.at * W + FAMILY.out.calf;
/** Dónde espera la cría cuando está sola, en fracción del ancho. */
const ALONE_AT = 0.46;
/** A qué distancia de la cría sale la madre de la niebla, y la que hay entre las dos al tocarse. */
const MIST = 320;
const TOUCH = 46;
/** Hasta dónde deja ver la nevada mientras se alejan, en fracción del ancho: ahí empieza a taparlos, y ahí ya no están. */
const SNOWED = Object.freeze([0.8, 0.98]);

/** La cría, de día: cada tanto se queda mirando algo y luego corre a pasitos para no perderlos. */
const DAWDLE = Object.freeze({ everyS: 13, from: 8.4, to: 10.4, until: 12.4 });
/** Lo que hace cuando ve que se van, y luego en bucle. */
const LEFT_BEHIND = Object.freeze({ onceS: 6.6, loopS: 7, cues: Object.freeze([[0, 'stand'], [0.9, 'run'], [3.3, 'call'], [5.2, 'stand'], [6.6, 'run'], [9.4, 'call'], [11.6, 'stand']]) });
/** Sola: segundos y postura; `back`, mirando por donde vino. */
const SOLITUDE = Object.freeze({ loopS: 20, cues: Object.freeze([[0, 'stand'], [0.7, 'call'], [2.7, 'stand'], [4, 'sad'], [10, 'stand'], [10.8, 'back'], [12, 'down'], [15.4, 'stand'], [16, 'sad']]) });

const hopping = (t, high) => high * Math.abs(Math.sin((t / 0.36) * Math.PI));
const BACK = Object.freeze({ mother: 0, second: 1, lead: 2, calf: 3 });

/** Los que siguen adelante sin darse cuenta y vuelven a por ella. */
const grown = (role, phase) => Object.freeze({
    who: 'adult', phase, role,
    act({ beat, s, W, people }, want, self) {
        const calf = people[BACK.calf];
        const dx = (lane) => lane.at * W + (role === 'lead' ? 0 : lane[role]);
        if (beat === 'together') {
            want.x = dx(FAMILY.out);
            want.pose = 'walk';
        } else if (beat === 'stumble' || beat === 'parting') {
            want.x = 1.5 * W + dx(FAMILY.out);
            want.pose = 'walk';
            want.busy = true;
            const gone = ((self.x ?? 0) / W - SNOWED[0]) / (SNOWED[1] - SNOWED[0]);
            want.sight = beat === 'stumble' ? 1 : 1 - Math.max(0, Math.min(1, gone));
        } else if (beat === 'alone' || (role !== 'mother' && (beat === 'heard' || beat === 'return'))) {
            // La nevada se cierra: ya no se ve a nadie.
            want.sight = 0;
            want.pose = 'walk';
            want.x = self.hidden ? W + 20 : 1.5 * W;
            want.place = true;
        } else if (role === 'mother') {
            const apart = (self.x ?? 0) - (calf.x ?? 0);
            if (beat === 'heard') {
                // Se la oye antes de verla.
                want.sight = 0;
                want.x = Math.min(W - self.w - 6, (calf.x ?? 0) + MIST);
                want.place = true;
                want.face = -1;
                want.firm = true;
                want.voice = s < 1.4;
                want.pose = 'call';
                return;
            }
            want.busy = true;
            if (beat === 'return' || (beat === 'reunion' && apart > TOUCH + 14)) {
                want.x = (calf.x ?? 0) + TOUCH;
                want.pose = apart > TOUCH + 14 ? 'walk' : 'hug';
                want.face = -1;
                want.firm = true;
            } else if (beat === 'reunion' || (beat === 'onward' && s < 1.6)) {
                want.pose = 'hug';
                want.face = -1;
                want.firm = true;
            } else {
                // La deja pasar delante.
                want.busy = false;
                want.x = dx(FAMILY.home);
                want.pose = apart > -50 && s < 9 ? 'stand' : 'walk';
                want.firm = true;
                want.face = 1;
            }
        } else if (beat === 'reunion') {
            // Salen de la niebla detrás de ella, y llaman.
            const at = (people[BACK.mother].x ?? 0) + (role === 'second' ? 118 : 236);
            const near = s > 1 && (self.x ?? 0) - at < 40;
            want.place = s < 0.2;
            want.x = want.place ? at + 110 : at;
            want.pose = near ? 'call' : 'walk';
            want.voice = near;
            want.face = -1;
            want.firm = true;
        } else {
            want.x = dx(FAMILY.home);
            want.pose = 'walk';
        }
    },
});

/** La que se queda atrás. */
const lost = Object.freeze({
    who: 'calf', phase: 0.4, role: 'calf',
    act({ beat, s, W, clock, people }, want, self) {
        const mother = people[BACK.mother];
        want.x = ALONE_AT * W;
        want.busy = true;
        if (beat === 'together') {
            const t = clock % DAWDLE.everyS;
            want.busy = false;
            want.x = calfOut(W);
            want.pose = t < DAWDLE.from || t > DAWDLE.until ? 'walk' : t < DAWDLE.to ? 'stand' : 'run';
            if (want.pose === 'run') want.hop = hopping(t, 5);
        } else if (beat === 'stumble') {
            want.x = calfOut(W);
            want.pose = s < 3.4 ? 'down' : 'stand';
            want.face = 1;
            want.firm = true;
        } else if (beat === 'parting') {
            const L = LEFT_BEHIND;
            want.pose = cue(L.cues, s < L.onceS ? s : L.onceS + ((s - L.onceS) % L.loopS));
            want.face = 1;
            if (want.pose === 'run') want.hop = hopping(s, 5);
        } else if (beat === 'alone') {
            const pose = cue(SOLITUDE.cues, s % SOLITUDE.loopS);
            want.pose = pose === 'back' ? 'stand' : pose;
            want.face = pose === 'back' ? -1 : 1;
            want.gait = 'sad';
        } else if (beat === 'heard') {
            // Levanta la cabeza: ha oído algo. Y contesta.
            want.x = self.x;
            want.pose = s > 1.5 && s < 3.4 ? 'call' : 'stand';
            want.face = 1;
            want.firm = true;
        } else if (beat === 'return' || beat === 'reunion') {
            const apart = (mother.x ?? 0) - (self.x ?? 0);
            want.x = (mother.x ?? 0) - TOUCH;
            want.pose = beat === 'return' && apart > TOUCH + 12 ? 'run' : 'stand';
            want.face = 1;
            want.firm = true;
            if (want.pose === 'run') want.hop = hopping(s, 6);
            else if (beat === 'reunion' && s < 1.44) want.hop = hopping(s, 12);
        } else {
            want.x = FAMILY.home.at * W + FAMILY.home.calf;
            want.pose = 'walk';
            want.busy = false;
        }
        want.voice = want.pose === 'call';
    },
});

/** Quién anda por la orilla (Wanderers.js), de atrás adelante. */
export const ICE_HERD = Object.freeze({
    id: 'mammoth',
    footing: 'iceShelf',
    lift: GLACIER_LANES.shelf.lift,
    parallax: GLACIER_LANES.shelf.parallax,
    /** Los pies, en la nieve de la orilla. */
    sink: 2,
    inks: MAMMOTH_INKS,
    rows: mammothRows,
    poses: HERD_POSES,
    /** Segundos por fotograma del paso: los grandes andan despacio; la cría, a pasitos. */
    stepS: Object.freeze({ adult: 0.3, calf: 0.2 }),
    beats: ICE_BEATS,
    strides: Object.freeze({
        adult: Object.freeze({ walk: Object.freeze({ ahead: 28, back: 74, cruise: 34 }) }),
        calf: Object.freeze({
            walk: Object.freeze({ ahead: 40, back: 40, cruise: 34 }),
            run: Object.freeze({ ahead: 72, back: 72, cruise: 52 }),
            sad: Object.freeze({ ahead: 24, back: 20, cruise: 34 }),
        }),
    }),
    slack: 0.2,
    /** De dónde sale su voz, en celdas desde el centro y desde los pies. */
    voice: Object.freeze({ tone: 'tusk', adult: Object.freeze([19, 29]), calf: Object.freeze([12, 18]) }),
    caller: Object.freeze({ who: Object.freeze(['adult', 'calf']), pose: 'call', mouth: Object.freeze({ adult: Object.freeze([19, 31]), calf: Object.freeze([12, 19]) }) }),
    /** Con la trompa en alto, uno detrás de otro; la cría, además, brinca. */
    greet: Object.freeze({ adult: Object.freeze({ pose: 'call', voice: true }), calf: Object.freeze({ pose: 'call', voice: true, hop: 9 }) }),
    colors: (state) => herdColors(state),
    /** Para el guardián: su parte más clara que es masa y hasta dónde llegan. */
    body: 'lit',
    reach: 80,
    actors: Object.freeze([grown('mother', 0.61), grown('second', 0.33), grown('lead', 0), lost]),
});

/** Lumbre de la cueva: se enciende al caer la tarde (elevación del sol, en grados) y tiembla. */
export const HEARTH = Object.freeze({ onAtElev: 32, fullAtElev: 23, color: 0xff8a3c, wall: 0.8, halo: 0.2, dark: Object.freeze({ color: 0x1a1030, amount: 0.86 }), frameS: 0.13 });
