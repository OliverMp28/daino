// Quienes corren por la otra orilla en el último tramo de La primera canción (T21.6): cuántos se
// ven, por dónde entra cada uno, dónde se para y cómo se van. En segundos de verdad y en unidades
// de mundo; cuándo, lo dice game/Finale.js.
//
// Nadie aparece de la nada: entran por la izquierda y se van por la derecha. Son los que se diga
// (`setCount`); los que no caben a la vez pasan detrás.
//
// Puro y sin Pixi: lo dibuja Crowd.js.

export const CROWD = Object.freeze({
    /** Cuántos se ven a la vez, en cuántas filas, y lo que sube cada una hacia el fondo. */
    shown: 66,
    rows: 3,
    rowUp: Object.freeze([0, 10, 20]),
    /** Lo que se salen por cada lado al colocarse. */
    margin: 34,
    /** Entran durante estos segundos, a esta velocidad. */
    entersS: 3.4,
    enters: 340,
    /** Al irse: entre qué velocidades, cuánto tarda el último en arrancar y hasta cuándo sigue entrando gente. */
    leaves: Object.freeze([380, 540]),
    lateS: 1.5,
    streamS: 2.8,
    accel: 520,
    strideS: 0.1,
    /** Lo que hacen temblar el suelo cuando van todos (unidades). */
    quake: 4,
});

/** Un número entre 0 y 1 para cada quien, siempre el mismo. */
const chance = (i, k) => ((i + 1) * k) % 1;

/** @param {{ halfW: number }} o */
export function createCrowdWalk({ halfW }, M = CROWD) {
    /** @type {Array<{ i: number, row: number, state: 'gone' | 'waits' | 'comes' | 'along' | 'leaves', x: number, v: number, late: number, top: number, spot: number, stride: number, moving: boolean }>} */
    let crowd = [];
    let more = 0;
    let owed = 0;
    let left = null;

    const place = () => crowd.forEach((r) => Object.assign(r, { state: 'gone', x: -halfW, v: 0, moving: false }));

    function step(r, dt, { W, flow }) {
        if (r.state === 'gone') return;
        if (r.late > 0) {
            r.late -= dt;
            if (r.late > 0 && r.state === 'waits') return;
        }
        if (r.state === 'waits') r.state = 'comes';
        const goal = r.state === 'leaves' ? (r.late > 0 ? 0 : r.top) : Math.max(-60, Math.min(M.enters, (r.spot * (W + 2 * M.margin) - M.margin - r.x) * 2.4));
        r.v += Math.max(-M.accel * dt, Math.min((r.state === 'comes' ? 9 : 1) * M.accel * dt, goal - r.v));
        r.x += r.v * dt;
        if (r.state === 'comes' && Math.abs(goal) < 12) r.state = 'along';
        // Al lado de Daino se corre: su paso no es el del suelo lejano.
        r.moving = flow > 1 || Math.abs(r.v) > 14;
        if (r.moving) r.stride = (r.stride + (dt / M.strideS) * (0.85 + 0.3 * chance(r.i, 0.7548))) % 2;
        if (r.state !== 'leaves' || r.x < W + halfW) return;
        if (more > 0 && left < M.streamS) {
            more--;
            Object.assign(r, { x: -halfW - 90 * chance(r.i, 0.5698), v: r.top });
        } else r.state = 'gone';
    }

    return {
        get crowd() { return crowd; },
        /** ¿Queda alguien a la vista? */
        get gone() { return crowd.every((r) => r.state === 'gone'); },
        /** De 0 a 1: cuánto suelo están moviendo. */
        get rush() {
            if (left === null) return 0;
            return Math.min(1, crowd.filter((r) => r.state === 'leaves' && r.v > 150).length / 40);
        },
        /** @param {number} n */
        setCount(n) {
            const shown = Math.min(n, M.shown);
            more = owed = Math.max(0, n - shown);
            // El primero en entrar es quien más lejos llega: así nadie adelanta a nadie.
            crowd = Array.from({ length: shown }, (_, i) => ({
                i, row: i % M.rows, state: 'gone', x: -halfW, v: 0, late: 0, stride: chance(i, 0.6180339887) * 2, moving: false,
                spot: 1 - (i + 0.2 + 0.6 * chance(i, 0.7548)) / shown,
                top: M.leaves[0] + (M.leaves[1] - M.leaves[0]) * chance(i, 0.6180339887),
            }));
        },
        /** Otro intento. */
        reset() {
            left = null;
            more = owed;
            place();
        },
        /** Van entrando. */
        enter() {
            crowd.forEach((r, i) => Object.assign(r, { state: 'waits', x: -halfW, v: M.enters, late: (i / Math.max(1, crowd.length)) * M.entersS }));
        },
        /** Todos en su sitio, sin haberlos visto llegar (movimiento reducido). */
        arrange(W) {
            for (const r of crowd) Object.assign(r, { state: 'along', x: r.spot * (W + 2 * M.margin) - M.margin, v: 0, moving: false });
        },
        /** Se van todos. */
        leave() {
            left = 0;
            for (const r of crowd) if (r.state !== 'gone') Object.assign(r, { state: 'leaves', late: 0.05 + M.lateS * chance(r.i, 0.5698) });
        },
        /** @param {number} dt @param {{ W: number, flow: number }} view */
        advance(dt, view) {
            if (left !== null) left += dt;
            for (const r of crowd) step(r, dt, view);
        },
    };
}
