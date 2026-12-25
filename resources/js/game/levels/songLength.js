// Cuánto puede durar una canción para hacer un nivel con ella (T23, doc 10).
//
// Por abajo: en menos de esto no da tiempo ni a coger el ritmo (una de cinco segundos daba
// un nivel sin un solo obstáculo). Por arriba, lo que un móvil puede tener descodificado en
// memoria: 21 MB por minuto. Para PUBLICAR manda además el servidor, que tiene menos sitio
// (`PUBLISH_MAX_MINUTES`: PublishPolicy.php).
//
// Puro: lo usan el cargador y la pantalla de subir.

export const SONG_LENGTH = Object.freeze({ minS: 15, maxS: 12 * 60 });

/**
 * @param {number} durationS
 * @returns {{ code: 'too_short' | 'too_long', message: string } | null}
 */
export function songLengthProblem(durationS, L = SONG_LENGTH) {
    if (durationS < L.minS) return { code: 'too_short', message: `Es demasiado corta para hacer un nivel: necesita al menos ${L.minS} segundos.` };
    if (durationS > L.maxS) return { code: 'too_long', message: `Es demasiado larga: Daino admite canciones de hasta ${L.maxS / 60} minutos.` };
    return null;
}
