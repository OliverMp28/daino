// La estela del Dino (T15.3): con la racha, su propia carrera se queda un instante
// detrás de él, en el color de los efectos; con el mundo despierto, en oro.
//
// Son copias de su dibujo de hace unas centésimas, sin tocar nada: comparten la textura
// que lleva puesta (cambian de postura a la vez que él, así que no rehacen la lista de
// dibujo por su cuenta) y se apagan con `alpha`. No chocan con nada.

import { Container, Sprite } from 'pixi.js';

const GHOSTS = 5;
/** Cada cuánto va una detrás de otra, y cuánto se queda atrás con el mundo (1, del todo). */
const GAP_S = 0.036;
const DRAG = 0.5;
/** Cuánto se ve la primera en cada nivel de la racha. */
const ALPHA = Object.freeze([0, 0, 0.3, 0.38, 0.5]);
const GOLD = 0xffcf7a;
/** Instantes que se recuerdan: los de la última a 144 Hz, con margen. */
const MEMORY = 48;

/**
 * @param {import('./Dino.js').Dino} dino
 * @param {Container} layer  Donde está el Dino: la estela va justo detrás.
 */
export function createWake(dino, layer) {
    const container = new Container({ label: 'wake' });
    layer.addChildAt(container, layer.getChildIndex(dino));
    const ghosts = Array.from({ length: GHOSTS }, () => {
        const s = new Sprite(dino.figure.texture);
        s.anchor.set(0.5, 1);
        s.alpha = 0;
        container.addChildAt(s, 0);
        return s;
    });
    /** Dónde estaba: t, y, giro, escalas. Un anillo, sin asignar nada por fotograma. */
    const past = new Float32Array(MEMORY * 5);
    let head = 0;
    let filled = 0;
    let clock = 0;
    let strength = 0;

    return {
        container,
        /**
         * @param {number} dt
         * @param {{ level: number, speed: number, tint: number }} o
         */
        tick(dt, { level, speed, tint }) {
            clock += dt;
            const f = dino.figure;
            const at = head * 5;
            past[at] = clock;
            past[at + 1] = dino.y + f.y;
            past[at + 2] = f.rotation;
            past[at + 3] = f.scaleX;
            past[at + 4] = f.scaleY;
            head = (head + 1) % MEMORY;
            filled = Math.min(MEMORY, filled + 1);

            // A lomos del mamut la estela la pone él, y muerto no hay carrera.
            const target = dino.dead || dino.mode === 'charge' ? 0 : ALPHA[Math.min(level, ALPHA.length - 1)];
            strength += (target - strength) * (1 - Math.exp(-dt * (target > strength ? 7 : 4)));
            if (strength < 0.004) {
                if (strength !== 0) for (const s of ghosts) s.alpha = 0;
                strength = 0;
                return;
            }
            const color = level >= 4 ? GOLD : tint;
            let j = 0;
            ghosts.forEach((s, i) => {
                const want = clock - (i + 1) * GAP_S;
                while (j < filled - 1 && past[((head - 1 - j + MEMORY) % MEMORY) * 5] > want) j++;
                const p = ((head - 1 - j + MEMORY) % MEMORY) * 5;
                s.texture = f.texture;
                s.tint = color;
                s.position.set(dino.x + f.x - speed * (i + 1) * GAP_S * DRAG, past[p + 1]);
                s.rotation = past[p + 2];
                s.scale.set(past[p + 3], past[p + 4]);
                s.alpha = strength * (1 - i / GHOSTS);
            });
        },
        dispose() {
            container.parent?.removeChild(container);
            container.destroy({ children: true });
        },
    };
}
