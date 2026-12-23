// Capa `cove` del escenario (T12.4): un plano de los Mares piratas (Landscape.js con
// PIRATE_LAND). Al anochecer se encienden las antorchas dentro de la peña de la
// calavera, el farol del embarcadero y la ventana del fuerte ('coveLights'). Se carga
// bajo demanda con la escena.

import { Container, Sprite } from 'pixi.js';
import { artTexture } from '../../assets/pixelart.js';
import { glowRows, hollowRows } from './fireArt.js';
import { LAND_CELL } from './landKit.js';
import { landscapeLayer } from './Landscape.js';
import { PIRATE_LAND } from './piratePlan.js';
import { hash01 } from './ridgeShape.js';

const C = LAND_CELL;
/** Se encienden con el sol a esta altura y del todo un poco después; tiemblan cada `frameS`. */
const LAMPS = Object.freeze({ onAtElev: 2, fullAtElev: -4, frameS: 0.12, color: 0xff9a44 });

/**
 * Unas luces en una pieza.
 *
 * @param {(piece: object) => Array<{ x: number, up: number, hollow?: [number, number], glow: number }>} spots
 *   `hollow`: la luz llena un hueco de ese medio ancho y alto; `glow`: radio del resplandor.
 */
const lamps = (spots) => (piece) => {
    const node = new Container({ label: 'coveLights' });
    const lights = [];
    const add = (key, rows, spot, strength) => {
        const s = new Sprite(artTexture(`scene:cove:${key}`, rows));
        s.anchor.set(0.5);
        s.scale.set(C);
        s.position.set(spot.x * C, -spot.up * C);
        s.tint = LAMPS.color;
        s.blendMode = 'add';
        node.addChild(s);
        lights.push({ s, strength });
    };
    for (const spot of spots(piece)) {
        if (spot.hollow) add(`hollow${spot.hollow.join('x')}`, hollowRows(...spot.hollow), spot, 0.95);
        add(`glow${spot.glow}`, glowRows(spot.glow), spot, 0.42);
    }
    let amount = 0;
    let t = 0;
    let frame = 0;

    function burn() {
        node.renderable = amount > 0.01;
        lights.forEach(({ s, strength }, i) => { s.alpha = strength * amount * (0.82 + 0.18 * hash01(frame * 5 + i, 53)); });
    }
    burn();
    return {
        node,
        dx: 0,
        dy: 0,
        light(state) {
            const now = Math.max(0, Math.min(1, (LAMPS.onAtElev - state.elev) / (LAMPS.onAtElev - LAMPS.fullAtElev)));
            if (now === amount) return;
            amount = now;
            burn();
        },
        tick(dt, still) {
            if (amount <= 0.01 || still) return;
            t += dt;
            if (t < LAMPS.frameS) return;
            t = 0;
            frame++;
            burn();
        },
    };
};

export const createCoveLayer = landscapeLayer(PIRATE_LAND, {
    skull: { id: 'coveLights', create: lamps(({ holes }) => holes.map(([x, up, rx, ru]) => ({ x, up, hollow: [Math.round(rx * 0.86), Math.round(ru * 0.86)], glow: Math.round(rx * 1.7) }))) },
    dock: { id: 'coveLights', create: lamps(({ lamp }) => [{ x: lamp[0], up: lamp[1], glow: 15 }]) },
    fort: { id: 'coveLights', create: lamps(({ window }) => [{ x: window[0], up: window[1], hollow: [2, 4], glow: 12 }]) },
});
