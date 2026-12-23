// Capa `rock` del escenario (T12.5): la Gran Roca. Todo el viaje de Daino empezó la noche
// que cayó, y la Prehistoria la vuelve a contar.
//
// Por la tarde es una luz con una cola corta que no estaba; al atardecer crece y cruza el
// cielo; cae detrás de los montes justo con el clímax (la noche cerrada: skyClock.js) y
// deja un resplandor que se apaga durante la noche. Por dónde y cuándo, en valleyPlan.js
// (ROCK), por la hora del cielo: no sigue al beat y destella UNA vez.
//
// Va detrás de los montes. Se carga bajo demanda con la escena.

import { Container, Sprite } from 'pixi.js';
import { artTexture } from '../../assets/pixelart.js';
import { trackAt } from '../../scenes/stories/index.js';
import { discRows, glowRows } from './fireArt.js';
import { LAND_CELL } from './landKit.js';
import { hash01 } from './ridgeShape.js';
import { ROCK } from './valleyPlan.js';

const C = LAND_CELL;
/** Los radios que se dibujan, en píxeles del arte: crece a escalones, como todo aquí. */
const RADII = Object.freeze([1, 1.5, 2, 3, 4, 5, 6, 7.5, 9, 10.5]);
/** La cola: cuántas bolas de fuego, y su color de la Roca hacia atrás. */
const TAIL = 30;
/** Separación entre dos bolas de la cola, en radios de la Roca: se pisan, es una llama. */
const TAIL_STEP = 0.62;
const FLAME = Object.freeze([0xfff3c0, 0xffdf86, 0xffb94e, 0xff9238, 0xff6e2e, 0xe44c2c, 0xb23434, 0x7a2a3c]);

/**
 * @param {{ id: string }} def
 * @param {{ width: number, height: number, groundY: number, horizonRise?: number, still?: boolean }} view
 */
export function createRockLayer(def, view) {
    const container = new Container({ label: def.id });
    const texture = (r) => artTexture(`scene:rock:${r}`, discRows(r));
    const sprite = (tex, blend) => {
        const s = new Sprite(tex);
        s.anchor.set(0.5);
        s.scale.set(C);
        if (blend) s.blendMode = blend;
        container.addChild(s);
        return s;
    };
    // Donde cayó: un resplandor ancho y bajo sobre el horizonte.
    const glow = sprite(artTexture('scene:rockGlow', glowRows(150, { half: true, flat: 0.62 })), 'add');
    glow.anchor.set(0.5, 1);
    glow.tint = 0xff6a34;
    const halo = sprite(artTexture('scene:rockHalo', glowRows(26)), 'add');
    halo.tint = 0xff9a4c;
    const tail = Array.from({ length: TAIL }, (_, i) => {
        const s = sprite(texture(1));
        s.tint = FLAME[Math.min(FLAME.length - 1, Math.floor((i / TAIL) * FLAME.length))];
        return s;
    }).reverse();
    const head = sprite(texture(1));
    head.tint = 0xfff8dc;

    let W = view.width;
    let groundY = view.groundY;
    const rise = view.horizonRise ?? 0;
    let hour = null;
    let t = 0;
    let frame = 0;

    const closest = (r) => RADII.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a));

    /** El punto de la caída a `k` de su camino [0,1], en unidades de mundo: se curva y se precipita. */
    function at(k, out) {
        const { from, to, sag } = ROCK.path;
        const sky = groundY - rise;
        out.x = (from[0] + (to[0] - from[0]) * k) * W;
        out.y = (from[1] + (to[1] - from[1]) * k - sag * 4 * k * (1 - k) * 0.5) * sky;
        return out;
    }

    const p = { x: 0, y: 0 };
    const snap = (v) => Math.round(v / C) * C;

    function draw() {
        if (hour === null) return;
        const k = trackAt(ROCK.along, hour);
        const seen = k > 0 && k < 1;
        for (const s of [head, halo, ...tail]) if (s.visible !== seen) s.visible = seen;
        const burn = trackAt(ROCK.glow, hour);
        glow.visible = burn > 0.004;
        if (glow.visible) {
            glow.position.set(snap(ROCK.path.to[0] * W), groundY - rise + 2);
            glow.alpha = 0.78 * burn * (0.96 + 0.04 * hash01(frame, 71));
        }
        if (!seen) return;
        const r = trackAt(ROCK.size, hour);
        at(k, p);
        head.texture = texture(closest(r));
        head.position.set(snap(p.x), snap(p.y));
        // Al principio es poco más que una estrella: aparece despacio.
        const show = Math.min(1, k / 0.05);
        head.alpha = show;
        halo.position.copyFrom(head.position);
        halo.alpha = show * (0.3 + 0.35 * k) * (0.92 + 0.08 * hash01(frame, 72));
        halo.scale.set(C * (0.4 + r * 0.13));
        // La cola, por el camino que ya ha hecho: más larga cuanto más grande y más deprisa.
        const { from, to } = ROCK.path;
        const length = Math.hypot((to[0] - from[0]) * W, (to[1] - from[1]) * (groundY - rise));
        const reach = (r * C * TAIL_STEP * (1 + k)) / length;
        tail.forEach((s, i) => {
            const n = TAIL - i;
            const back = Math.max(-0.4, k - reach * n);
            at(back, p);
            const lick = (hash01(frame * 7 + n, 73) - 0.5) * r * 0.9 * (n / TAIL);
            const size = r * (1 - n / (TAIL + 1)) ** 0.8;
            s.texture = texture(closest(Math.max(1, size)));
            s.position.set(snap(p.x + lick), snap(p.y + lick * 0.6));
            s.alpha = show * (1 - (n / TAIL) ** 2.2);
        });
    }

    return {
        container,
        tick(dt) {
            if (view.still === true) return;
            t += dt;
            if (t >= 0.08) {
                t = 0;
                frame++;
            }
            draw();
        },
        resize(width, height, ground) {
            W = width;
            groundY = ground;
            draw();
        },
        /** @param {ReturnType<import('../../scenes/skyModel.js').createSkyState>} state */
        light(state) {
            hour = state.hour;
            draw();
        },
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}
