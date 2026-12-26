// La raja del cielo (T17, doc 14): por ella se ve la otra era, y al abrirse del todo se
// está en ella. Cuándo, lo dice scenes/rifts.js; quién cambia de mundo, el engine.
//
//   crack   Una raja dentada baja del cielo y se ensancha con cada golpe. Por dentro se ve
//           una foto de la otra era, hecha al preparar el nivel. Nunca llega a la franja donde se juega.
//   open    Lo de antes se queda en una foto y la raja se abre hasta que no queda nada de
//           ella: detrás está ya la otra era, viva.
//   close   Al revés: la foto es la de la visita, y se encoge hasta ser una raya de luz.
//
// Nunca se pintan dos mundos a la vez: lo que se va es siempre una foto (como en
// WorldVeil.js). Va entre el escenario y lo que se juega, que no se tapa ni un instante.

import { GlProgram, Mesh, MeshGeometry, RenderTexture, Shader } from 'pixi.js';

/** Celdas del arte de cada bloque de la raja. */
const BLOCK_CELLS = 2;
/** La raja antes de abrirse, en bloques: medio ancho y lo que baja, de la primera grieta a la víspera. */
const CRACK = Object.freeze({ half: Object.freeze([0.3, 8]), down: Object.freeze([0.3, 1]) });
/** Lo que se tuerce, en bloques. */
const BEND = 13;
/** Segundos: lo que tarda en abrirse, en cerrarse y en borrarse la cicatriz. */
export const RIFT_S = Object.freeze({ open: 0.42, close: 0.5, scar: 0.7 });
/** La foto de la otra era es para verla por una raja: con la mitad de detalle sobra. */
const GLIMPSE_DETAIL = 0.5;

const VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uRect;
void main() {
    vec2 at = uRect.xy + aPosition * uRect.zw;
    mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
    gl_Position = vec4((m * vec3(at, 1.0)).xy, 0.0, 1.0);
    vUV = uRect.xy + aUV * uRect.zw;
}`;

const FRAGMENT = `#version 300 es
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uPhoto;
uniform sampler2D uGlimpse;
uniform vec2 uBlocks;
uniform vec4 uSlit;
uniform vec4 uLook;

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

/** Un quebrado de -0,5 a 0,5, con un codo en cada entero. */
float zig(float y, float seed) {
    float i = floor(y);
    return mix(hash(vec2(i, seed)), hash(vec2(i + 1.0, seed)), y - i) - 0.5;
}

void main() {
    vec2 b = floor(vUV * uBlocks);
    // Como un rayo: de codo en codo, y cada lado con su filo.
    float bend = zig(b.y / 11.0, 1.0) * uSlit.w + zig(b.y / 4.0, 2.0) * uSlit.w * 0.4;
    float down = b.y / uSlit.z;
    float body = down < 1.0 ? uSlit.y * pow(1.0 - down, 0.55) : -9.0;
    float side = b.x < uSlit.x + bend ? 4.0 : 5.0;
    body += zig(b.y / 3.0, side) * min(6.0, max(0.0, body));
    float d = abs(b.x - uSlit.x - bend) - body;
    vec4 c = vec4(0.0);
    if (d <= 0.0 && uSlit.y > 0.2) {
        if (uLook.y > 1.5) c = vec4(texture(uGlimpse, vUV).rgb, 1.0);
        else if (uLook.y > 0.5) c = vec4(texture(uPhoto, vUV).rgb, 1.0);
    } else {
        if (uLook.x > 0.5) c = vec4(texture(uPhoto, vUV).rgb, 1.0);
        float glow = d <= 1.0 ? 1.0 : d <= 2.0 ? 0.34 : d <= 3.0 ? 0.12 : 0.0;
        c = mix(c, vec4(1.0, 0.95, 0.8, 1.0), glow * uLook.z);
    }
    if (c.a < 0.004) discard;
    finalColor = c;
}`;

let program = null;

export function createRift() {
    const geometry = new MeshGeometry({
        positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    program ??= GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'rift', preferredFragmentPrecision: 'highp' });
    let photo = RenderTexture.create({ width: 1, height: 1 });
    let glimpse = RenderTexture.create({ width: 1, height: 1 });
    const shader = new Shader({
        glProgram: program,
        resources: {
            uPhoto: photo.source,
            uGlimpse: glimpse.source,
            riftUniforms: {
                /** El trozo de pantalla que se pinta: la raja sola no tiene por qué costar la pantalla entera. */
                uRect: { value: new Float32Array([0, 0, 1, 1]), type: 'vec4<f32>' },
                uBlocks: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
                /** Centro, medio ancho y punta (en bloques), y lo que se tuerce. */
                uSlit: { value: new Float32Array([0, 0, 1, BEND]), type: 'vec4<f32>' },
                /** Fuera (0 nada, 1 la foto), dentro (0 nada, 1 la foto, 2 la otra era) y el filo de luz. */
                uLook: { value: new Float32Array(4), type: 'vec4<f32>' },
            },
        },
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.label = 'rift';
    mesh.visible = false;
    const u = shader.resources.riftUniforms.uniforms;

    /** Dónde está, en fracción de la pantalla, y hasta dónde baja la raja (el horizonte). */
    let at = 0.6;
    let floor = 0.5;
    /** @type {null | { kind: 'hold' | 'open' | 'close' | 'scar', t: number, half: number, tip: number }} */
    let run = null;

    /** Primero la nueva y luego fuera la vieja (WorldVeil.js). */
    function fit(name, old, w, h, resolution) {
        if (old.width === w && old.height === h && old.source.resolution === resolution) return old;
        const next = RenderTexture.create({ width: w, height: h, resolution, antialias: false, scaleMode: 'nearest' });
        shader.resources[name] = next.source;
        old.destroy(true);
        return next;
    }

    function slit(half, tip) {
        u.uSlit[0] = Math.floor(at * u.uBlocks[0]);
        u.uSlit[1] = half;
        u.uSlit[2] = Math.max(1, tip);
    }
    const whole = () => u.uRect.set([0, 0, 1, 1]);
    /** Solo alrededor de la raja. */
    function narrow(half, tip) {
        const w = (2 * (half * 1.5 + BEND + 6)) / u.uBlocks[0];
        u.uRect.set([at - w / 2, 0, w, Math.min(1, (tip + 1) / u.uBlocks[1])]);
    }
    const look = (outside, inside, rim) => u.uLook.set([outside, inside, rim, 0]);

    return {
        view: mesh,
        get active() { return mesh.visible; },

        /** @param {{ screenWidth: number, screenHeight: number, cellPx: number }} view  @param {{ x: number, floorY: number }} o  En fracción de la pantalla. */
        place({ screenWidth: w, screenHeight: h, cellPx }, { x, floorY }) {
            at = x;
            floor = floorY;
            u.uBlocks[0] = w / (cellPx * BLOCK_CELLS);
            u.uBlocks[1] = h / (cellPx * BLOCK_CELLS);
        },

        /** La foto de lo que se va, o la de la otra era. Quien llama deja visible solo lo que sale. */
        shoot(which, renderer, stage, { screenWidth: w, screenHeight: h }) {
            if (which === 'glimpse') glimpse = fit('uGlimpse', glimpse, w, h, renderer.resolution * GLIMPSE_DETAIL);
            else photo = fit('uPhoto', photo, w, h, renderer.resolution);
            renderer.render({ container: stage, target: which === 'glimpse' ? glimpse : photo, clear: true });
        },

        /** La raja, con lo que ha crecido (0..1). */
        crack(k) {
            if (run !== null && run.kind !== 'scar') return;
            run = null;
            const half = CRACK.half[0] + (CRACK.half[1] - CRACK.half[0]) * k ** 1.5;
            const tip = floor * u.uBlocks[1] * (CRACK.down[0] + (CRACK.down[1] - CRACK.down[0]) * k ** 0.6);
            slit(half, tip);
            narrow(half, tip);
            look(0, 2, Math.min(1, k * 6));
            mesh.visible = true;
        },

        /** Tapa el mundo con la foto mientras debajo se cambia: al ir, con la raja puesta; al volver, entera. `seen`: por la raja se estaba viendo adónde se va. */
        hold(going, seen = true) {
            const half = going ? Math.max(CRACK.half[0], u.uSlit[1]) : u.uBlocks[0] * 2;
            const tip = going ? Math.max(u.uSlit[2], floor * u.uBlocks[1] * CRACK.down[0]) : u.uBlocks[1] * 3;
            slit(half, tip);
            whole();
            look(going ? 1 : 0, going && seen ? 2 : 1, going ? 1 : 0);
            run = { kind: 'hold', t: 0, half, tip };
            mesh.visible = true;
        },
        open() {
            if (run === null) return;
            run = { ...run, kind: 'open', t: 0 };
            look(1, 0, 1);
        },
        close() {
            run = { kind: 'close', t: 0, half: u.uBlocks[0] * 0.8, tip: u.uBlocks[1] * 3 };
            look(0, 1, 1);
        },

        tick(dt) {
            if (run === null || run.kind === 'hold') return;
            run.t += dt;
            const k = Math.min(1, run.t / RIFT_S[run.kind]);
            const [bw, bh] = u.uBlocks;
            if (run.kind === 'open') {
                // Cede despacio y revienta.
                const e = k ** 1.9;
                slit(run.half + (bw * 0.85 - run.half) * e, run.tip + (bh * 3 - run.tip) * Math.min(1, k * 2.2));
                if (k >= 1) this.clear();
            } else if (run.kind === 'close') {
                const e = 1 - (1 - k) ** 2.4;
                const tip = run.tip + (floor * bh - run.tip) * e;
                slit(run.half * (1 - e), tip);
                if (k >= 1) run = { kind: 'scar', t: 0, half: 0, tip };
            } else if (run.kind === 'scar') {
                slit(0, run.tip);
                narrow(0, run.tip);
                look(0, 0, 1 - k);
                if (k >= 1) this.clear();
            }
        },

        clear() {
            run = null;
            u.uSlit[1] = 0;
            mesh.visible = false;
        },
        /** Suelta las fotos: son varios megas en una pantalla grande. */
        dispose() {
            this.clear();
            mesh.destroy();
            geometry.destroy(true);
            shader.destroy();
            photo.destroy(true);
            glimpse.destroy(true);
        },
    };
}
