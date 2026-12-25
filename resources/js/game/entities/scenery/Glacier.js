// Capa `glacier` del escenario (T12.2): un plano de la Era glacial (Landscape.js con
// ICE_LAND). La cueva de la costa tiene lumbre: se enciende al caer la tarde y tiembla
// ('iceHearth'). Se carga bajo demanda con la escena.

import { Container, Sprite } from 'pixi.js';
import { artTexture } from '../../assets/pixelart.js';
import { hash01 } from './ridgeShape.js';
import { HEARTH, ICE_LAND } from './glacierPlan.js';
import { FIRE_FRAMES, SITTERS, caveDarkRows, caveLightRows, haloRows } from './hearthArt.js';
import { LAND_CELL } from './landKit.js';
import { landscapeLayer } from './Landscape.js';

/**
 * La lumbre de una cueva: la luz en sus paredes, el halo que se escapa, quienes están
 * sentados y el fuego. Su origen es el centro de la boca, en su suelo.
 */
function createHearth({ cave }) {
    const node = new Container({ label: 'hearth' });
    const C = LAND_CELL;
    const light = (key, rows) => {
        const s = new Sprite(artTexture(`scene:hearth:${key}`, rows));
        s.anchor.set(0.5, 1);
        s.scale.set(C);
        s.tint = HEARTH.color;
        s.blendMode = 'add';
        return s;
    };
    const halo = light('halo', haloRows(cave));
    const wall = light('wall', caveLightRows(cave));
    const dark = light('dark', caveDarkRows(cave));
    dark.tint = HEARTH.dark.color;
    dark.blendMode = 'normal';
    const figure = (key, rows, dx) => {
        const s = new Sprite(artTexture(`scene:hearth:${key}`, rows));
        s.anchor.set(0.5, 1);
        s.scale.set(C);
        s.position.set(dx * C, -C);
        return s;
    };
    const flames = FIRE_FRAMES.map((rows, i) => artTexture(`scene:hearth:fire${i}`, rows));
    const fire = new Sprite(flames[0]);
    fire.anchor.set(0.5, 1);
    fire.scale.set(C);
    fire.y = -C;
    node.addChild(halo, dark, wall, figure('left', SITTERS.left, -cave.w * 0.27), figure('right', SITTERS.right, cave.w * 0.24), fire);
    let amount = 0;
    let t = 0;
    let frame = 0;

    function burn() {
        const k = 0.84 + 0.16 * hash01(frame, 47);
        halo.alpha = HEARTH.halo * amount * k;
        wall.alpha = HEARTH.wall * amount * k;
        dark.alpha = HEARTH.dark.amount * amount;
        fire.texture = flames[frame % flames.length];
        node.alpha = Math.min(1, amount * 3);
        node.renderable = amount > 0.01;
    }
    burn();
    return {
        node,
        dx: (cave.x + cave.w / 2) * C,
        dy: -cave.up * C,
        light(state) {
            const now = Math.max(0, Math.min(1, (HEARTH.onAtElev - state.elev) / (HEARTH.onAtElev - HEARTH.fullAtElev)));
            if (now === amount) return;
            amount = now;
            burn();
        },
        tick(dt, still) {
            if (amount <= 0.01 || still) return;
            t += dt;
            if (t < HEARTH.frameS) return;
            t = 0;
            frame++;
            burn();
        },
    };
}

export const createGlacierLayer = landscapeLayer(ICE_LAND, { haven: { id: 'iceHearth', create: createHearth } });
