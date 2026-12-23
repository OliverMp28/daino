// Hacia dónde mira quien anda por el fondo (Wanderers.js). Puro y sin Pixi.

/**
 * Unidades por segundo hacia la izquierda: a partir de `back`, se ha dado la vuelta; por
 * debajo de `drift` es que anda a la derecha o está parado; entre las dos, sigue como iba.
 */
const TURN = Object.freeze({ back: 60, drift: 22 });

/**
 * NADIE ANDA DE ESPALDAS. Quien anda se vuelve hacia donde va, sin que su reparto tenga
 * que decirlo (playtest de dic 2026: un esqueleto que volvía a su sitio corría hacia
 * atrás). El paisaje se va hacia la izquierda, así que quien anda a la derecha más
 * despacio que él también retrocede un poco en la pantalla: eso no es darse la vuelta.
 *
 * @param {1 | -1} facing  Hacia dónde mira.
 * @param {number} speed   Lo que se mueve en la pantalla, en unidades por segundo.
 * @returns {1 | -1}
 */
export function facingOf(facing, speed) {
    if (speed < -TURN.back) return -1;
    return speed > -TURN.drift ? 1 : facing;
}
