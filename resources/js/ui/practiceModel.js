// Desde dónde se puede practicar un nivel (T22.4, doc 14): sus puntos de control
// (systems/checkpoints.js) con un nombre que se reconozca. Puro.
//
// Hasta el T22 practicar era «seguir desde donde caíste»: solo salía tras chocar pasado el
// primer punto de control, con otro nombre en la pausa, y nunca con el reintento automático.
// Quien lo buscaba no lo encontraba. Ahora está siempre y se elige el trozo.

import { formatDuration } from './catalogModel.js';
import { MODE_COLORS } from '../game/config.js';
import { START_POINT, checkpointsOf } from '../game/systems/checkpoints.js';
import { MOVEMENT_MODES } from '../game/systems/modes/index.js';
import { createModeTimeline } from '../game/systems/modeTimeline.js';

/** El rosa del clímax en el camino de la canción. */
const CLIMAX_COLOR = 0xff5d7e;

/**
 * @typedef {Object} PracticeSpot
 * @property {import('../game/systems/checkpoints.js').Checkpoint} checkpoint
 * @property {string} time    Dónde está, 'M:SS'.
 * @property {string} label   Qué hay ahí; vacío si es un tramo corriendo más.
 * @property {number | null} color
 * @property {boolean} here   Hasta donde se ha llegado: es lo que se ofrece primero.
 */

/**
 * @param {Parameters<typeof checkpointsOf>[0]} chart
 * @param {{ reachedS?: number }} [opts]
 * @returns {PracticeSpot[]}  En orden; la primera, el principio.
 */
export function practiceSpots(chart, { reachedS = 0 } = {}) {
    const segments = createModeTimeline(chart.events).segments;
    const climax = chart.events.find((e) => e.type === 'section' && e.climax === true)?.t ?? null;
    const seen = new Map();
    const nameOf = (at) => {
        const seg = segments.find((s) => at >= s.t0 - 1e-3 && at < s.t1 - 1e-3);
        if (seg !== undefined && seg.mode !== 'run') {
            const n = (seen.get(seg) ?? 0) + 1;
            seen.set(seg, n);
            const { label } = MOVEMENT_MODES[seg.mode];
            return { label: n === 1 ? label : `${label} ${n}`, color: MODE_COLORS[seg.mode] };
        }
        if (climax !== null && Math.abs(at - climax) < 0.5) return { label: 'Clímax', color: CLIMAX_COLOR };
        return { label: '', color: null };
    };
    const spots = [
        { checkpoint: START_POINT, time: formatDuration(0), label: 'Principio', color: null, here: false },
        ...checkpointsOf(chart).map((c) => ({ checkpoint: c, time: formatDuration(c.at), ...nameOf(c.at), here: false })),
    ];
    (spots.findLast((s) => s.checkpoint.at <= reachedS) ?? spots[0]).here = true;
    return spots;
}
