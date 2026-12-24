// La salida del sonido (T15.2, doc 14): donde se juntan la canción y lo que suena al
// jugar, sin que chasquee.
//
// Muchas canciones están grabadas al máximo: lo que se sume encima se saldría y el
// altavoz lo recortaría con un chasquido. Dos cosas lo evitan, y ninguna se nota:
//   - la canción baja un decibelio (`HEADROOM`);
//   - lo que aun así se pase de ahí se dobla en vez de cortarse (`bend`). La canción sola
//     no llega nunca a esa parte: suena exactamente como está grabada.
//
// Un doblez y no un compresor: el compresor del navegador retrasa el sonido unos
// milisegundos, y aquí todo va contado contra ese reloj.

export const HEADROOM = 0.88;

/** Hasta dónde admite el doblez sin recortar, y en cuántos puntos se le dibuja la curva. */
const REACH = 2;
const POINTS = 4097;

/** Recto hasta `HEADROOM`; de ahí en adelante se acerca a 1 sin llegar. */
export function bend(x) {
    const a = Math.abs(x);
    if (a <= HEADROOM) return x;
    const room = 1 - HEADROOM;
    return Math.sign(x) * (HEADROOM + room * Math.tanh((a - HEADROOM) / room));
}

/**
 * @param {BaseAudioContext} ctx
 * @returns {{ song: GainNode, sfx: GainNode }}  A dónde se enchufan la canción y los sonidos.
 */
export function createOutput(ctx) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = Float32Array.from({ length: POINTS }, (_, i) => bend(((i / (POINTS - 1)) * 2 - 1) * REACH));
    // La curva se lee entre −1 y 1.
    const fit = ctx.createGain();
    fit.gain.value = 1 / REACH;
    fit.connect(shaper).connect(ctx.destination);

    const song = ctx.createGain();
    song.gain.value = HEADROOM;
    song.connect(fit);
    const sfx = ctx.createGain();
    sfx.connect(fit);
    return { song, sfx };
}
