// Quien llama, de principio a fin (T18.7): dónde está y qué hace, en segundos de verdad.
//
//   viene      entra corriendo por la izquierda, por detrás de Daino, y se para delante;
//   llama      las cuatro luces salen de la que lleva; se queda esperando;
//   contestado brinca y echa a correr en la misma dirección, hasta perderse por la derecha;
//   sin respuesta, se da la vuelta y se va por donde vino;
//   `stays`    (T21.5) en vez de echar a correr, se queda donde está, y el mundo se lo lleva.
//
// Nadie aparece de la nada ni desaparece: entra y sale por los bordes, y va a su paso
// (el suelo que pisa se va hacia la izquierda con el mundo, `flow`).
//
// Puro y sin Pixi: lo dibuja Kin.js.

export const KIN_MOVE = Object.freeze({
    /** Dónde se para (fracción del ancho) y cuánto deja que el mundo se lo lleve antes de volver, en unidades. */
    spot: 0.36,
    slack: 46,
    /** Unidades por segundo en la pantalla: al venir, corriendo con Daino y al irse. */
    comes: 190,
    along: 88,
    leaves: 100,
    accel: 420,
    /** Los brincos de alegría: cuántos, lo que dura cada uno y lo que sube. */
    hops: 2,
    hopS: 0.34,
    hop: 20,
    /** Velocidad sobre el suelo a la que las patas van a su cadencia, y lo que dura una zancada. */
    cruise: 120,
    strideS: 0.13,
});

/** @typedef {'gone' | 'comes' | 'waits' | 'along' | 'leaves' | 'stays'} KinState */

export function createKinWalk(halfW, M = KIN_MOVE) {
    const me = { /** @type {KinState} */ state: 'gone', x: 0, v: 0, face: 1, hop: 0, moving: false, stride: 0 };
    let hopT = Infinity;
    let hops = 0;

    return {
        me,
        /** Le toca llamar. */
        call() {
            me.state = 'comes';
            me.x = -halfW;
            me.v = M.comes;
            me.face = 1;
            hopT = Infinity;
        },
        /** Se acabó la espera. @param {boolean} heard  Si se le ha contestado. @param {boolean} [stays] */
        answer(heard, stays = false) {
            if (me.state !== 'comes' && me.state !== 'waits') return;
            if (stays) {
                me.state = 'stays';
                return;
            }
            me.state = heard ? 'along' : 'leaves';
            if (heard) {
                hopT = 0;
                hops = M.hops;
            }
        },
        /** Un brinco más, si va corriendo con Daino. */
        cheer() {
            if (me.state !== 'along' || hopT < M.hopS) return;
            hopT = 0;
            hops = 1;
        },
        clear() {
            me.state = 'gone';
        },
        /** @param {number} dt @param {{ W: number, flow: number }} view  `flow`: a qué velocidad se va el suelo que pisa. */
        advance(dt, { W, flow }) {
            if (me.state === 'gone') return me;
            const spot = W * M.spot;
            if (me.state === 'comes' && me.x >= spot) me.state = 'waits';
            if (me.state === 'waits' && me.x < spot - M.slack) me.state = 'comes';
            const goal = { comes: Math.min(M.comes, Math.max(40, (spot - me.x) * 3)), waits: -flow, stays: -flow, along: M.along, leaves: -M.leaves }[me.state];
            me.v += Math.max(-M.accel * dt, Math.min(M.accel * dt, goal - me.v));
            me.x += me.v * dt;
            const step = me.v + flow;
            me.moving = Math.abs(step) > 8;
            if (me.moving) me.face = step > 0 ? 1 : -1;
            // Mientras espera mira hacia Daino, que viene por detrás.
            if ((me.state === 'waits' || me.state === 'stays') && !me.moving) me.face = -1;
            me.stride = me.moving ? (me.stride + (dt / M.strideS) * Math.max(0.6, Math.min(1.5, Math.abs(step) / M.cruise))) % 2 : 0;
            hopT += dt;
            if (hopT >= M.hopS && hops > 1) {
                hops--;
                hopT = 0;
            }
            me.hop = hopT < M.hopS ? M.hop * Math.sin((hopT / M.hopS) * Math.PI) : 0;
            if ((me.state === 'along' && me.x > W + halfW) || ((me.state === 'leaves' || me.state === 'stays') && me.x < -halfW)) me.state = 'gone';
            return me;
        },
    };
}
