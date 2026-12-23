// Preparar el arte de una escena sin congelar la pantalla de carga (T12).
//
// El arte de una era se dibuja con código la primera vez que se entra en ella: unas
// décimas en un ordenador, un par de segundos en un móvil. Las capas que lo necesitan
// declaran `prepare(def)`, y el registro (index.js) lo espera al cargar la escena: cada
// pieza por separado y soltando el hilo cada poco, para que "Preparando nivel" siga
// moviéndose. Al montar la capa ya está todo dibujado.

/** Cuánto se trabaja seguido antes de soltar el hilo: menos de un fotograma. */
const SLICE_MS = 10;

/** @returns {() => Promise<void>}  Se espera entre pieza y pieza: suelta el hilo si toca. */
export function breather() {
    let since = performance.now();
    return async () => {
        if (performance.now() - since < SLICE_MS) return;
        await new Promise((r) => { setTimeout(r, 0); });
        since = performance.now();
    };
}
