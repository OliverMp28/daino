// Capa `city` del escenario (T12.3): un plano de la Ciudad (Landscape.js con CITY_LAND):
// el viaducto o la avenida. Lo que está vivo en ella: la vitrina del museo, con su
// esqueleto ('cityMuseum'); el dinosaurio del letrero, que corre al compás
// ('cityNeon'), y la valla, que enseña lo que suena ('cityEqualizer'). Se carga bajo
// demanda con la escena.

import { Container, Sprite } from 'pixi.js';
import { artTexture } from '../../assets/pixelart.js';
import { SPRITES } from '../../assets/sprites.js';
import { rgbToNumber } from '../../scenes/color.js';
import { bonesRows } from './cityFolkArt.js';
import { cityFolkColors } from './cityLight.js';
import { fallenAt, fallenRows } from './fallen.js';
import { CITY_LAND } from './cityPlan.js';
import { glowRows } from './fireArt.js';
import { LAND_CELL } from './landKit.js';
import { landscapeLayer } from './Landscape.js';
import { hash01 } from './ridgeShape.js';

const C = LAND_CELL;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Una luz de mentira: un resplandor tramado que se suma. */
function glow(radius, tint, alpha) {
    const s = new Sprite(artTexture(`scene:city:glow${radius}`, glowRows(radius)));
    s.anchor.set(0.5);
    s.scale.set(C);
    s.tint = tint;
    s.alpha = alpha;
    s.blendMode = 'add';
    return s;
}

// ---------- El museo ----------

const BONE_TONES = Object.freeze({ S: 'O', s: 'o', k: 'q' });

function createExhibit({ hall: [x, up] }) {
    const node = new Container({ label: 'cityMuseum' });
    const light = glow(30, 0xffd9a0, 0.2);
    light.y = -20 * C;
    const rows = bonesRows().map((r) => [...r].map((c) => BONE_TONES[c] ?? '.').join(''));
    const bones = new Sprite(artTexture('scene:city:exhibit', rows));
    bones.anchor.set(0.5, 1);
    bones.scale.set(C);
    node.addChild(light, bones);
    const { outfit } = fallenAt(0);
    if (outfit !== null) {
        const worn = new Sprite(artTexture(`scene:fallen:museum:${outfit}`, fallenRows(outfit).clothes));
        worn.anchor.set(0.5, 1);
        // La calavera va algo más adelante que su cabeza.
        worn.position.set(5 * C, 2 * C);
        worn.scale.set(C);
        node.addChild(worn);
    }
    return {
        node,
        dx: x * C,
        dy: -(up + 2) * C,
        light(state) {
            bones.tint = rgbToNumber(cityFolkColors(state).bone);
        },
        tick() {},
    };
}

// ---------- El letrero ----------

/** El tubo del letrero: el contorno de un dibujo, al doble de tamaño para que sea fino. */
function neonRows(rows) {
    const [h, w] = [rows.length * 2, Math.max(...rows.map((r) => r.length)) * 2];
    const on = (x, y) => (rows[y >> 1]?.[x >> 1] ?? '.') !== '.';
    return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
        if (!on(x, y)) return '.';
        const eye = rows[y >> 1][x >> 1] === 'K';
        const edge = !on(x - 1, y) || !on(x + 1, y) || y === 0 || !on(x, y - 1) || y === h - 1 || !on(x, y + 1);
        return edge || eye ? 'O' : '.';
    }).join(''));
}

/** Corre a este paso; se enciende con el sol a esta altura, con un parpadeo de tubo viejo. */
const NEON = Object.freeze({ stepS: 0.24, on: [1, -2.5], flickerElev: -3.5, body: 0x9df2b8, ground: 0xffb45c });

function createNeonDino({ sign: [x, up] }) {
    const node = new Container({ label: 'cityNeon' });
    const frames = ['dinoRunA', 'dinoRunB'].map((name) => {
        const s = new Sprite(artTexture(`scene:city:neon:${name}`, neonRows(SPRITES[name])));
        s.anchor.set(0, 1);
        s.scale.set(C);
        s.tint = NEON.body;
        node.addChild(s);
        return s;
    });
    // Los trazos del suelo, que corren hacia atrás.
    const line = new Sprite(artTexture('scene:city:neonGround', ['OOOOOOO...OOOOO...OOOOOOOOO...OOOO...OOOOOO']));
    line.anchor.set(0, 0);
    line.scale.set(C);
    line.tint = NEON.ground;
    const halo = glow(34, NEON.body, 0);
    halo.position.set(21 * C, -20 * C);
    node.addChild(line, halo);
    let amount = 0;
    let faulty = false;
    let t = 0;
    let frame = 0;
    let beat = 0;

    function draw() {
        const blink = faulty && hash01(frame, 41) < 0.4 ? 0.25 : 1;
        const a = (0.16 + 0.84 * amount) * blink;
        frames.forEach((s, i) => { s.alpha = frame % 2 === i ? a * (0.82 + 0.18 * beat) : 0; });
        line.alpha = a * 0.9;
        halo.alpha = amount * blink * (0.2 + 0.2 * beat);
    }
    draw();
    return {
        node,
        dx: x * C,
        dy: -(up + 1) * C,
        light(state) {
            amount = clamp01((NEON.on[0] - state.elev) / (NEON.on[0] - NEON.on[1]));
            faulty = amount > 0 && state.elev > NEON.flickerElev;
            draw();
        },
        setFx(fx) {
            beat = fx.levels.ridgePulse * fx.signals.beat.world;
        },
        tick(dt, still) {
            if (still) return;
            t += dt;
            if (t >= NEON.stepS) {
                t = 0;
                frame++;
            }
            draw();
        },
    };
}

// ---------- La valla ----------

const EQ = Object.freeze({ bars: 9, steps: 7, colors: Object.freeze([0x5cd6a0, 0x7fdc84, 0xb4e06c, 0xe8dc60, 0xffc454, 0xff9c50, 0xff7452]) });

function createEqualizer({ screen: [x, up, w, h] }) {
    const node = new Container({ label: 'cityEqualizer' });
    const [bw, bh] = [w / EQ.bars, h / EQ.steps];
    const tex = artTexture('scene:city:led', Array.from({ length: Math.floor(bh) - 1 }, () => 'O'.repeat(Math.floor(bw) - 2)));
    const cells = [];
    for (let i = 0; i < EQ.bars; i++) for (let k = 0; k < EQ.steps; k++) {
        const s = new Sprite(tex);
        s.anchor.set(0, 1);
        s.scale.set(C);
        s.position.set(Math.round(i * bw + 1) * C, -Math.round(k * bh) * C);
        s.tint = EQ.colors[k];
        node.addChild(s);
        cells.push(s);
    }
    const live = { bass: 0, mid: 0, high: 0 };
    const level = new Float32Array(EQ.bars);
    let playing = false;
    let night = 1;
    let t = 0;

    function draw() {
        for (let i = 0; i < EQ.bars; i++) {
            const lit = level[i] * EQ.steps;
            for (let k = 0; k < EQ.steps; k++) cells[i * EQ.steps + k].alpha = (k < lit ? 0.92 : 0.1) * night;
        }
    }
    return {
        node,
        dx: x * C,
        dy: -up * C,
        light(state) {
            night = 0.45 + 0.55 * clamp01((4 - state.elev) / 6);
            draw();
        },
        setFx(fx) {
            playing = fx.signals.playing && fx.levels.ridgePulse > 0;
            live.bass = fx.signals.live.bass;
            live.mid = fx.signals.live.mid;
            live.high = fx.signals.live.high;
        },
        tick(dt, still) {
            if (!still) t += dt;
            for (let i = 0; i < EQ.bars; i++) {
                const k = (i / (EQ.bars - 1)) * 2;
                const band = k < 1 ? live.bass + (live.mid - live.bass) * k : live.mid + (live.high - live.mid) * (k - 1);
                // Sin música, una ola lenta: la valla nunca está apagada.
                const to = playing ? clamp01(band * (0.85 + 0.5 * hash01(Math.floor(t * 8) + i * 31, 47))) : 0.3 + 0.22 * Math.sin(t * 1.6 + i * 0.8);
                level[i] += (to - level[i]) * Math.min(1, dt * (to > level[i] ? 22 : 7));
            }
            draw();
        },
    };
}

export const createCityLayer = landscapeLayer(CITY_LAND, {
    museum: { id: 'cityMuseum', create: createExhibit },
    signHouse: { id: 'cityNeon', create: createNeonDino },
    billboard: { id: 'cityEqualizer', create: createEqualizer },
});
