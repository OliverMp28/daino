// El mapa de la Prehistoria (T12.5, doc 13): el valle de Daino. Qué hay, a qué
// distancia y a qué paso cruza la pantalla; y lo que pasa allí esa noche.
//
// LA HISTORIA. Aquí empezó todo: es la noche que cayó la Gran Roca. La canción la vuelve
// a contar con la hora del cielo, sin una palabra:
//
//   de día         los cuellilargos comen a la orilla y el volcán humea;
//   al atardecer   una luz crece en el cielo y todos levantan la cabeza;
//   el clímax      la Roca cae detrás de los montes, el volcán estalla y todo el mundo
//                  echa a correr en la misma dirección que Daino;
//   al alba        el día no vuelve: cielo rojo, ceniza y el volcán ardiendo. Los grandes se han
//                  ido, pero por la orilla vienen a su encuentro.
//
// Puro y sin Pixi: las capas (Valley.js, Dinosaurs.js, Rock.js), la portada y el guardián
// leen lo mismo.

import { DINOSAUR_INKS, DINOSAUR_POSES, dinosaurRows } from './dinosaurArt.js';
import { earthBank, islet } from './earthArt.js';
import { lane, pieceBook } from './landKit.js';
import { SETTLED_S } from './storyBeats.js';
import { VALLEY_INKS, canopy, grassShore, lilies, volcanoRange } from './valleyArt.js';
import { VALLEY_LIGHT, dinosaurColors } from './valleyLight.js';

/** Despejado cuando cae la Roca, y al alba, cuando vienen a su encuentro. */
const OPEN_SHORE = Object.freeze({ above: 124, hours: Object.freeze([Object.freeze([19.4, 19.9]), Object.freeze([28.6, 32])]) });

const LANES = Object.freeze({
    // Los montes no corren con el mundo: el volcán tiene que estar en su sitio cuando
    // estalla, en todos los intentos.
    range: lane({ lift: 116, haze: 0.28, period: 1600, pin: { piece: 'range', at: 0.64, perHour: -9 }, mist: { amount: 0.7, reach: 80 }, items: [['range', 0]] }),
    jungle: lane({ lift: 110, parallax: 0.02, haze: 0.3, period: 1280, mist: { amount: 0.4, reach: 44 }, items: [['canopy', 0]] }),
    shore: lane({ lift: 112, parallax: 0.03, haze: 0.24, period: 1200, items: [['shore', 0]] }),
    lagoon: lane({
        lift: 80, parallax: 0.06, haze: 0.14, period: 4500, mist: { amount: 0.16, reach: 60 }, reflect: true, yields: OPEN_SHORE,
        items: [['padsA', 120], ['isletTall', 620], ['padsB', 980], ['isletLow', 1360], ['padsA', 1720], ['isletPair', 2180], ['padsB', 2620], ['isletTall', 3060], ['padsA', 3420], ['isletLow', 3960]],
    }),
    bank: lane({
        lift: 32, parallax: 0.115, haze: 0, period: 6300, reflect: true, yields: OPEN_SHORE,
        items: [['cliff', 60], ['padsA', 800], ['ferns', 1240], ['padsB', 1760], ['grove', 2200], ['padsA', 2860], ['nest', 3300], ['padsB', 3900], ['cape', 4300], ['padsA', 4980], ['ferns', 5440]],
    }),
});

const piece = pieceBook('valle', {
    range: () => volcanoRange({ width: 800, seed: 5, hills: [[52, 42, 110], [168, 62, 120], [266, 36, 84], [508, 40, 92], [606, 58, 116], [716, 36, 90]], volcano: { x: 380, h: 104, half: 150, mouth: 12 }, clouds: [[96, 96, 40], [226, 80, 34], [300, 116, 26], [486, 84, 38], [566, 104, 24], [668, 88, 44], [762, 114, 28]] }),
    canopy: () => canopy(640, 3),
    shore: () => grassShore(600, 3),
    // El acantilado de las palmeras grandes.
    cliff: () => earthBank({ width: 252, seed: 7, steps: [[74, 42], [196, 58], [251, 19]], palms: [{ x: 42, h: 66, lean: 8, reach: 42 }, { x: 96, h: 38, lean: -5, reach: 30 }], ferns: [[16, 18], [72, 15], [132, 16], [216, 14]], bushes: [[8, 13], [64, 15], [118, 14], [150, 17], [184, 12], [206, 9]] }),
    grove: () => earthBank({ width: 214, seed: 31, steps: [[60, 26], [150, 38], [213, 24]], palms: [{ x: 30, h: 48, lean: -6, reach: 32 }, { x: 88, h: 70, lean: 7, reach: 42 }, { x: 156, h: 44, lean: 5, reach: 30 }], ferns: [[56, 16], [120, 17], [188, 14]], bushes: [[12, 11], [52, 13], [70, 16], [108, 12], [138, 15], [172, 11]] }),
    // Los huevos que alguien dejó.
    nest: () => earthBank({ width: 176, seed: 53, steps: [[48, 22], [130, 34], [175, 18]], palms: [{ x: 26, h: 40, lean: 6, reach: 28 }], ferns: [[52, 14], [146, 16]], bushes: [[12, 10], [44, 12], [66, 9], [136, 13], [160, 10]], nest: 96 }),
    cape: () => earthBank({ width: 190, seed: 77, steps: [[50, 30], [120, 54], [189, 30]], palms: [{ x: 132, h: 52, lean: -8, reach: 34 }], ferns: [[24, 16], [76, 15], [170, 14]], bushes: [[14, 11], [58, 13], [84, 16], [116, 12], [162, 10]] }),
    ferns: () => earthBank({ width: 130, seed: 91, steps: [[129, 16]], palms: [{ x: 96, h: 32, lean: 4, reach: 24 }], ferns: [[20, 17], [46, 21], [72, 16], [116, 13]], bushes: [[12, 9], [34, 12], [60, 14], [84, 10], [110, 11]] }),
    isletTall: () => islet({ width: 82, height: 12, seed: 4, palms: [{ x: 38, h: 38, lean: 6, reach: 27 }], ferns: [[62, 11], [16, 10]], bushes: [[24, 8], [54, 9]] }),
    isletPair: () => islet({ width: 100, height: 12, seed: 14, palms: [{ x: 32, h: 34, lean: -5, reach: 24 }, { x: 64, h: 27, lean: 5, reach: 21 }], ferns: [[84, 10]], bushes: [[16, 7], [48, 9], [76, 8]] }),
    isletLow: () => islet({ width: 60, height: 8, seed: 24, ferns: [[36, 13]], bushes: [[14, 7], [28, 9], [46, 8]] }),
    padsA: () => lilies(150, 4),
    padsB: () => lilies(110, 9),
});

/** @type {import('./landKit.js').Land} */
export const VALLEY_LAND = Object.freeze({
    id: 'valley',
    lanes: LANES,
    piece,
    inks: VALLEY_INKS,
    light: VALLEY_LIGHT,
    reflection: Object.freeze({ inks: 'LPlGEMTSR', light: Object.freeze(['leaf', 0.3]), dark: Object.freeze(['leafShade', 0.5]) }),
    /** Lo que late con la música es la lava. */
    pulse: 'lava',
    bright: Object.freeze({ cloud: 1, cloudShade: 0.7, shell: 1, grassLight: 0.7, leafLight: 0.6, earthMid: 0.3, rockLight: 0.5, grass: 0.62, earth: 0.4, leaf: 0.5, rock: 0.4, trunk: 0.38, grassShade: 0.3, lava: 0.3, earthShade: 0.2, rockShade: 0.2, leafShade: 0.16 }),
    deep: 'leafShade',
});

/** Con la primera luz. */
const DAWN_HOUR = 28.9;

/**
 * Los momentos de esa noche (storyBeats.js). La Roca cae a su hora exacta, con el clímax; lo
 * que viene después va en segundos: nadie huye más deprisa porque la noche sea corta.
 */
export const VALLEY_BEATS = Object.freeze([
    { id: 'calm', hour: 0 },
    { id: 'watch', hour: 18.35 },
    { id: 'fell', hour: 19.5, minS: 6 },
    { id: 'dawn', hour: DAWN_HOUR, before: Object.freeze({ hour: 30.6, leadS: 8 }) },
].map(Object.freeze));

/** Lo que lleva cayendo la Roca, para lo que la sigue (Rock.js, Valley.js): segundos desde el golpe, sin más momentos. */
export const FALL_BEATS = Object.freeze(VALLEY_BEATS.filter((b) => b.id === 'calm' || b.id === 'fell'));

/** Cuánto arde el volcán, por la hora: humea de día y, cuando cae la Roca, estalla y ya no se apaga (con la onda: `IMPACT.reachS`). */
export const ERUPTION = Object.freeze([[12, 0.05], [17.25, 0.1], [18.85, 0.28], [19.52, 0.34], [19.75, 1], [26, 0.85], [30, 0.72], [31.2, 0.7]]);

/**
 * La Gran Roca. `path`: por dónde cae, en fracción del ancho y del alto del cielo (1, el
 * horizonte); `along`: por dónde va a cada hora; `size`: su radio, en píxeles del arte.
 * `glow`: el resplandor de donde cayó. Un solo destello, y una brasa que se queda.
 */
export const ROCK = Object.freeze({
    path: Object.freeze({ from: Object.freeze([0.7, 0.13]), to: Object.freeze([0.3, 1.06]), sag: 0.16 }),
    along: Object.freeze([[14.6, 0], [17.25, 0.14], [18.85, 0.4], [19.25, 0.58], [19.5, 1]]),
    size: Object.freeze([[14.6, 1.4], [17.25, 2.4], [18.85, 5], [19.5, 10]]),
    glow: Object.freeze([[19.46, 0], [19.56, 1], [19.95, 0.62], [21.5, 0.42], [29, 0.34], [31, 0.3]]),
});

/**
 * El golpe, en segundos desde que cae (Rock.js). `reachS`: lo que tarda la onda en llegar al
 * volcán y a la orilla; hasta entonces todos siguen mirando.
 */
export const IMPACT = Object.freeze({
    reachS: 0.9,
    /** El haz: lo que tarda en llegar arriba, en empezar a apagarse y en irse. */
    beam: Object.freeze({ riseS: 0.16, holdS: 0.7, lifeS: 4.2 }),
    /** La onda: medio anillo de brasas, de `from` a `to` unidades. */
    ring: Object.freeze({ dots: 54, from: 24, to: 720, flat: 0.46, lifeS: 2.5 }),
    /** Piedras ardiendo: velocidad hacia arriba y a los lados. */
    ejecta: Object.freeze({ count: 18, up: Object.freeze([150, 350]), side: 210, gravity: 190 }),
    /** La columna: cuántas bocanadas, alto del tronco, la copa y lo que tarda en crecer; `thin`, cuánta queda a cada hora. */
    column: Object.freeze({ puffs: 40, stem: 168, cap: Object.freeze([92, 34]), growS: 6.5, thin: Object.freeze([[28, 1], [31, 0.85]]) }),
    /** El suelo tiembla al llegar la onda: unidades, y segundos que tarda en calmarse. */
    quake: Object.freeze({ depth: 5, lifeS: 1.3 }),
    /** A partir de aquí solo queda la columna. */
    endS: 6,
});

// ---------- Quién anda por la orilla ----------

/** El sitio de cada uno en la orilla, en fracción del ancho: comiendo, y al volver con el día. */
const HOME = Object.freeze({ giants: 0.43, horned: 0.8, kin: 0.83 });
/** Segundos que esperan los tricornios fuera de la vista antes de pasar a su lado, y entre una vez y otra. */
const COMPANY = Object.freeze({ firstS: 2, everyS: 9 });

/** Deja a medias una cosa y empieza otra. */
function begin(self, task, clock) {
    if (self.task === task) return;
    self.task = task;
    self.since = clock;
}

/** Los cuellilargos: comen, miran al cielo cuando la Roca se acerca y echan a correr. No vuelven. */
const giant = (who, dx, phase, returns = false) => Object.freeze({
    who, phase,
    act({ beat, s, W, clock }, want, self) {
        want.x = HOME.giants * W + dx;
        const t = clock + phase * 21;
        if (beat === 'calm') want.pose = t % 15 < 10 ? 'graze' : 'stand';
        else if (returns && beat === 'dawn') {
            // Vuelven andando, y en cuanto llegan se ponen a comer.
            begin(self, 'back', clock);
            want.pose = Math.abs((self.x ?? W) - want.x) > 8 ? 'walk' : t % 15 < 10 ? 'graze' : 'stand';
        }
        else if (beat === 'watch') {
            want.pose = s > phase * 1.6 ? 'look' : 'graze';
        } else if (beat === 'fell' && s < IMPACT.reachS + phase * 0.5) {
            begin(self, 'flee', clock);
            want.pose = 'look';
            want.firm = want.busy = true;
        } else if (self.task === 'flee' && !self.hidden) {
            // Hasta perderse de vista, aunque la noche haya acabado antes.
            want.pose = 'run';
            want.busy = true;
            want.x = 1.6 * W;
        } else {
            // Ya no están (y quien empieza a mitad no los encuentra).
            begin(self, 'gone', clock);
            want.x = W + 60;
            want.place = true;
        }
    },
});

/** Al trote, en unidades por segundo. */
const TROT = 80;

/** Los tricornios: salen los primeros, y más tarde pasan corriendo a la par de Daino, si les da tiempo antes del alba. */
const horned = (dx, phase) => Object.freeze({
    who: 'horned', phase,
    act({ beat, s, W, clock, until }, want, self) {
        want.x = HOME.horned * W + dx;
        if (beat === 'calm' || beat === 'watch') return;
        want.busy = true;
        want.x = 1.5 * W;
        if (beat === 'fell' && s < IMPACT.reachS * 0.7 + phase * 0.3) {
            begin(self, 'flee', clock);
            want.pose = 'stand';
        } else if (self.task === 'flee' || self.task === 'pass') {
            // Primero huyen; después, a su lado. Con el día, al paso.
            want.pose = self.task === 'flee' ? 'run' : beat === 'fell' ? 'trot' : 'walk';
            if (self.hidden && (self.x ?? 0) > 0) begin(self, self.task === 'flee' ? 'wait' : 'rest', clock);
        } else {
            want.x = dx - self.w - 10;
            want.place = true;
            const room = until === null || until(DAWN_HOUR) > (W + 2 * self.w) / TROT;
            if (beat === 'fell' && room && clock - self.since > (self.task === 'wait' ? COMPANY.firstS : COMPANY.everyS)) begin(self, 'pass', clock);
        }
    },
});

/** Los que vuelan: planean con él; cuando cae la Roca, huyen. `every`, los segundos de una vuelta a otra. */
const flyer = (dx, up, phase, startS, returns = false) => Object.freeze({
    who: 'flyer', phase,
    act({ beat, s, W, clock }, want, self) {
        want.air = true;
        want.busy = true;
        want.up = up + 14 * Math.sin(clock * 0.5 + phase * 6);
        if (beat === 'fell' && s < IMPACT.reachS * 0.5) begin(self, 'flee', clock);
        else if (self.hidden && beat !== 'fell') begin(self, '', clock);
        want.pose = self.task === 'flee' && clock - self.since > IMPACT.reachS * 0.5 ? 'run' : 'walk';
        want.x = 1.4 * W;
        // Después de la Roca no queda ninguno en el cielo.
        const empty = (beat === 'dawn' && !returns) || (beat === 'fell' && s > 2);
        if (self.hidden && ((self.x ?? W) > 0 || clock < startS || empty)) {
            want.x = -self.w - 6 + dx;
            want.place = true; // y sale volando en cuanto deja de esperar
        }
    },
});

/**
 * Los suyos: con la primera luz vienen andando a su encuentro por la orilla, uno lo llama y
 * siguen con él. Llegan antes de que acabe la canción y sin correr: aparecer de golpe y dando
 * saltos, con el nivel ya superado, parecía un fallo (playtest).
 */
const kin = (dx, phase, first) => Object.freeze({
    who: 'kin', phase,
    act({ beat, s, W, ground, clock }, want, self) {
        want.busy = true;
        if (beat !== 'dawn') {
            want.x = W + 14 + dx;
            want.place = true;
            return;
        }
        const home = HOME.kin * W + dx;
        const arrived = (self.x ?? W) - home < 6;
        want.x = home;
        want.face = -1;
        if (s < 7 && !arrived) {
            want.pose = 'walk';
            return;
        }
        begin(self, 'met', clock);
        const t = s < SETTLED_S ? clock - self.since - phase : Infinity;
        want.voice = first && t > 0 && t < 1.6;
        // Un brinco, y ya.
        if (t > 0.3 && t < 0.7) want.hop = (first ? 14 : 7) * Math.sin(((t - 0.3) / 0.4) * Math.PI);
        if (want.hop > 2) want.pose = 'jump';
        else if (t > 3 && ground > 8) want.pose = 'walk';
        if (t > 3) want.busy = false;
    },
});

/** Las siluetas del valle (Wanderers.js), de atrás adelante. */
export const VALLEY_CAST = Object.freeze({
    id: 'dinosaur',
    footing: 'valleyShore',
    lift: LANES.shore.lift,
    parallax: LANES.shore.parallax,
    sink: 2,
    inks: DINOSAUR_INKS,
    rows: dinosaurRows,
    poses: DINOSAUR_POSES,
    stepS: Object.freeze({ giant: 0.34, young: 0.24, horned: 0.24, flyer: 0.16, kin: 0.16 }),
    beats: VALLEY_BEATS,
    strides: Object.freeze({
        giant: Object.freeze({ walk: Object.freeze({ ahead: 44, back: 40, cruise: 50 }), run: Object.freeze({ ahead: 118, back: 60, cruise: 78 }) }),
        young: Object.freeze({ walk: Object.freeze({ ahead: 46, back: 40, cruise: 40 }), run: Object.freeze({ ahead: 122, back: 60, cruise: 74 }) }),
        horned: Object.freeze({ walk: Object.freeze({ ahead: 40, back: 40, cruise: 40 }), trot: Object.freeze({ ahead: TROT, back: 60, cruise: 62 }), run: Object.freeze({ ahead: 132, back: 60, cruise: 82 }) }),
        flyer: Object.freeze({ walk: Object.freeze({ ahead: 46, back: 40, cruise: 52 }), run: Object.freeze({ ahead: 196, back: 60, cruise: 110 }) }),
        kin: Object.freeze({ walk: Object.freeze({ ahead: 40, back: 66, cruise: 36 }) }),
    }),
    slack: 0.15,
    voice: Object.freeze({ tone: 'horn', kin: Object.freeze([9, 17]) }),
    greet: Object.freeze({
        giant: Object.freeze({ pose: 'look' }), young: Object.freeze({ pose: 'look', hop: 7 }), horned: Object.freeze({ hop: 8 }),
        flyer: Object.freeze({ hop: 26 }), kin: Object.freeze({ hop: 16 }),
    }),
    /** Los suyos vienen a su encuentro: están dibujados mirando a la izquierda. */
    faces: Object.freeze({ kin: -1 }),
    colors: dinosaurColors,
    body: 'lit',
    reach: 130,
    actors: Object.freeze([
        flyer(0, 486, 0, 3), flyer(-30, 452, 0.4, 26), flyer(-110, 500, 0.7, 26),
        giant('giant', -196, 0.4), giant('giant', 0, 0), giant('young', -84, 0.6),
        horned(0, 0), horned(-128, 0.5),
        kin(104, 0.3, false), kin(50, 0.62, false), kin(0, 0, true),
    ]),
});

/** Los de La primera canción (T21.4): nadie viene a su encuentro por aquí (crewPlan.js), y con el día vuelven los grandes. */
export const FIRST_SONG_CAST = Object.freeze({
    ...VALLEY_CAST,
    actors: Object.freeze([
        flyer(0, 486, 0, 3, true), flyer(-30, 452, 0.4, 26, true), flyer(-110, 500, 0.7, 26, true),
        giant('giant', -196, 0.4, true), giant('giant', 0, 0, true), giant('young', -84, 0.6, true),
        horned(0, 0), horned(-128, 0.5),
    ]),
});
