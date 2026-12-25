// El golpe de la Gran Roca (T12.9): lo que se ve desde la orilla cuando cae detrás de los
// montes. En el playtest la Roca desaparecía tras las crestas, el cielo se oscurecía y ya:
// no se notaba que había caído. Ahora, por orden y en segundos de verdad (valleyPlan.js,
// `IMPACT`):
//
//   un destello, el único; un HAZ rojo que sube hasta arriba y se deshace despacio; la ONDA,
//   que cruza los montes, enciende el volcán, hace temblar la orilla y echa a correr a todos;
//   piedras ardiendo que vuelven a caer; y una COLUMNA de humo encendida por debajo, que
//   sigue ahí hasta que acaba la canción.
//
// Todo detrás de los montes y sobre el horizonte: nunca en la franja donde se juega. Lo
// monta la capa de la Roca (Rock.js).

import { Container, Sprite } from 'pixi.js';
import { artSheet } from '../../assets/pixelart.js';
import { rgbToNumber } from '../../scenes/color.js';
import { trackAt } from '../../scenes/stories/index.js';
import { beamRows, glowRows, puffRows } from './fireArt.js';
import { LAND_CELL } from './landKit.js';
import { airColor } from './landLight.js';
import { breather } from './prepare.js';
import { hash01 } from './ridgeShape.js';
import { IMPACT } from './valleyPlan.js';

const C = LAND_CELL;
const snap = (v) => Math.round(v / C) * C;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Medio ancho del haz, en celdas: se abre a escalones. */
const BEAMS = Object.freeze([5, 9, 14, 20, 27]);
const BEAM_TALL = 250;
const PUFFS = Object.freeze([9, 13, 17, 21]);
/** Desde que la columna ha crecido solo deriva: se recoloca unas veces por segundo, que a pasos de celda es lo mismo. */
const DRIFT = Object.freeze({ fromS: 9, perS: 8 });
const EMBER = Object.freeze([0xfff0a8, 0xffb648, 0xff7a2c, 0xc23a24]);

/** Todo su dibujo, en una sola textura: cae con el clímax, y ahí no se puede subir nada por primera vez. */
const ART = Object.freeze({
    ...Object.fromEntries(BEAMS.map((w, i) => [`beam${i}`, () => beamRows(w, BEAM_TALL)])),
    ...Object.fromEntries(PUFFS.map((r, i) => [`puff${i}`, () => puffRows(r, 41 + i)])),
    flash: () => glowRows(190, { half: true, flat: 0.72 }),
    dot: () => ['O'],
});
const drawn = {};
const draw = (name) => { drawn[name] ??= ART[name](); };
function impactArt() {
    Object.keys(ART).forEach(draw);
    return artSheet('scene:impact', drawn);
}
/** Lo dibuja a ratos, al preparar la escena (prepare.js). */
export async function prepareImpact() {
    const breathe = breather();
    for (const name of Object.keys(ART)) {
        draw(name);
        await breathe();
    }
    impactArt();
}

/** El sitio de cada bocanada de la columna: el tronco, y la copa que se abre arriba. */
const COLUMN = Object.freeze(Array.from({ length: IMPACT.column.puffs }, (_, i) => {
    const stem = Math.round(IMPACT.column.puffs * 0.36);
    if (i < stem) {
        const k = i / stem;
        return Object.freeze({ x: (hash01(i, 81) - 0.5) * 34 * (1 - k * 0.3), up: 8 + k * IMPACT.column.stem, size: k < 0.35 ? 2 : 1, k });
    }
    // La copa, en espiral: del centro al borde, más chata que redonda.
    const n = i - stem;
    const all = IMPACT.column.puffs - stem;
    const a = n * 2.4;
    const r = Math.sqrt((n + 0.5) / all);
    return Object.freeze({
        x: Math.cos(a) * r * IMPACT.column.cap[0], up: IMPACT.column.stem + 22 + Math.sin(a) * r * IMPACT.column.cap[1],
        size: r < 0.55 ? 3 : 2, k: 0.62 + 0.38 * r,
    });
}));

/** @param {{ flashes: () => boolean }} opts  Si caben destellos ("Reducir efectos visuales" los quita). */
export function createImpact({ flashes }) {
    const node = new Container({ label: 'impact' });
    const art = impactArt();
    const sprite = (tex, blend) => {
        const s = new Sprite(tex);
        s.anchor.set(0.5);
        s.scale.set(C);
        s.alpha = 0;
        if (blend) s.blendMode = blend;
        node.addChild(s);
        return s;
    };
    const beamTex = BEAMS.map((_, i) => art[`beam${i}`]);
    const beam = sprite(beamTex[0], 'add');
    const core = sprite(beamTex[0], 'add');
    for (const s of [beam, core]) s.anchor.set(0.5, 1);
    beam.tint = 0xff3a22;
    core.tint = 0xffc486;
    const puffTex = PUFFS.map((_, i) => art[`puff${i}`]);
    // Las de arriba, detrás: la copa tapa el haz y el tronco sale de ella.
    const puffs = COLUMN.map((p, i) => ({ ...p, i, s: null })).sort((a, b) => b.k - a.k);
    for (const p of puffs) p.s = sprite(puffTex[p.size]);
    const dot = art.dot;
    const ring = Array.from({ length: IMPACT.ring.dots }, () => sprite(dot, 'add'));
    const ejecta = Array.from({ length: IMPACT.ejecta.count }, (_, i) => ({
        i, vx: (hash01(i, 83) - 0.5) * 2 * IMPACT.ejecta.side, vy: IMPACT.ejecta.up[0] + (IMPACT.ejecta.up[1] - IMPACT.ejecta.up[0]) * hash01(i, 84),
        big: hash01(i, 85) > 0.55 ? 3 : 2, trail: [0, 0.05, 0.1, 0.15].map(() => sprite(dot)),
    }));
    const flash = sprite(art.flash, 'add');
    flash.anchor.set(0.5, 1);
    flash.tint = 0xffc9a0;

    const tone = [0, 0, 0];
    /** El humo de la hora: del color del aire, oscuro. */
    const smoke = [0.2, 0.16, 0.2];
    let thin = 1;
    let shown = false;
    /** El último paso de la columna ya crecida, y si lo del golpe se ha apagado. */
    let drifted = null;
    let over = false;
    /** Con qué humo se pintó: con otra luz se repinta aunque no se mueva (movimiento reducido). */
    const painted = [0, 0, 0];

    function drawBeam(s) {
        const B = IMPACT.beam;
        const k = s / B.lifeS;
        if (k >= 1) {
            beam.alpha = core.alpha = 0;
            return;
        }
        const on = clamp01(s / B.riseS);
        const fall = (1 - clamp01((s - B.holdS) / (B.lifeS - B.holdS))) ** 1.5;
        const wide = Math.min(BEAMS.length - 1, 1 + Math.floor(clamp01(s / 1.4) * (BEAMS.length - 1)));
        beam.texture = beamTex[wide];
        core.texture = beamTex[Math.max(0, wide - 2)];
        beam.alpha = 0.95 * on * fall;
        core.alpha = 0.9 * on * clamp01(1 - (s - 0.2) / (B.lifeS * 0.55));
        // Sube: al principio aún no ha llegado arriba.
        beam.scale.y = core.scale.y = C * (0.25 + 0.75 * on);
    }

    function drawRing(s) {
        const R = IMPACT.ring;
        const k = s / R.lifeS;
        for (let i = 0; i < ring.length; i++) {
            const d = ring[i];
            if (k >= 1) {
                if (d.alpha !== 0) d.alpha = 0;
                continue;
            }
            const a = Math.PI * ((i + 0.5) / ring.length);
            const r = R.from + (R.to - R.from) * (1 - (1 - k) ** 2);
            d.position.set(snap(Math.cos(a) * r), snap(-Math.sin(a) * r * R.flat));
            const thick = k < 0.35 ? 4 : k < 0.7 ? 3 : 2;
            d.scale.set(C * thick, C * Math.max(1, thick - 2));
            d.tint = k < 0.25 ? 0xffd9a0 : 0xff7a44;
            d.alpha = clamp01(s * 8) * (1 - k) ** 1.2 * 0.85;
        }
    }

    function drawEjecta(s) {
        const E = IMPACT.ejecta;
        for (const e of ejecta) {
            e.trail.forEach((d, n) => {
                const t = s - e.i * 0.018 - n * 0.055;
                const y = -(e.vy * t - (E.gravity * t * t) / 2);
                if (!(t > 0 && y < 6)) {
                    if (d.alpha !== 0) d.alpha = 0;
                    return;
                }
                d.position.set(snap(e.vx * t), snap(y));
                d.scale.set(C * Math.max(1, e.big - n));
                d.tint = EMBER[Math.min(3, n + (t > 1.3 ? 1 : 0))];
                d.alpha = 1 - n * 0.2;
            });
        }
    }

    function drawColumn(s) {
        const K = IMPACT.column;
        const drift = Math.min(s, 50);
        const heat = 0.22 + 0.78 * Math.exp(-s / 7);
        for (const p of puffs) {
            const t = clamp01((s - 0.25 - p.k * 1.4) / (K.growS * (0.5 + p.k * 0.5)));
            const alpha = Math.min(1, t * 5) * thin;
            if (p.s.alpha !== alpha) p.s.alpha = alpha;
            if (alpha === 0) continue;
            const up = 1 - (1 - t) ** 2.4;
            const sway = Math.sin(s * 0.35 + p.i) * 3 * p.k;
            p.s.position.set(snap(p.x * (0.35 + 0.65 * up) * (1 + drift * 0.004) - drift * p.k * 1.1 + sway), snap(-p.up * up - drift * 0.25 * p.k));
            // Encendida por debajo: el tronco arde, la copa apenas.
            const lit = heat * (1 - p.k * 0.82) * (0.9 + 0.1 * hash01(p.i + Math.floor(s * 7), 86));
            for (let c = 0; c < 3; c++) tone[c] = Math.min(1, smoke[c] * (0.85 + 0.3 * hash01(p.i, 87)) + ([1, 0.42, 0.2][c] - smoke[c]) * lit);
            p.s.tint = rgbToNumber(tone);
        }
    }

    return {
        node,
        /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
        light(state) {
            const air = airColor(state);
            for (let c = 0; c < 3; c++) smoke[c] = air[c] * 0.62 + [0.055, 0.03, 0.05][c];
            thin = trackAt(IMPACT.column.thin, state.hour);
            if (smoke.some((v, c) => Math.abs(v - painted[c]) > 0.01)) drifted = null;
        },
        /** @param {number} s  Segundos desde el golpe; null si no ha caído. */
        draw(s) {
            const seen = s !== null && !(s > IMPACT.endS && thin === 0);
            if (seen !== shown) {
                shown = seen;
                node.visible = seen;
            }
            if (!seen) return;
            if (s <= IMPACT.endS || !over) {
                flash.alpha = flashes() && s < 0.9 ? (s < 0.04 ? 0.6 : 1 - clamp01((s - 0.04) / 0.86)) ** 1.6 : 0;
                drawBeam(s);
                drawRing(s);
                drawEjecta(s);
                over = s > IMPACT.endS;
            }
            // Sigue ahí hasta el final del nivel: que no cueste nada.
            const step = s < DRIFT.fromS ? null : Math.floor(s * DRIFT.perS);
            if (step !== null && step === drifted) return;
            drifted = step;
            for (let c = 0; c < 3; c++) painted[c] = smoke[c];
            drawColumn(s);
        },
    };
}
