// Capa `rock` del escenario (T12.5): la Gran Roca. Todo el viaje de Daino empezó la noche
// que cayó, y la Prehistoria la vuelve a contar.
//
// Por la tarde es una luz con una cola corta que no estaba; al atardecer crece y cruza el
// cielo; cae detrás de los montes justo con el clímax (la noche cerrada: skyClock.js) y
// deja un resplandor que ya no se apaga del todo. Por dónde y cuándo, en valleyPlan.js
// (ROCK), por la hora del cielo: no sigue al beat y destella UNA vez. El golpe, en Impact.js.
//
// Va detrás de los montes. La misma capa, puesta delante del agua (`params.water`), pinta la
// luz del golpe en la laguna. Se carga bajo demanda con la escena.

import { Container, Sprite } from 'pixi.js';
import { artSheet, artTexture } from '../../assets/pixelart.js';
import { trackAt } from '../../scenes/stories/index.js';
import { discRows, glowRows } from './fireArt.js';
import { createImpact, prepareImpact } from './Impact.js';
import { LAND_CELL } from './landKit.js';
import { hash01 } from './ridgeShape.js';
import { createBeats } from './storyBeats.js';
import { FALL_BEATS, IMPACT, ROCK } from './valleyPlan.js';

const C = LAND_CELL;
/** Los radios que se dibujan, en píxeles del arte: crece a escalones, como todo aquí. */
const RADII = Object.freeze([1, 1.5, 2, 3, 4, 5, 6, 7.5, 9, 10.5]);
/** Su dibujo, en una sola textura que se sube al empezar el intento: asomar el resplandor justo en el clímax costaba un fotograma. */
const rockArt = () => artSheet('scene:rock', {
    ...Object.fromEntries(RADII.map((r) => [`disc${r}`, discRows(r)])),
    glow: glowRows(150, { half: true, flat: 0.62 }),
    halo: glowRows(26),
});
/** La cola: cuántas bolas de fuego, y su color de la Roca hacia atrás. */
const TAIL = 30;
/** Separación entre dos bolas de la cola, en radios de la Roca: se pisan, es una llama. */
const TAIL_STEP = 0.62;
const FLAME = Object.freeze([0xfff3c0, 0xffdf86, 0xffb94e, 0xff9238, 0xff6e2e, 0xe44c2c, 0xb23434, 0x7a2a3c]);

/** La luz en el agua: renglones de brasa bajo el golpe, solo junto al horizonte (por debajo se juega). */
const GLINT = Object.freeze({ rows: 5, perRow: 5, stepU: 4, wide: [150, 60], lifeS: 5.5, alpha: 0.7 });

/** Segundos desde el golpe, por la hora: null antes. */
function sinceImpact() {
    const beats = createBeats(FALL_BEATS);
    return (hour, dt, still) => {
        if (still) beats.settle(hour);
        else beats.advance(hour, dt);
        return beats.id === 'fell' ? beats.s : null;
    };
}

/** @param {{ id: string }} def */
function createGlintLayer(def, view) {
    const container = new Container({ label: def.id });
    const tex = artTexture('scene:ember', ['O']);
    const strokes = Array.from({ length: GLINT.rows * GLINT.perRow }, () => {
        const s = new Sprite(tex);
        s.anchor.set(0.5, 0);
        s.alpha = 0;
        container.addChild(s);
        return s;
    });
    const clock = sinceImpact();
    let W = view.width;
    let groundY = view.groundY;
    let hour = null;
    let since = null;
    const snap = (v) => Math.round(v / C) * C;

    function draw() {
        const k = since === null ? 1 : since / GLINT.lifeS;
        const seen = k < 1;
        if (container.visible !== seen) container.visible = seen;
        if (!seen) return;
        const beat = Math.floor(since * 6);
        strokes.forEach((s, i) => {
            const row = Math.floor(i / GLINT.perRow);
            const spread = GLINT.wide[0] + (GLINT.wide[1] - GLINT.wide[0]) * (row / (GLINT.rows - 1));
            s.position.set(snap(ROCK.path.to[0] * W + (hash01(i * 13 + beat, 91) - 0.5) * spread), groundY - (view.horizonRise ?? 0) + 2 + row * GLINT.stepU);
            s.scale.set(C * (3 + Math.floor(hash01(i * 7 + beat, 92) * 9)), C);
            s.tint = row < 2 ? 0xffa05a : 0xf0522e;
            s.alpha = GLINT.alpha * Math.min(1, since * 6) * (1 - k) ** 1.3 * (1 - row * 0.12);
        });
    }
    return {
        container,
        tick(dt) {
            if (hour === null) return;
            since = clock(hour, dt, view.still === true);
            draw();
        },
        prewarm: () => [container],
        resize(width, height, ground) {
            W = width;
            groundY = ground;
        },
        light(state) {
            hour = state.hour;
            if (view.still === true) {
                since = null;
                draw();
            }
        },
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}

/**
 * @param {{ id: string, params?: { water?: boolean } }} def
 * @param {{ width: number, height: number, groundY: number, horizonRise?: number, still?: boolean }} view
 */
export function createRockLayer(def, view) {
    if (def.params?.water === true) return createGlintLayer(def, view);
    const container = new Container({ label: def.id });
    const art = rockArt();
    const texture = (r) => art[`disc${r}`];
    const sprite = (tex, blend) => {
        const s = new Sprite(tex);
        s.anchor.set(0.5);
        s.scale.set(C);
        if (blend) s.blendMode = blend;
        container.addChild(s);
        return s;
    };
    // Donde cayó: un resplandor ancho y bajo sobre el horizonte.
    const glow = sprite(art.glow, 'add');
    glow.anchor.set(0.5, 1);
    glow.tint = 0xff6a34;
    const halo = sprite(art.halo, 'add');
    halo.tint = 0xff9a4c;
    const tail = Array.from({ length: TAIL }, (_, i) => {
        const s = sprite(texture(1));
        s.tint = FLAME[Math.min(FLAME.length - 1, Math.floor((i / TAIL) * FLAME.length))];
        return s;
    }).reverse();
    const head = sprite(texture(1));
    head.tint = 0xfff8dc;
    const comet = [head, halo, ...tail];
    let flashes = true;
    const impact = createImpact({ flashes: () => flashes });
    impact.node.visible = false;
    container.addChild(impact.node);
    const clock = sinceImpact();
    /** Segundos desde el golpe, o null si aún no ha caído. */
    let since = null;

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
        for (const s of comet) if (s.visible !== seen) s.visible = seen;
        impact.node.position.set(snap(ROCK.path.to[0] * W), groundY - rise);
        impact.draw(since);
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
            if (hour !== null) since = clock(hour, dt, false);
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
            impact.light(state);
            // Movimiento reducido: la columna que quedó, sin golpe.
            if (view.still === true) since = clock(hour, 0, true);
            draw();
        },
        /** Cuánto tiembla el fondo ahora mismo, en unidades hacia abajo (Scenery.js). */
        quake() {
            const Q = IMPACT.quake;
            const s = since === null ? -1 : since - IMPACT.reachS;
            if (s < 0 || s > Q.lifeS) return 0;
            return Math.round((Q.depth * (1 - s / Q.lifeS) ** 1.4 * Math.abs(Math.sin(s * 24))) / C) * C;
        },
        setFlashes(on) {
            flashes = on;
        },
        prewarm: () => [container],
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        dispose() {
            container.destroy({ children: true });
        },
    };
}

/** Dibuja la Roca y el golpe a ratos, antes de montar la capa (prepare.js). */
createRockLayer.prepare = async () => {
    rockArt();
    await prepareImpact();
};
