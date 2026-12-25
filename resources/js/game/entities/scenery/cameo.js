// Algo que hay que alcanzar a ver ANTES de que se cuente otra cosa (T12.10). Puro y sin Pixi.
//
// La cueva con su lumbre pasaba cuando le tocaba en la vuelta del paisaje, y desde que la
// costa cede el paso a la historia (clearing.js) no volvía a salir. Una pieza con cita
// (`cameo`, landKit.js) sale del borde derecho en el momento justo para haber pasado de largo
// cuando empiece lo siguiente. Cuánto falta para eso lo dice el plan del cielo.

/** Hueco que se deja a cada lado, en unidades. */
const GAP = 24;

/**
 * @param {{ piece: string, by: number, clearOf: (W: number) => number }} plan
 *   `by`: a qué hora tiene que haber pasado; `clearOf`: a la izquierda de dónde.
 * @param {number} w  Lo que mide.
 */
export function createCameo(plan, w) {
    /** Dónde está, en el recorrido del plano; null si no ha salido o ya se ha ido. */
    let at = null;
    let pending = false;
    let known = false;
    /** Segundos hasta que asome, a la velocidad de ahora. */
    let lead = Infinity;
    let run = 0;
    let W = 0;

    return {
        get piece() { return plan.piece; },
        /** Su borde izquierdo en la pantalla, o null. */
        get x() { return at === null ? null : at - run; },
        /**
         * @param {{ left: number | null, speed: number, width: number, run: number, fresh: boolean }} now
         *   `left`: segundos que faltan para `by` (null, sin plan: el menú); `run`: lo recorrido;
         *   `fresh`: se acaba de llegar aquí de golpe (otro intento, la práctica).
         */
        advance({ left, speed, width, run: now, fresh }) {
            run = now;
            W = width;
            const arrived = fresh || (left !== null && !known);
            known = left !== null;
            if (arrived) {
                at = null;
                pending = known && left > 0 && left < Infinity;
            } else if (!known) pending = false;
            if (at !== null && at - run < -w) at = null;
            if (!pending || !(speed > 0)) return;
            const x = plan.clearOf(W) - w + left * speed;
            lead = (x - W) / speed;
            if (lead > 0) return;
            pending = false;
            // Quien empieza a mitad se lo encuentra ya de camino.
            if (x > -w) at = run + (arrived ? x : W);
        },
        /** Si otra pieza, a punto de asomar, se le echaría encima o la repetiría. */
        keepsOut(name, width, speed) {
            if (pending) return name === plan.piece || lead * speed < width + GAP;
            return at !== null && (name === plan.piece || at - run + w > W - GAP);
        },
        /** Si una pieza que ya está en `x` lo pisa. */
        meets(name, x, width) {
            return at !== null && (name === plan.piece || (x < at - run + w + GAP && x + width > at - run - GAP));
        },
    };
}
