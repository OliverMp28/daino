// La primera canción (T21.4, doc 14): la historia de autor de la música propia de Daino.
//
// Pasa en el valle (registry.js, `first-song`) y se cuenta sin explicarla: aquí solo está
// cuándo ocurre cada cosa. Los momentos se anclan a la estructura de la canción, como los de
// One Day; quién hace qué, en entities/scenery/crewPlan.js.
//
//   callers   Quién llama y en qué momento. Se le contesta sin tener que hacer nada: su luz se
//             queda con Daino hasta el final (entities/StoryLights.js).
//   visits    Las eras por las que se pasa (rifts.js): cada una dura de un momento a otro, y se
//             va de una a la siguiente sin volver a casa. Donde el equipo no llega no las hay,
//             y quien llama viene al valle.
//   modes     Solo el mamut: un vuelo en mitad de esta historia la cortaría.

/** Un compás de la canción (126 pulsos por minuto). */
const BAR_S = 1.905;

export const FIRST_SONG_STORY = Object.freeze({
    id: 'first-song',
    label: 'La primera canción',
    minGapS: 2,
    moments: Object.freeze([
        { id: 'day', label: 'De día', hour: 16.2, at: () => 0 },
        {
            // La subida de la primera parte (36,2 s).
            id: 'shadow', label: 'Todos miran arriba', hour: 18.4,
            at: (o, m) => o.last(o.lifts, 0.1 * o.D, m('fell') - 4) ?? m('fell') - 7.6,
        },
        {
            // Un compás antes de que la canción se quede sola (45,7 s): el golpe.
            id: 'fell', label: 'La Roca', hour: 19.5,
            at: (o) => (o.first(o.bounds, 0.21 * o.D, 0.32 * o.D) ?? 0.23 * o.D) - BAR_S,
        },
        { id: 'alone', label: 'Silencio', hour: 21, at: (o, m) => m('fell') + 4 * BAR_S },
        // Uno cada cuatro compases, hacia atrás desde la segunda subida (104,8 s).
        { id: 'ember', label: 'Primera luz', hour: 22.6, at: (o, m) => m('root') - 12 * BAR_S },
        { id: 'tide', label: 'Segunda luz', hour: 23.2, at: (o, m) => m('root') - 8 * BAR_S },
        { id: 'spark', label: 'Tercera luz', hour: 23.8, at: (o, m) => m('root') - 4 * BAR_S },
        {
            id: 'root', label: 'Cuarta luz', hour: 24.4,
            at: (o) => o.first(o.lifts, 0.4 * o.D, 0.6 * o.D) ?? o.nearest(o.bounds, 0.5 * o.D, 0.42 * o.D, 0.58 * o.D) ?? 0.5 * o.D,
        },
        { id: 'all', label: 'Los cinco', hour: 25.2, at: (o, m) => m('root') + 7.5 * BAR_S },
        // El clímax (158,1 s) y, seis compases después, la nota que faltaba.
        { id: 'call', label: 'La llamada', hour: 28.6, at: (o) => o.climax?.start ?? 0.76 * o.D },
        { id: 'sunrise', label: 'Sale el sol', hour: { limb: 'rise', dh: 0.05 }, at: (o, m) => m('call') + 6 * BAR_S },
        { id: 'dawn', label: 'Quienes llegan', hour: 31, at: (o, m) => m('call') + 11 * BAR_S },
        { id: 'end', label: 'Fin', hour: 31.7, at: (o) => o.D },
    ]),
    holds: Object.freeze([]),
    modes: Object.freeze(['charge']),
    // El golpe hay que poder mirarlo.
    breaths: Object.freeze([{ at: 'fell', beforeS: 0.9, afterS: 1.6 }]),
    captions: Object.freeze([
        { at: 'day', afterS: 6, holdS: 5, text: 'Eran cinco.' },
        { at: 'alone', afterS: 1, holdS: 5.5, text: 'Echó a correr y no miró atrás.' },
        { at: 'dawn', afterS: 1, holdS: 6, text: 'Ya no corre para escapar.' },
    ]),
    callers: Object.freeze([
        { at: 'ember', who: 'ice' },
        { at: 'tide', who: 'pirate' },
        { at: 'spark', who: 'city' },
        { at: 'root', who: 'prehistory' },
    ]),
    visits: Object.freeze([
        { from: 'ember', until: 'tide', to: 'snow', hour: 21.5 },
        { from: 'tide', until: 'spark', to: 'coast', hour: 21.5 },
        { from: 'spark', until: 'root', to: 'city', hour: 20.6 },
    ]),
    tracks: Object.freeze({}),
    epilogueHour: 32.2,
});
