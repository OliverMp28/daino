// Obstáculo pasivo. No conoce ni al Dino ni al audio: el spawner le dice
// dónde está cada frame y physics.js resuelve la colisión con su hitbox.
//
// Ola 3 — dos cambios de fondo:
//   1. La posición la IMPONE el spawner desde el reloj de audio
//      (`placeAt`). Antes el obstáculo integraba `x -= speed * dt` por su
//      cuenta, lo que acumulaba deriva frente a la canción con cada tirón.
//   2. Es REUTILIZABLE. El spawner mantiene un pool por kind y los recicla con
//      `activate`/`deactivate` en vez de construir un Container + Sprite nuevo
//      por obstáculo y destruirlo al salir de pantalla. Una canción de 4 min
//      son ~250 obstáculos; con pool, unos pocos objetos vivos en total y cero
//      basura para el GC durante la partida.
//
// Kinds (config.js OBSTACLE_KIND):
//   CACTUS_SMALL — saguaro alto/angosto, apoyado en el suelo.
//   CACTUS_WIDE  — cluster de 3 cactus, bajo/ancho, apoyado en el suelo.
//   CACTUS_ROW*  — hilera de 2 a 8 saguaros: salto que exige precisión.
//   GATE_*       — paso de medusa: una medusa a la altura de la cabeza y un
//                  saguaro tras un hueco; hay que saltar justo en el hueco.
//   PTERO        — pterodáctilo volador (altitude > 0): se pasa agachándose.
//   CRYSTAL_*    — cristales de la antigravedad (Ola 6a), en el suelo o
//                  colgando del techo (el mismo sprite reflejado).
//   RING_JUMP    — orbe de doble salto (Ola 6c): un activador, no se choca. Se
//                  ilumina mientras está al alcance del Dino en el aire
//                  (setArmed) y al activarse se hincha y se apaga (onTriggered).
//   WALL*        — muros de la embestida (T13): se rompen. El muro desaparece y salen
//                  volando sus propios trozos (onSmashed). Las grietas de los duros se
//                  encienden según llegan y arden cuando ceden (approach).

import { Container, Sprite } from 'pixi.js';
import { GATE, OBSTACLE_KIND, OBSTACLE_ANIM_PERIOD_S, SMASH_FX } from '../config.js';
import { BASE_LOOK } from '../assets/look.js';
import { PIXEL_SCALE, texturePieces } from '../assets/pixelart.js';
import { smashReadiness } from '../systems/modes/charge.js';
import { obstacleHitbox, obstacleTopY } from '../systems/physics.js';

/** Duración del fundido de entrada cuando un obstáculo aparece ya dentro de pantalla. */
const FADE_IN_S = 0.18;

/** Activador usado (orbe): cuánto dura el golpe de escala y a qué opacidad se queda. */
const TRIGGER_POP = Object.freeze({ durationS: 0.22, scale: 0.45, restAlpha: 0.28 });

/** Activador al alcance del Dino: cuánto crece. */
const ARMED_SCALE = 1.18;

/** En cuántos golpes se encienden las grietas de un muro duro, de abajo arriba. */
const CRACK_BANDS = 6;

const between = ([a, b]) => a + (b - a) * Math.random();

export class Obstacle extends Container {
    /**
     * @param {string} kind  Clave de OBSTACLE_KIND.
     * @param {import('../assets/look.js').Look} [look]  El aspecto de la escena (T12): solo el dibujo.
     * @param {{ still?: boolean }} [opts]  `still`: movimiento reducido (un muro roto desaparece, sin trozos).
     */
    constructor(kind, look = BASE_LOOK, { still = false } = {}) {
        super();

        const def = OBSTACLE_KIND[kind];
        if (def === undefined) {
            // Nunca debería ocurrir: normalizeChart descarta kinds desconocidos.
            // Si llega aquí es un bug de integración, y es mejor fallar claro
            // que leer medidas de `undefined` a mitad de partida.
            throw new Error(`Obstacle: kind desconocido "${kind}".`);
        }

        this.kind = kind;
        this.def = def;
        this._look = look;
        this._frames = def.sprites;
        this._animPeriod = def.animPeriodS ?? OBSTACLE_ANIM_PERIOD_S;
        this._frameIdx = 0;
        this._flapT = 0;
        this._fadeT = FADE_IN_S;

        // Anclado a la base-centro para que el rebote al beat escale desde la
        // superficie (un cactus no despega). Lo que cuelga del techo es el mismo
        // sprite reflejado, con la base arriba. La caja lógica (x, y, w, h) no
        // cambia: el hitbox lo calcula physics.js con `def`, no con el sprite.
        this._ySign = def.surface === 'ceiling' ? -1 : 1;
        // Los activadores no se apoyan en nada: crecen desde su centro.
        this._sprite = new Sprite(this._look.texture(this._frames[0]));
        if (def.trigger !== undefined) {
            this._sprite.anchor.set(0.5, 0.5);
            this._sprite.position.set(def.w / 2, def.h / 2);
        } else {
            this._sprite.anchor.set(0.5, 1);
            this._sprite.position.set(def.w / 2, this._ySign > 0 ? def.h : 0);
        }
        this._sprite.scale.set(PIXEL_SCALE, PIXEL_SCALE * this._ySign);
        this.addChild(this._sprite);
        // Lo que flota en un paso puede colgar de algo (la cadena del bloque de hielo): un
        // dibujo que sube desde su centro hasta salirse de la vista. No se choca con él.
        const hanger = def.gate === true && def.mode === 'run' ? look.hanger() : null;
        if (hanger !== null) {
            const s = new Sprite(hanger);
            s.anchor.set(0.5, 1);
            s.scale.set(PIXEL_SCALE);
            s.position.set((GATE.leftPadCells + GATE.floater.wCells / 2) * PIXEL_SCALE, PIXEL_SCALE);
            this.addChildAt(s, 0);
        }
        /** Las grietas de un muro duro: sus franjas encendidas, de abajo arriba, y el muro ardiendo encima. */
        this._cracks = def.hotSprite !== undefined ? this._crack(def) : null;
        this._heat = 0;
        /** Trozos del muro, en su sitio y apagados hasta que se rompe (con `alpha`: no rehacen la lista de dibujo). */
        this._pieces = def.smash !== undefined && !still ? this._cut(def) : [];
        /** Segundos desde que se rompió (∞ = entero). */
        this._smashT = Infinity;
        this._beat = 0;
        /** Segundos desde que se activó (∞ = sin activar). Solo los activadores. */
        this._popT = Infinity;
        /** Al alcance del Dino (solo los activadores con `armedSprite`). */
        this._armed = false;

        this.visible = false;
    }

    /**
     * Rebote al beat (Ola 5): todo el mundo late con la canción, no solo el
     * fondo. Solo visual; estira en vertical y encoge un poco en horizontal.
     * @param {number} pulse  [0,1], 1 justo en el golpe.
     */
    setBeat(pulse) {
        // Un paso de medusa no late: estirarlo desde el suelo movería la medusa y su hueco.
        // Ni un muro duro: su reloj son las grietas.
        if (this.def.gate === true || this._cracks !== null || Math.abs(pulse - this._beat) < 0.01 || this._popT < Infinity || this._armed) return;
        this._beat = pulse;
        if (this.def.smash !== undefined) {
            // Su dibujo no está en el centro de su caja: estirado a lo ancho, se movería la cara.
            this._sprite.scale.y = PIXEL_SCALE * (1 + 0.05 * pulse);
            return;
        }
        this._sprite.scale.set(PIXEL_SCALE * (1 - 0.04 * pulse), PIXEL_SCALE * (1 + 0.09 * pulse) * this._ySign);
    }

    /** Las capas encendidas de un muro duro, apagadas (con `alpha`, como sus trozos). */
    _crack(def) {
        const [x, y, w, h] = def.hitParts[0].map((v) => v / PIXEL_SCALE);
        const layer = (texture, at) => {
            const s = new Sprite(texture);
            s.scale.set(PIXEL_SCALE);
            s.position.set(at.x * PIXEL_SCALE, at.y * PIXEL_SCALE);
            s.alpha = 0;
            this.addChild(s);
            return s;
        };
        const bands = texturePieces(this._look.texture(def.litSprite), { x, y, w, h }, w, h / CRACK_BANDS).map((p) => layer(p.texture, p)).reverse();
        return { bands, hot: layer(this._look.texture(def.hotSprite), { x: 0, y: 0 }) };
    }

    /**
     * Lo que falta para que un muro duro ceda se ve en sus grietas (modes/charge.js,
     * `smashReadiness`): se encienden de abajo arriba y, cuando embestir ya lo rompería,
     * arden enteras. Si se embiste antes de tiempo, se apagan. "Cuándo pulsar" se ve, como
     * en el orbe, y no hay que leerlo.
     */
    approach(toCrossS, speedPxS, rider = null) {
        const heat = Math.floor(smashReadiness(this.def, toCrossS, speedPxS, rider) * CRACK_BANDS);
        if (heat === this._heat) return;
        this._heat = heat;
        const { bands, hot } = this._cracks;
        bands.forEach((s, i) => { s.alpha = i < heat ? 1 : 0; });
        hot.alpha = heat === CRACK_BANDS ? 1 : 0;
    }

    _cool() {
        this._heat = 0;
        if (this._cracks === null) return;
        for (const s of this._cracks.bands) s.alpha = 0;
        this._cracks.hot.alpha = 0;
    }

    /** El dibujo del muro, cortado en trozos sueltos (el de uno duro, ardiendo: así se rompe). */
    _cut(def) {
        const [x, y, w, h] = def.hitParts[0].map((v) => v / PIXEL_SCALE);
        const { wCells, hCells } = SMASH_FX.piece;
        const whole = def.hotSprite === undefined ? this._sprite.texture : this._look.texture(def.hotSprite);
        return texturePieces(whole, { x, y, w, h }, wCells, hCells).map((p) => {
            const s = new Sprite(p.texture);
            s.anchor.set(0.5);
            s.scale.set(PIXEL_SCALE);
            s.alpha = 0;
            this.addChild(s);
            return { s, x0: (p.x + p.w / 2) * PIXEL_SCALE, y0: (p.y + p.h / 2) * PIXEL_SCALE, half: (p.h / 2) * PIXEL_SCALE, vx: 0, vy: 0, turnS: 1 };
        });
    }

    /**
     * El mamut lo ha roto (spawner.strikeAt): sus trozos salen con el empuje.
     * @param {number} worldSpeed  px/s: el muro se va hacia atrás a esa velocidad, y sus trozos, menos.
     */
    onSmashed(worldSpeed) {
        this._smashT = 0;
        this._sprite.alpha = 0;
        this._cool();
        for (const p of this._pieces) {
            // Los de arriba saltan más; los del pie salen rasos.
            const up = 0.35 + 0.65 * (1 - p.y0 / this.def.h);
            p.vx = worldSpeed * between(SMASH_FX.forward);
            p.vy = -between(SMASH_FX.upPxS) * up;
            p.turnS = 0.05 + 0.12 * Math.random();
            p.s.position.set(p.x0, p.y0);
            p.s.rotation = 0;
            p.s.alpha = 1;
        }
    }

    _tickPieces(dt) {
        this._smashT += dt;
        const fade = Math.min(1, (SMASH_FX.lifeS - this._smashT) / SMASH_FX.fadeS);
        for (const p of this._pieces) {
            const s = p.s;
            s.alpha = Math.max(0, fade);
            const floor = this.def.h - p.half;
            if (s.y >= floor && p.vy > 0) {
                // En el suelo se queda donde cae, y el mundo se lo lleva.
                s.y = floor;
                continue;
            }
            p.vy += SMASH_FX.gravity * dt;
            s.x += p.vx * dt;
            s.y = Math.min(floor, s.y + p.vy * dt);
            // A cuartos de vuelta: siguen siendo píxeles.
            s.rotation = (Math.PI / 2) * Math.floor(this._smashT / p.turnS);
        }
    }

    /** El Dino activó este orbe: se hincha y se apaga, y ya no vale (spawner.markTriggerUsed). */
    onTriggered() {
        this.setArmed(false);
        this._popT = 0;
    }

    /**
     * El Dino está a su alcance en el aire: pulsar ahora lo activaría. Se pinta
     * en claro y crece, para que "cuándo pulsar" se vea y no haya que adivinarlo.
     * @param {boolean} on
     */
    setArmed(on) {
        const sprite = this.def.armedSprite;
        if (sprite === undefined || on === this._armed || this._popT < Infinity) return;
        this._armed = on;
        this._sprite.texture = this._look.texture(on ? sprite : this._frames[this._frameIdx]);
        const k = on ? ARMED_SCALE : 1;
        this._sprite.scale.set(PIXEL_SCALE * k, PIXEL_SCALE * k * this._ySign);
    }

    /**
     * Pone el obstáculo en juego. Llamado por el pool al reutilizarlo.
     * @param {boolean} fadeIn  true si nace ya dentro del viewport (entrada suave).
     */
    activate(fadeIn) {
        this._frameIdx = 0;
        this._flapT = 0;
        this._sprite.texture = this._look.texture(this._frames[0]);
        this._fadeT = fadeIn ? 0 : FADE_IN_S;
        this.alpha = fadeIn ? 0 : 1;
        this._popT = Infinity;
        this._armed = false;
        this._smashT = Infinity;
        this._sprite.alpha = 1;
        for (const p of this._pieces) p.s.alpha = 0;
        this._cool();
        this._sprite.scale.set(PIXEL_SCALE, PIXEL_SCALE * this._ySign);
        this.visible = true;
    }

    /** Lo retira de escena sin destruirlo, listo para volver al pool. */
    deactivate() {
        this.visible = false;
    }

    /**
     * @param {number} x        Borde izquierdo en coordenadas de stage.
     * @param {number} groundY  Suelo actual — se relee cada frame, así que un
     *                          resize a mitad de partida recoloca también los
     *                          obstáculos ya en pantalla (los del techo, con él).
     */
    placeAt(x, groundY) {
        this.x = x;
        this.y = obstacleTopY(this.def, groundY);
    }

    /**
     * Animación de aleteo y fundido de entrada. Solo visual.
     * @param {number} dt
     */
    animate(dt) {
        if (this._smashT < SMASH_FX.lifeS) this._tickPieces(dt);
        if (this._popT < Infinity) {
            this._popT += dt;
            const k = Math.min(1, this._popT / TRIGGER_POP.durationS);
            const grow = 1 + TRIGGER_POP.scale * Math.sin(k * Math.PI * 0.5);
            this._sprite.scale.set(PIXEL_SCALE * grow, PIXEL_SCALE * grow * this._ySign);
            this.alpha = 1 - (1 - TRIGGER_POP.restAlpha) * k;
            return;
        }
        if (this._fadeT < FADE_IN_S) {
            this._fadeT = Math.min(FADE_IN_S, this._fadeT + dt);
            this.alpha = this._fadeT / FADE_IN_S;
        }
        if (this._frames.length > 1 && !this._armed) {
            this._flapT += dt;
            if (this._flapT >= this._animPeriod) {
                this._flapT -= this._animPeriod;
                this._frameIdx = (this._frameIdx + 1) % this._frames.length;
                this._sprite.texture = this._look.texture(this._frames[this._frameIdx]);
            }
        }
    }

    /**
     * Rectángulo de colisión. La geometría vive en `physics.obstacleHitbox` —
     * la comparte el simulador de jugabilidad.
     * @returns {{ x: number, y: number, w: number, h: number }}
     */
    getHitbox() {
        return obstacleHitbox(this.def, this.x, this.y);
    }
}
