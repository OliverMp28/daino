// Las eras (T12, doc 13): el viaje de Daino, contado con los escenarios que ya hay.
//
// LA HISTORIA. La noche que cayó la Gran Roca el mundo se quedó en silencio, y sin
// sonido no corre el tiempo (T15, doc 14). Daino echó a correr y no ha parado. Cada
// canción lo lleva a otra era; él busca la suya. Por eso el orden no es el de los
// libros: empieza en el hielo que trajo la Roca y acaba en casa, que es lo más difícil.
//
// Una era es una propiedad de la ESCENA (`era` en scenes/registry.js): el nivel no guarda
// nada, y si su escenario cambia, cambia de era. Todas están abiertas desde el principio
// (decisión del user, 23 dic 2026): sin candados.
//
// Se cuenta sin parar el juego: el catálogo agrupa los oficiales por era con una frase,
// al empezar un nivel se lee dónde se está, y lo demás pasa detrás (en la Era glacial,
// una cría de mamut que se queda atrás: entities/scenery/glacierPlan.js; en los Mares
// piratas, un barco que no debería estar ahí; en la Ciudad, un letrero que corre; y en
// la Prehistoria, la noche que empezó todo).
//
// Puro.

/** Lo que se lee sobre el viaje entero, en el catálogo. */
export const JOURNEY_LINE = 'La Gran Roca dejó el mundo en silencio. Mientras suena una canción, el tiempo corre y Daino corre con él: busca a los suyos.';

/** En el orden del viaje. `label` va en la letra de celdas; `line`, una frase. */
export const ERAS = Object.freeze([
    Object.freeze({ id: 'ice', label: 'Era glacial', line: 'La Roca trajo el hielo. Una manada cruza el mar helado y una cría se ha quedado atrás.' }),
    Object.freeze({ id: 'pirate', label: 'Mares piratas', line: 'Barcos que se van con el sol y un faro encendido por si vuelven. De noche navega otro.' }),
    Object.freeze({ id: 'city', label: 'Ciudad', line: 'Aquí ya no queda ninguno: un esqueleto en el museo, un letrero que corre y unas aves que no saben de quién vienen.' }),
    Object.freeze({ id: 'prehistory', label: 'Prehistoria', line: 'Su casa, la noche en que cayó la Roca. Esta vez, a correr hasta el alba.' }),
]);

/** La era de una escena, o null si no tiene. */
export function eraOf(scene) {
    return ERAS.find((e) => e.id === scene?.era) ?? null;
}
