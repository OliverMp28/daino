// El velo (T15.1, doc 14): una foto del mundo por encima del mundo, y un frente de
// celdas del arte que avanza por ella.
//
//   ashen  Lo que toca el frente se queda en ceniza: al chocar, el Silencio se come el
//          mundo desde donde caíste. Solo conserva el color el rosa del peligro.
//   open   Lo que toca el frente se va: la foto (en ceniza o como era) se abre y debajo
//          está el mundo vivo. Al empezar un nivel, el color llega con la música.
//   mute   El mundo entero en ceniza y en marcha (la foto se rehace en cada fotograma), y
//          donde suena algo se abre un claro de color que se vuelve a cerrar (`pulse`). Es el
//          principio del juego: dura segundos, no una canción.
//
// Por qué una foto y no un filtro: el mundo está hecho de muchas capas y cada una lleva
// su color por su cuenta. Una foto se pinta de una pasada, no hay que tocar ninguna, y
// en `ashen` lo de debajo deja de pintarse: el choque cuesta menos que la carrera.
//
// Va en píxeles de pantalla. Quién lo pone delante de qué, el engine.

import { GlProgram, Mesh, MeshGeometry, RenderTexture, Shader } from 'pixi.js';

/**
 * La ceniza: gris por la luz de cada color, con menos contraste. Los MISMOS números que
 * el filtro del lienzo mudo (css/base.css, `[data-world-muted]`): al cambiar de uno a
 * otro no puede verse un salto.
 */
export const ASH = Object.freeze({ contrast: 0.78, brightness: 0.92 });

/** Celdas del arte de cada bloque del frente, y lo irregular que es. */
const BLOCK_CELLS = 3;
const RAGGED = Object.freeze({ ashen: 9, open: 5 });

const VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
    mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
    gl_Position = vec4((m * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
    vUV = aUV;
}`;

const FRAGMENT = `#version 300 es
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uWorld;
uniform sampler2D uPlay;
uniform vec2 uBlocks;
uniform vec4 uFront;
uniform vec4 uMode;
uniform vec2 uShift;

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

vec3 ash(vec3 c) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return vec3(((l - 0.5) * ${ASH.contrast.toFixed(3)} + 0.5) * ${ASH.brightness.toFixed(3)});
}

float danger(vec3 c) {
    return smoothstep(0.3, 0.38, c.r - c.b) * smoothstep(0.07, 0.1, c.b - c.g) * smoothstep(0.42, 0.56, c.r);
}

void main() {
    vec3 c = texture(uWorld, clamp(vUV + uShift, 0.0, 1.0)).rgb;
    vec2 block = floor(vUV * uBlocks);
    float d = distance(block, uFront.xy) + (hash(block) - 0.5) * uFront.w;
    float inside = step(d, uFront.z);
    float rim = inside * step(uFront.z - 1.6, d);
    if (uMode.x > 0.5) {
        if (inside > 0.5 && rim < 0.5) discard;
        vec3 outer = mix(c, ash(c), uMode.y);
        finalColor = vec4(mix(outer, vec3(1.0, 0.97, 0.88), rim * uMode.z), 1.0);
        return;
    }
    // Un atardecer rosa no mata a nadie: el peligro se busca solo en lo que se juega.
    float play = step(0.5, texture(uPlay, clamp(vUV + uShift, 0.0, 1.0)).a);
    vec3 dead = mix(ash(c), c, danger(c) * play);
    vec3 col = mix(c, dead, inside);
    finalColor = vec4(mix(col, col * 0.45, rim), 1.0);
}`;

let program = null;

export function createWorldVeil() {
    const geometry = new MeshGeometry({
        positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    program ??= GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'world-veil', preferredFragmentPrecision: 'highp' });
    let photo = RenderTexture.create({ width: 1, height: 1 });
    /** Dónde está lo que se juega (su opacidad): solo la mira `ashen`. */
    let play = RenderTexture.create({ width: 1, height: 1 });
    const shader = new Shader({
        glProgram: program,
        resources: {
            uWorld: photo.source,
            uPlay: play.source,
            veilUniforms: {
                uBlocks: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
                /** x, y del origen (en bloques), radio e irregularidad. */
                uFront: { value: new Float32Array(4), type: 'vec4<f32>' },
                /** abrir (0/1), la foto en ceniza (0/1), fuerza del filo de luz. */
                uMode: { value: new Float32Array(4), type: 'vec4<f32>' },
                uShift: { value: new Float32Array(2), type: 'vec2<f32>' },
            },
        },
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.label = 'veil';
    mesh.visible = false;
    const u = shader.resources.veilUniforms.uniforms;

    /** @type {null | { kind: 'ashen' | 'open' | 'mute', t: number, delayS: number, lengthS: number, reach: number, done: (() => void) | null }} */
    let run = null;

    /** De dónde sale el frente, en fracción de la pantalla. Devuelve lo que hay hasta la esquina más lejana. */
    function from(x, y, ragged) {
        const [bw, bh] = u.uBlocks;
        const fx = x * bw;
        const fy = y * bh;
        u.uFront[0] = Math.floor(fx);
        u.uFront[1] = Math.floor(fy);
        u.uFront[3] = ragged;
        return Math.hypot(Math.max(fx, bw - fx), Math.max(fy, bh - fy)) + ragged;
    }

    /** Primero la nueva y luego fuera la vieja: Pixi deja inservible el shader al que se le quita su textura. */
    function replacePhoto(opts) {
        const old = photo;
        photo = RenderTexture.create(opts);
        shader.resources.uWorld = photo.source;
        old.destroy(true);
    }

    function replacePlay(width, height) {
        const old = play;
        play = RenderTexture.create({ width, height, resolution: 1, antialias: false, scaleMode: 'nearest' });
        shader.resources.uPlay = play.source;
        old.destroy(true);
    }

    return {
        /** Lo que va a la escena. */
        view: mesh,
        get active() {
            return mesh.visible;
        },
        get kind() {
            return run?.kind ?? null;
        },

        /**
         * Hace la foto. Quien llama deja visible solo lo que tiene que salir en ella.
         * @param {import('pixi.js').Renderer} renderer
         * @param {import('pixi.js').Container} stage
         * @param {{ screenWidth: number, screenHeight: number, cellPx: number }} view
         */
        capture(renderer, stage, view) {
            const { screenWidth: w, screenHeight: h } = view;
            if (photo.width !== w || photo.height !== h || photo.source.resolution !== renderer.resolution) {
                replacePhoto({ width: w, height: h, resolution: renderer.resolution, antialias: false, scaleMode: 'nearest' });
            }
            renderer.render({ container: stage, target: photo, clear: true });
            mesh.scale.set(w, h);
            u.uBlocks[0] = w / (view.cellPx * BLOCK_CELLS);
            u.uBlocks[1] = h / (view.cellPx * BLOCK_CELLS);
        },

        /** Apunta dónde está lo que se juega. Quien llama deja visible solo eso. */
        capturePlay(renderer, stage, { screenWidth: w, screenHeight: h }) {
            if (play.width !== w || play.height !== h) replacePlay(w, h);
            renderer.render({ container: stage, target: play, clear: true, clearColor: [0, 0, 0, 0] });
        },

        /**
         * Echa a andar el frente.
         * @param {{ kind: 'ashen' | 'open', x: number, y: number, lengthS: number, delayS?: number, ash?: boolean, rim?: number, done?: () => void }} o
         *        `x`, `y`: de dónde sale, en fracción de la pantalla. `ash`: la foto que se abre va en ceniza.
         */
        start({ kind, x, y, lengthS, delayS = 0, ash = true, rim = 1, done = null }) {
            const reach = from(x, y, RAGGED[kind]);
            u.uFront[2] = -RAGGED[kind];
            u.uMode[0] = kind === 'open' ? 1 : 0;
            u.uMode[1] = ash ? 1 : 0;
            u.uMode[2] = rim;
            u.uShift[0] = 0;
            u.uShift[1] = 0;
            run = { kind, t: 0, delayS, lengthS, reach, done };
            mesh.visible = true;
        },

        /** El mundo mudo. Quien llama rehace la foto en cada fotograma. */
        mute() {
            u.uFront[2] = -RAGGED.open;
            u.uFront[3] = RAGGED.open;
            u.uMode.set([1, 1, 1, 0]);
            u.uShift.fill(0);
            run = { kind: 'mute', t: 0, delayS: 0, lengthS: 0, reach: 0, done: null };
            mesh.visible = true;
        },

        /** Un claro de color que se abre hasta `reach` (fracción de la pantalla a lo ancho) y se cierra. */
        pulse({ x, y, reach, lengthS }) {
            if (run?.kind !== 'mute') return;
            from(x, y, RAGGED.open);
            run.t = 0;
            run.lengthS = lengthS;
            run.reach = reach * u.uBlocks[0];
        },

        /** @returns {boolean} true mientras el frente anda. */
        tick(dt) {
            if (run === null || run.t >= run.delayS + run.lengthS) return false;
            run.t += dt;
            if (run.kind === 'mute') {
                // Se abre en un tercio de lo que dura y se va cerrando.
                const k = Math.min(1, run.t / run.lengthS);
                const open = k < 0.3 ? 1 - (1 - k / 0.3) ** 2 : 1 - ((k - 0.3) / 0.7) ** 1.5;
                u.uFront[2] = open * (run.reach + RAGGED.open) - RAGGED.open;
                return true;
            }
            const k = Math.max(0, Math.min(1, (run.t - run.delayS) / run.lengthS));
            // La ceniza arranca deprisa y se arrastra al final; el color, al revés: revienta.
            const eased = run.kind === 'ashen' ? 1 - (1 - k) ** 2.2 : k ** 1.7;
            u.uFront[2] = k <= 0 ? -RAGGED[run.kind] : eased * run.reach;
            if (k < 1) return true;
            const { done, kind } = run;
            if (kind === 'open') this.clear();
            done?.();
            return false;
        },

        /** El frente, entero: la foto rehecha tras un cambio de tamaño. */
        finish() {
            if (run === null) return;
            run.t = run.delayS + run.lengthS;
            u.uFront[2] = 1e6;
        },

        /** Mueve la foto (el golpe de cámara), en fracción de la pantalla: sin enseñar los bordes. */
        shake(x, y) {
            u.uShift[0] = x;
            u.uShift[1] = y;
        },

        /** Fuera. */
        clear() {
            run = null;
            mesh.visible = false;
        },

        /** Suelta la foto (en el menú no hace falta: son varios megas en una pantalla grande). */
        release() {
            this.clear();
            if (photo.width !== 1) replacePhoto({ width: 1, height: 1 });
            if (play.width !== 1) replacePlay(1, 1);
        },
    };
}
