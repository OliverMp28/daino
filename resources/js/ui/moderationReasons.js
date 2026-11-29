// Por qué se retira una canción (T07). Los ids son los del servidor
// (app/Models/AudioBlock.php); aquí, cómo se dice: a quien modera (`label`) y a su
// autor (`text`). Aparte de la pantalla de moderación, que solo carga quien modera.

export const REMOVAL_REASONS = Object.freeze([
    { id: 'copyright', label: 'Derechos', text: 'por derechos de autor' },
    { id: 'content', label: 'Contenido', text: 'por su contenido' },
    { id: 'quality', label: 'Calidad', text: 'porque no se puede jugar bien' },
    { id: 'other', label: 'Otro', text: 'por decisión de quien modera Daino' },
]);

/** @param {string | null | undefined} id */
export function reasonLabel(id) {
    return REMOVAL_REASONS.find((r) => r.id === id)?.label ?? 'Otro';
}

/** Lo que lee el autor en la ficha de su nivel retirado. */
export function removedText(id) {
    const why = REMOVAL_REASONS.find((r) => r.id === id)?.text;
    return `Se retiró del catálogo${why ? ` ${why}` : ''}. Solo la ves tú y no se puede volver a publicar.`;
}
