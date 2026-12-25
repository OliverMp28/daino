// Andar por el fondo como se anda (T12.9). Puro y sin Pixi.
//
// La historia dice adónde quiere ir cada uno y en qué postura (`want`); aquí se decide cómo
// llega: nunca más deprisa que su paso, arrancando y frenando, y con las patas al ritmo del
// suelo que pisa. Hasta el T12.9 la posición salía de la hora del cielo, y en una canción de
// noche corta la manada cruzaba la pantalla patinando a cinco veces su paso (playtest).
//
// El suelo se va hacia la izquierda con el mundo (`ground`): quien se para se queda atrás, y
// quien anda a la par de Daino no se mueve en la pantalla.

/** Unidades por segundo cada segundo: lo que cuesta arrancar y frenar. */
const ACCEL = 170;
/** Con qué ganas se corrige lo que falta para llegar, por segundo: frena al acercarse. */
const EASE = 1.7;
/** Por debajo de `stop` unidades por segundo sobre el suelo se está parado; se echa a andar a partir de `go`. */
const FEET = Object.freeze({ stop: 3, go: 6 });
/** Segundos que tarda la nevada (o la primera luz) en tapar o enseñar a alguien. */
const SIGHT_S = 1.5;
/** Lo que puede pasarse de su cadencia, y lo que baja de ella. */
const CADENCE = Object.freeze({ min: 0.5, max: 1.9 });

/**
 * @typedef {object} Stride  Una manera de andar.
 * @property {number} ahead   Lo más que adelanta en la pantalla, en unidades por segundo.
 * @property {number} back    Y hacia la izquierda.
 * @property {number} cruise  Velocidad sobre el suelo a la que las patas van a su cadencia.
 *
 * @typedef {object} Want
 * @property {number} x          Adónde quiere ir (su borde izquierdo).
 * @property {string} pose       Una manera de andar (de `strides`) o una postura quieta.
 * @property {1 | -1 | 0} face   Hacia dónde mira si está quieto (0: como estaba).
 * @property {boolean} firm      Quieto aunque el mundo se lo lleve lejos de su sitio.
 * @property {string} gait       Cómo vuelve a su sitio cuando se ha quedado atrás.
 * @property {boolean} place     Si no se le ve, se le pone en `x` sin más.
 * @property {number} sight      Cuánto deja ver el aire, [0, 1].
 * @property {boolean} air       No pisa: el suelo no se lo lleva.
 */

export const createWalker = () => ({ x: null, v: 0, face: 1, late: false, moving: false, pose: 'stand', cadence: 1, sight: 1 });

/**
 * Un paso de tiempo.
 *
 * @param {ReturnType<typeof createWalker>} p
 * @param {Want} want
 * @param {{ dt: number, ground: number, strides: Record<string, Stride>, slack: number, settle?: boolean, hidden?: boolean }} ctx
 *   `slack`: cuánto deja que el mundo se lo lleve antes de volver a su sitio; `settle`: no se
 *   llega andando (otro intento); `hidden`: ahora mismo no se le ve.
 */
export function walk(p, want, { dt, ground, strides, slack, settle = false, hidden = false }) {
    const first = p.x === null || settle;
    if (first || (want.place && hidden)) {
        p.x = want.x;
        p.v = 0;
        p.late = false;
        p.moving = want.pose in strides;
        if (first) p.sight = want.sight;
        p.face = want.face || 1;
    }
    const lag = want.x - p.x;
    const flow = want.air ? 0 : ground;
    let { pose } = want;
    if (pose in strides) p.late = false;
    else {
        p.late = !want.firm && Math.abs(lag) > (p.late ? slack * 0.2 : slack);
        if (p.late) pose = want.gait;
    }
    const stride = strides[pose];
    const goal = stride === undefined ? -flow : Math.max(-stride.back, Math.min(stride.ahead, lag * EASE));
    p.v += Math.max(-ACCEL * dt, Math.min(ACCEL * dt, goal - p.v));
    p.x += p.v * dt;
    p.sight += Math.max(-dt / SIGHT_S, Math.min(dt / SIGHT_S, want.sight - p.sight));
    if (stride === undefined) {
        p.pose = pose;
        p.moving = false;
        if (want.face) p.face = want.face;
        return p;
    }
    const step = p.v + flow;
    p.moving = want.air || Math.abs(step) > (p.moving ? FEET.stop : FEET.go);
    // Quien vuela mira hacia donde se corre; los demás, hacia donde pisan.
    if (Math.abs(step) > FEET.go && !want.air) p.face = step > 0 ? 1 : -1;
    p.pose = p.moving ? pose : 'stand';
    p.cadence = Math.max(CADENCE.min, Math.min(CADENCE.max, Math.abs(step) / stride.cruise));
    return p;
}
