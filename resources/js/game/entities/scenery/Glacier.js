// Capa `glacier` del escenario (T12.2): un plano de la Era glacial (Landscape.js con
// ICE_LAND). La cueva de la costa tiene lumbre: se enciende al caer la tarde y tiembla
// ('iceHearth'). Y en el hielo de algunos icebergs hay alguien ('iceFallen', fallen.js). Se
// carga bajo demanda con la escena.

import { Container, Sprite } from 'pixi.js';
import { artTexture } from '../../assets/pixelart.js';
import { rgbToNumber } from '../../scenes/color.js';
import { fallenAt, fallenRows, insideOf } from './fallen.js';
import { GLACIER_LIGHT } from './glacierLight.js';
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

/** Quien se quedó dentro de un iceberg, en su sitio: la sombra, con el color del hielo hondo, y lo que llevaba puesto. */
const STUCK_HAZE = 0.18;
const stuckLight = GLACIER_LIGHT.create();
/** Las tintas del hielo por dentro (glacierArt.js). */
const INSIDE = 'LIijdH';
/** El que hace `i`, a `up` celdas del agua y en esta fracción del ancho: donde el iceberg es más alto. */
const stuck = (i, { up, at = 0.5, big = true }) => ({
    id: 'iceFallen',
    create(piece) {
        const node = new Container({ label: 'iceFallen' });
        const { here, outfit } = fallenAt(i);
        const sprites = [];
        if (here) {
            const art = fallenRows(outfit, big);
            const cx = Math.round(piece.width * at);
            for (const [part, rows] of Object.entries(art)) {
                if (rows === null) continue;
                const s = new Sprite(artTexture(`scene:fallen:ice${i}:${outfit ?? ''}:${part}`, insideOf(piece, INSIDE, rows, cx, up)));
                s.anchor.set(0.5, 1);
                s.scale.set(LAND_CELL);
                // La ropa se ve a través del hielo.
                if (part === 'clothes') s.alpha = 0.5;
                node.addChild(s);
                sprites.push(s);
            }
        }
        return {
            node,
            dx: Math.round(piece.width * at) * LAND_CELL,
            dy: -up * LAND_CELL,
            light(state) {
                if (sprites.length > 0) sprites[0].tint = rgbToNumber(GLACIER_LIGHT.colors(state, STUCK_HAZE, stuckLight).ghost);
            },
            tick() {},
        };
    },
});

export const createGlacierLayer = landscapeLayer(ICE_LAND, {
    haven: { id: 'iceHearth', create: createHearth },
    frozen: stuck(0, { up: 3 }),
    bergTall: stuck(1, { up: 4, at: 0.56 }),
    bergWide: stuck(2, { up: 4, at: 0.34, big: false }),
});
