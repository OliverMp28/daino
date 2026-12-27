// Registro de escenas (T01, doc 11 §2.5): UNA ESCENA ES UNA ENTRADA.
//
// Una escena declara su paleta (palettes.js), su ciclo (skyClock.js), cómo se
// mueven sus astros y qué capas pinta el escenario (entities/scenery/). Añadir
// una escena nueva es una entrada aquí y, si hace falta, un tipo de capa nuevo;
// ni el juego ni el charter cambian.
//
// T02 (doc 11): un escenario tiene tres capas de personalidad.
//   - AMBIENTE (`kind: 'ambient'`): dónde pasa, genérico y reutilizable (la
//     Cordillera, la Costa…). Los `selectable` los puede elegir quien sube un
//     nivel; su lista se repite en app/Services/SceneCatalog.php (un test vigila
//     que coincidan).
//   - ARCO del ambiente (`arc`, weather.js): lo que le pasa con la canción, en
//     curvas por hora del cielo (la tormenta que estalla con el clímax, las
//     ventanas de la ciudad que se encienden al caer la noche). Cualquier nivel lo
//     tiene sin que nadie programe nada.
//   - HISTORIA DE AUTOR (`kind: 'story'`, T02.6): momentos coreografiados para
//     UNA canción oficial. Nunca `selectable`.
// La escena no toca el juego (ni el chart, ni las marcas): por eso su autor la
// puede cambiar siempre.
//
// Por dentro, lugar y clima se componen: la lluvia es una capa que vale para la
// Costa y para la Cordillera. A quien sube se le enseñan ambientes ya probados.
//
// T03 (doc 11): LA ESCENA MANDA SOBRE LOS EFECTOS de la música. Dice dónde vive su
// espectro (una capa `spectrum` tras una silueta; el mar lo lleva en sus crestas
// y la ciudad, además, en sus ventanas)
// y, si hace falta, su política `fx` (fx/policy.js): qué efectos permite o veta,
// cuánto los atenúa y de qué color van. Los ambientes no declaran nada (valen
// todos), salvo los de cielo cerrado, que vetan las firmas del cielo: su firma es
// su clima (T03.3). Una historia de autor es dueña de su horizonte, su sol y su mar, y lo
// declara aquí; no hay casos especiales en el shader ni en la partida.
//
// Puro y sin Pixi: los tests validan el registro entero (paletas, ciclos, capas
// y legibilidad de cada escena).

import { SKY_CYCLES, SKY_RULES } from './skyClock.js';
import { SKY_PALETTES } from './palettes.js';
import { STORY_DEFS, bindStory } from './stories/index.js';

/** Forma de un id de escena: es lo que se guarda en `levels.scene` (migración 012). */
export const SCENE_ID_PATTERN = /^[a-z][a-z0-9-]{1,31}$/;

/**
 * @typedef {object} SceneDef
 * @property {string} id
 * @property {string} label         Nombre para quien sube un nivel y para el panel dev.
 * @property {string} era           A qué era del viaje pertenece (scenes/eras.js, T12).
 * @property {'ambient' | 'story'} kind
 * @property {boolean} selectable   Se puede elegir para un nivel (solo ambientes).
 * @property {string} blurb         Una línea que describe el ambiente en el selector.
 * @property {keyof typeof SKY_PALETTES} palette
 * @property {keyof typeof SKY_CYCLES | 'story'} cycle  `story`: el ciclo de su historia (T02.6).
 * @property {number} menuHour      Hora del cielo en el menú (y de la muestra del selector).
 * @property {number} horizonRise   Altura del horizonte del cielo sobre el suelo, en
 *   unidades de mundo. 0: el horizonte es la línea del suelo (la cordillera lo tapa
 *   entero). La Costa lo sube para que el mar llegue hasta él y el sol se ponga en
 *   el agua a la vista.
 * @property {{ deep: string, night?: string, bright?: [number, number] }} [sea]  Color del agua profunda (`night`, de noche; `bright`, skyModel.js); el resto del mar lo
 *   pone el cielo que refleja (skyModel.js). Solo en escenas con capa `sea`.
 * @property {string} [wardrobe]    Vestuario de los obstáculos (T12, assets/look.js): los
 *   mismos, dibujados con lo que hay en esa época y perfilados. Sin él, los de siempre.
 * @property {{ to: string, hour: number, quiet: Array<[number, number]> }} [rift]  Las grietas
 *   (T17, rifts.js): a qué escena se pasa, a qué hora se la ve, y a qué horas de aquí se puede
 *   ir uno sin perderse nada. Solo entre escenas con vestuario: lo que se juega va perfilado.
 * @property {Array<[number, number]>} [call]  A qué horas puede haber aquí una llamada de lejos
 *   (T18, systems/farCall.js): cuando no se está contando otra cosa. La hace la capa `kin`. Sin él, no llama nadie.
 * @property {{ tint: string, mix: number, dark: number }} [overcast]  El cielo
 *   cubierto de la escena: hacia qué color va (`tint`), cuánto (`mix`) y cuánto se
 *   oscurece (`dark`) con el arco `overcast` a tope.
 * @property {Partial<Record<'overcast' | 'rain' | 'lightning' | 'snow' | 'windows', Array<[number, number]>>>} [arc]
 *   El arco del ambiente: curvas `[hora, valor]` en horas continuas (weather.js).
 * @property {{ rise: number, set: number, maxElev: number, maxDepth: number, riseX: number, setX: number, peak: number, curve: number }} sun
 *   Recorrido del sol: horas de salida y puesta, elevación máxima (y profundidad
 *   a medianoche) en grados, x de salida y de puesta en [0,1], `peak` = y en
 *   fracción del cielo en su punto más alto y `curve` < 1 para que se quede alto
 *   la mayor parte de la tarde.
 * @property {{ rise: number, set: number, riseX: number, setX: number, peak: number, curve: number, radius: number }} moon
 * @property {number} starRotPerHour  Giro del cielo estrellado (radianes por hora).
 * @property {Array<{ from: number, to: number, x0: number, x1: number, y0: number, y1: number, fadeIn: number, fadeOut: number, size: number }>} luceros
 *   Lucero de la tarde y del alba: horas (continuas), recorrido y fundidos.
 * @property {{ allow?: string[], deny?: string[], denyFamilies?: string[], temper?: number | Record<string, number>, colors?: { warm: string, cool: string }, hush?: string[] }} [fx]
 *   Política de efectos de la escena (T03.1, fx/policy.js). Sin ella, todos valen.
 * @property {object} [story]      Historia de autor ligada a la escena (stories/, T02.6).
 * @property {boolean} [greenFlash] El destello verde al ponerse y al salir el sol (T02.6).
 * @property {Array<{ type: string, id: string, label: string, color?: string, rim?: number, snowRim?: number, parts?: Array<{ id: string, label: string }>, params?: object }>} layers
 *   Capas del escenario de atrás adelante; `type` elige la implementación
 *   (entities/scenery/index.js) y `parts` nombra lo que se puede apagar dentro
 *   de una capa (panel dev).
 */

// Lo que comparten las escenas con el cielo de siempre: el mismo sol, la misma
// luna y los mismos luceros. Una escena distinta cambia el paisaje, no el cielo.

// Vive a la derecha: se pone donde siempre estuvo el sol synthwave (el Dino corre
// hacia el atardecer) y sale un poco a su izquierda. Con la salida al este de
// verdad (x ≈ 0.3), el sol del amanecer caía en la zona que se lee justo delante
// del Dino y su halo lavaba a los obstáculos que llegan; y saliendo en 0.62 el
// epílogo lo escondía tras el panel de resultados (que ocupa ~0.33-0.67).
// Descartados por las capturas del E2E.
const SUN = { rise: 6.25, set: 18.5, maxElev: 62, maxDepth: 40, riseX: 0.72, setX: 0.82, peak: 0.3, curve: 0.55 };
// Sale por la izquierda pero fuera de la columna del Dino (x ≈ 0.1-0.19).
const MOON = { rise: 19.25, set: 30.5, riseX: 0.3, setX: 0.86, peak: 0.16, curve: 0.6, radius: 0.05 };
// ~1.2° por hora: en una noche de doce horas el cielo gira unos 15°.
const STAR_ROT_PER_HOUR = 0.021;
const LUCEROS = [
    // El lucero de la tarde sale sobre el ocaso y se pone en unas horas: el
    // aviso de que llega la noche.
    { from: 18.4, to: 21.6, x0: 0.72, x1: 0.8, y0: 0.5, y1: 1.02, fadeIn: 0.25, fadeOut: 0.3, size: 1 },
    // El del alba, al este, se apaga cuando sale el sol.
    { from: 27.8, to: 30.3, x0: 0.44, x1: 0.42, y0: 0.95, y1: 0.6, fadeIn: 0.4, fadeOut: 0.35, size: 1 },
];
const SKY = { sun: SUN, moon: MOON, starRotPerHour: STAR_ROT_PER_HOUR, luceros: LUCEROS };

// ---------------------------------------------------------------------------
// Capas que comparten los ambientes (lugar y clima se componen).

// Alturas de `baseRise` a `baseRise + jag` (ridgeShape.js). Con el hash del T01,
// que devolvía [−0.5, 0.5), eran 40 ± 45 y 20 ± 30: estos números dibujan
// exactamente la cordillera que se aprobó (las crestas lejanas llegan a ~81 y sus
// valles bajan casi al suelo).
const FAR_RIDGE = { type: 'ridge', id: 'mountainsFar', label: 'Montañas lejanas', color: 'far', rim: 1,
    params: { baseRise: -5, jag: 90, step: 96, seed: 17, parallax: 0.072 } };
const NEAR_RIDGE = { type: 'ridge', id: 'mountainsNear', label: 'Montañas cercanas', color: 'near', rim: 0.45,
    params: { baseRise: -10, jag: 60, step: 64, seed: 91, parallax: 0.12 } };

// Las nubes viven por encima de todo lo que se juega (el Dino llega a 364 de
// alto con el doble salto): de día son blancas, y un Dino blanco delante de una
// nube blanca desaparece. `clearancePx` es la altura mínima sobre el suelo; el
// guardián comprueba que queda por encima.
const CLOUDS = { type: 'clouds', id: 'clouds', label: 'Nubes',
    params: { count: 6, band: [0.04, 0.24], scale: [0.7, 1.35], parallax: 0.25, driftPxS: 8, clearancePx: 380 } };
/** Los pájaros que levantan el vuelo con la racha (T15.3): sin ella no se ven. */
const FLOCK = { type: 'flock', id: 'flock', label: 'Bandada' };
/** Quien llama a Daino en cada era (T18.7, entities/scenery/Kin.js): por dónde anda. */
const kin = (who, params) => ({ type: 'kin', id: 'kin', label: 'Quien llama', params: { who, ...params } });
/** Con el cielo cubierto hacen falta más nubes para taparlo. */
const STORM_CLOUDS = { ...CLOUDS, params: { ...CLOUDS.params, count: 10 } };

const GROUND = { type: 'ground', id: 'ground', label: 'Suelo' };

// El espectro en el paisaje (T03.2): barras de luz que nacen de una silueta. La
// capa va DETRÁS de su anfitriona (`host`), que la recorta.
const RIDGE_SPECTRUM = { type: 'spectrum', id: 'spectrumBars', label: 'Barras del espectro', params: { host: 'mountainsFar' } };
const CITY_SPECTRUM = { type: 'spectrum', id: 'spectrumBars', label: 'Barras del espectro', params: { host: 'cityFar', tones: 'city' } };

// La Costa (T02.2). Islas: una cordillera baja, a trozos, apoyada en la línea del
// mar; las lejanas apenas se mueven. El faro, tan lejos que cruza la pantalla en
// unos 3-4 minutos: entra por la derecha al empezar y sigue a la vista cuando
// anochece y se enciende (a 0.012 salía por la izquierda a mitad de un nivel rápido).
const COAST_HORIZON = 120;
// Turquesa de día: aquí el juego va perfilado (vestuario `pirate`) y cabe un mar claro.
const COAST_SEA = { deep: '#0e7c94', night: '#0a2a44', bright: [0.92, 0.74] };
const ISLANDS = { type: 'ridge', id: 'islands', label: 'Islas', color: 'far', rim: 0.8,
    params: { anchor: 'horizon', baseRise: 6, jag: 34, step: 36, seed: 53, parallax: 0.03, gaps: 0.5, gapRun: 3 } };
const LIGHTHOUSE = { type: 'lighthouse', id: 'lighthouse', label: 'Faro',
    parts: [{ id: 'lighthouseLight', label: 'Luz del faro' }],
    params: { parallax: 0.008, every: 2400, startX: 0.92 } };
const SEA = { type: 'sea', id: 'sea', label: 'Mar',
    parts: [
        { id: 'seaCrests', label: 'Crestas de las olas' },
        { id: 'seaGlint', label: 'Reflejo del sol y la luna' },
    ],
    params: { bands: 7, crestRows: 6, parallax: [0.03, 0.42] } };
// El mar de una historia con una costa cercana y quieta (One Day): las crestas
// no corren con el mundo (la isla no se mueve: el mar corriendo a su lado hacía
// pensar que la vista avanzaba y la isla no). Son olas que van hacia la isla y
// rompen en su pared (StoryCliff.js).
const STORY_SEA = { ...SEA, params: { ...SEA.params, parallax: [0, 0], drift: 26 } };
// Los Mares piratas (T12.4): los barcos, en el horizonte; lo que vive en el agua, delante
// de la línea del mar; y los dos planos de costa (piratePlan.js cuenta su historia).
const FLEET = { type: 'fleet', id: 'fleet', label: 'Barcos y gaviotas' };
const SEA_LIFE = { type: 'seaLife', id: 'seaLife', label: 'Ballena y orcas', params: { cast: 'coast' } };
const REEF = { type: 'cove', id: 'coveReef', label: 'Bancos de arena', params: { lane: 'reef' } };
const COVE = { type: 'cove', id: 'coveShore', label: 'Costa pirata', parts: [{ id: 'coveLights', label: 'Antorchas y faroles' }], params: { lane: 'cove' } };
const SAND = { type: 'ground', id: 'ground', label: 'Arena', params: { sprite: 'groundSand' } };
/** En su barca, entre el horizonte y los bancos de arena. */
const SEA_KIN = kin('pirate', { lift: 88, parallax: 0.05 });

// El clima (T02.3): capas que caen delante del paisaje y detrás del juego. La
// lluvia, en dos profundidades; los relámpagos, detrás de las montañas (el cielo
// se ilumina y las crestas quedan en silueta).
const RAIN = { type: 'rain', id: 'rain', label: 'Lluvia',
    params: { count: 170, fallPxS: 760, slant: 0.17, nearShare: 0.45 } };
const LIGHTNING = { type: 'lightning', id: 'lightning', label: 'Relámpagos', params: { seed: 23 } };
const SNOW = { type: 'snow', id: 'snow', label: 'Nieve',
    params: { count: 150, fallPxS: [26, 64], swayPxS: 14, parallax: [0.12, 0.5], nearShare: 0.4 } };

// Bajo la lluvia el cielo está cerrado: no hay aurora ni lluvia de estrellas, las
// lleve o no la canción (T03.3). La firma de un nivel con lluvia o tormenta es su
// clima. (La Nieve no lo declara: su nevada esconde las estrellas para que no se
// confundan con los copos, pero una aurora sobre las montañas nevadas se ve.)
const CLOSED_SKY_FX = { denyFamilies: ['signature'] };

// One Day (T02.6): la primera historia de autor, sobre la Costa. Sus horas salen
// del cielo de esta escena (el último instante del sol en SU horizonte), así que
// se liga aquí, con el sol y el horizonte que va a tener.
// La luz de una película de piratas (paleta `golden`: teal y oro), el mar del
// Caribe en azul petróleo, y una luna que cruza la noche de la espera y se pone
// antes del alba: el regreso es del sol.
const ONE_DAY_SKY = {
    id: 'one-day',
    palette: 'golden',
    horizonRise: COAST_HORIZON,
    ...SKY,
    moon: { ...MOON, rise: 19.6, set: 28.6 },
};
const ONE_DAY = bindStory(STORY_DEFS['one-day'], ONE_DAY_SKY);

// La primera canción (T21.4): el valle de la Prehistoria, con su propio cielo. La luna sale
// donde no la cruza el haz del golpe.
const FIRST_SONG_SKY = {
    id: 'first-song',
    palette: 'homecoming',
    horizonRise: COAST_HORIZON,
    ...SKY,
    moon: { ...MOON, rise: 15, set: 36, riseX: 0.43, setX: 0.54 },
    starRotPerHour: 0.012,
};
const FIRST_SONG = bindStory(STORY_DEFS['first-song'], FIRST_SONG_SKY);
const FIRST_SUNRISE = FIRST_SONG.moments.find((m) => m.id === 'sunrise').hour;

// Adónde llevan las grietas (T17): a SU era, desde cualquier otra, con el sol bajo y todos
// comiendo a la orilla. Y desde la suya, a la noche del hielo que vino después.
const TO_HIS_ERA = (quiet) => ({ to: 'valley', hour: 17.9, quiet });
/** En la costa: antes de que se hunda el galeón y, con la noche, mientras el otro sale del agua: al volver, ahí está. */
const WHILE_NO_SHIP = [[0, 18.3], [19.45, 22], [29, 40]];
/** A cualquier hora, salvo mientras el galeón se hunde. */
const ANY_TIDE = [[0, 18.2], [19.6, 28.4], [29.8, 40]];
const TO_THE_ICE = (quiet) => ({ to: 'snow', hour: 21.5, quiet });

/**
 * El valle de Daino, de atrás adelante. `cast`: quién vive en él (valleyPlan.js); `people`, quien
 * anda por la orilla; `above`, lo que vaya por encima de todo menos del suelo; `open`, a qué
 * horas no puede tapar nada la orilla (sin ello, las del valle).
 */
function valleyLayers({ cast = 'valley', people, above = [], open }) {
    return [
        { type: 'spectrum', id: 'spectrumBars', label: 'Barras del espectro', params: { host: 'valleyRange', tones: 'valley' } },
        { type: 'rock', id: 'greatRock', label: 'La Gran Roca' },
        { type: 'valley', id: 'valleyRange', label: 'Montes y volcán', parts: [{ id: 'volcanoFire', label: 'Fuego y humo' }], params: { lane: 'range' } },
        { type: 'valley', id: 'valleyJungle', label: 'Selva del fondo', params: { lane: 'jungle' } },
        { type: 'valley', id: 'valleyShore', label: 'Orilla', params: { lane: 'shore' } },
        { type: 'dinosaurs', id: 'dinosaurs', label: 'Dinosaurios', params: { cast } },
        ...people,
        SEA,
        { type: 'rock', id: 'rockGlint', label: 'La Roca en el agua', params: { water: true } },
        { type: 'valley', id: 'valleyLagoon', label: 'Islotes', params: { lane: 'lagoon', open } },
        { type: 'valley', id: 'valleyBank', label: 'Ribera cercana', params: { lane: 'bank', open } },
        CLOUDS,
        { type: 'snow', id: 'ash', label: 'Ceniza', params: { arc: 'ash', color: 0xb0a0a2, count: 110, fallPxS: [16, 40], swayPxS: 20, parallax: [0.1, 0.4], nearShare: 0.3 } },
        { type: 'snow', id: 'embers', label: 'Brasas', params: { arc: 'embers', color: 0xff8a3c, count: 70, fallPxS: [22, 54], swayPxS: 26, parallax: [0.12, 0.45], nearShare: 0.3 } },
        ...above,
        { type: 'ground', id: 'ground', label: 'Hierba', params: { sprite: 'groundGrass' } },
    ];
}

/** @type {Record<string, SceneDef>} */
export const SCENES = deepFreeze({
    mountains: {
        id: 'mountains',
        label: 'Cordillera',
        era: 'prehistory',
        kind: 'ambient',
        selectable: true,
        blurb: 'Montañas en el horizonte y un cielo que va del día a la noche con la canción.',
        palette: 'synthwave',
        cycle: 'journey',
        // Ocaso synthwave: el sol con rendijas asomando sobre las crestas, el cielo
        // rosa y violeta y las primeras estrellas arriba (decisión del user).
        menuHour: 18.2,
        horizonRise: 0,
        ...SKY,
        layers: [RIDGE_SPECTRUM, FAR_RIDGE, NEAR_RIDGE, CLOUDS, FLOCK, GROUND],
    },
    // La Costa (T02.2): el mar hasta un horizonte despejado. Sin cordillera
    // delante, el sol se pone en el agua a la vista y deja su reflejo; la luna
    // también. Islas y cabos lejanos sobre la línea del mar y, en uno, un faro que
    // se enciende al anochecer (su arco con la canción). El Dino corre por la arena.
    coast: {
        id: 'coast',
        label: 'Costa',
        era: 'pirate',
        kind: 'ambient',
        selectable: true,
        blurb: 'Una costa de piratas: bancos de arena, un fuerte y una peña con forma de calavera. De noche, un barco que no debería estar ahí.',
        palette: 'synthwave',
        cycle: 'journey',
        menuHour: 18.2,
        // A la altura de lo que tapaba la cordillera: la franja donde vuela el
        // ptero (40-114) queda sobre el mar, oscuro, y el cielo jugable es el de
        // siempre (lo vigila el guardián).
        horizonRise: COAST_HORIZON,
        wardrobe: 'pirate',
        rift: TO_HIS_ERA(WHILE_NO_SHIP),
        call: ANY_TIDE,
        sea: COAST_SEA,
        ...SKY,
        layers: [ISLANDS, LIGHTHOUSE, FLEET, SEA, SEA_LIFE, REEF, SEA_KIN, COVE, CLOUDS, SAND],
    },
    // Lluvia (T02.3): la Costa bajo una lluvia mansa, sin relámpagos. Arrecia al
    // anochecer (con el clímax) y escampa con el alba. El mar refleja el cielo
    // gris y el faro se enciende entre la lluvia.
    rain: {
        id: 'rain',
        label: 'Lluvia',
        era: 'pirate',
        kind: 'ambient',
        selectable: true,
        blurb: 'La costa bajo una lluvia mansa que arrecia al anochecer y escampa con el alba.',
        palette: 'synthwave',
        cycle: 'journey',
        menuHour: 18.2,
        horizonRise: COAST_HORIZON,
        wardrobe: 'pirate',
        rift: TO_HIS_ERA(WHILE_NO_SHIP),
        call: ANY_TIDE,
        sea: COAST_SEA,
        overcast: { tint: '#2e3a52', mix: 0.5, dark: 0.15 },
        arc: {
            overcast: [[13, 0.6], [18.85, 0.75], [19.5, 0.85], [28, 0.7], [30.6, 0.3]],
            rain: [[13, 0.3], [17.25, 0.4], [19.5, 0.7], [27, 0.6], [29, 0.3], [30.6, 0.04]],
        },
        fx: CLOSED_SKY_FX,
        ...SKY,
        layers: [ISLANDS, LIGHTHOUSE, FLEET, SEA, SEA_LIFE, REEF, SEA_KIN, COVE, STORM_CLOUDS, RAIN, SAND],
    },
    // Tormenta (T02.3): la Cordillera bajo una tormenta. Llovizna por la tarde,
    // relámpagos desde el ocaso, la tormenta entera con la noche (que cae con el
    // clímax) y escampa con el alba.
    storm: {
        id: 'storm',
        label: 'Tormenta',
        era: 'prehistory',
        kind: 'ambient',
        selectable: true,
        blurb: 'Donde cayó la Roca todavía truena. La tormenta estalla con el clímax, y una de las montañas no es una montaña.',
        palette: 'synthwave',
        cycle: 'journey',
        menuHour: 18.2,
        horizonRise: 0,
        wardrobe: 'prehistory',
        rift: TO_THE_ICE([[0, 18.5], [29.6, 40]]),
        call: [[20.3, 28.3]],
        overcast: { tint: '#262b3d', mix: 0.6, dark: 0.22 },
        arc: {
            overcast: [[13, 0.65], [17.25, 0.8], [19.5, 1], [28, 0.85], [30.6, 0.4]],
            rain: [[13, 0.25], [17.25, 0.45], [18.85, 0.7], [19.5, 1], [27, 0.85], [29, 0.4], [30.6, 0.06]],
            lightning: [[17.5, 0], [18.85, 0.35], [19.5, 1], [27, 0.7], [28.5, 0.15], [29.2, 0]],
        },
        fx: CLOSED_SKY_FX,
        ...SKY,
        layers: [LIGHTNING, { type: 'titan', id: 'titan', label: 'El que duerme' }, RIDGE_SPECTRUM, FAR_RIDGE, NEAR_RIDGE, kin('prehistory', { footing: 'mountainsFar', over: 'mountainsNear', parallax: FAR_RIDGE.params.parallax }), STORM_CLOUDS, RAIN, GROUND],
    },
    // Era glacial (T12.2; hasta entonces, "Nieve": la Cordillera nevada). Un mar
    // helado: picos en el horizonte, la orilla por la que anda la manada de mamuts,
    // icebergs, un arco y una costa con pinos y una cueva con lumbre. La nevada
    // empieza suave, arrecia hacia el clímax y amaina con el alba; con ella va la
    // historia de la cría que se queda atrás (glacierPlan.js, `HERD_TRACKS`).
    snow: {
        id: 'snow',
        label: 'Era glacial',
        era: 'ice',
        kind: 'ambient',
        selectable: true,
        blurb: 'Un mar helado con icebergs, pinos nevados y una manada de mamuts. La nevada arrecia con el clímax y amaina al alba.',
        palette: 'glacial',
        cycle: 'journey',
        menuHour: 17.6,
        horizonRise: COAST_HORIZON,
        wardrobe: 'ice',
        // Hasta que llega la cueva de la lumbre; después, la cría.
        rift: TO_HIS_ERA([[0, 16.7]]),
        call: [[0, 16.6], [30, 40]],
        sea: { deep: '#1560a6', night: '#0b2348', bright: [0.92, 0.84] },
        overcast: { tint: '#46587c', mix: 0.35, dark: 0.08 },
        // De noche, con la nevada entera, el cielo se cierra: los copos no se
        // confunden con las estrellas.
        arc: {
            overcast: [[13, 0.05], [17.25, 0.15], [18.85, 0.5], [19.5, 0.9], [27, 0.8], [29, 0.3], [30.6, 0.05]],
            snow: [[13, 0.3], [17.25, 0.45], [19.5, 1], [27, 0.7], [29, 0.3], [30.6, 0.06]],
        },
        ...SKY,
        layers: [
            { type: 'spectrum', id: 'spectrumBars', label: 'Barras del espectro', params: { host: 'icePeaks', tones: 'ice' } },
            { type: 'glacier', id: 'icePeaks', label: 'Picos', params: { lane: 'peaks' } },
            { type: 'glacier', id: 'iceShelf', label: 'Orilla helada', params: { lane: 'shelf' } },
            { type: 'herd', id: 'mammoths', label: 'Mamuts' },
            kin('ice', { footing: 'iceShelf', parallax: 0.03 }),
            SEA,
            { type: 'glacier', id: 'icebergs', label: 'Icebergs y arco', parts: [{ id: 'iceFallen', label: 'Siluetas del hielo' }], params: { lane: 'sea' } },
            { type: 'glacier', id: 'iceCoast', label: 'Costa helada', parts: [{ id: 'iceHearth', label: 'Lumbre de la cueva' }], params: { lane: 'coast' } },
            CLOUDS,
            SNOW,
            { type: 'ground', id: 'ground', label: 'Suelo nevado', params: { sprite: 'groundSnow' } },
        ],
    },
    // Prehistoria (T12.5): el valle de Daino, la noche que cayó la Gran Roca. Una laguna
    // entre la selva, dinosaurios comiendo a la orilla y un volcán que humea. Al atardecer
    // una luz crece en el cielo; cae con el clímax, el volcán estalla y todos corren. Quien
    // llega al alba encuentra a los suyos (valleyPlan.js, `VALLEY_CAST`).
    valley: {
        id: 'valley',
        label: 'Prehistoria',
        era: 'prehistory',
        kind: 'ambient',
        selectable: true,
        blurb: 'El valle de Daino la noche que cayó la Gran Roca. Después ya nada es igual: ceniza, lava y un alba roja.',
        palette: 'amber',
        cycle: 'rockfall',
        menuHour: 17.9,
        horizonRise: COAST_HORIZON,
        wardrobe: 'prehistory',
        // Hasta que todos levantan la cabeza. Con la Roca ya caída no se va a ningún sitio.
        rift: TO_THE_ICE([[0, 18.3]]),
        call: [[0, 18.2]],
        sea: { deep: '#12606c', night: '#0c2c3e', bright: [0.92, 0.86] },
        // Lo que cambia, cambia para siempre (T12.10): al superar el nivel el cielo sigue
        // cubierto, el volcán arde y cae ceniza. Con un amanecer azul parecía que la Roca no
        // hubiera caído (playtest).
        overcast: { tint: '#4a2034', mix: 0.25, dark: 0.06 },
        arc: {
            overcast: [[19.55, 0], [21, 0.4], [28, 0.5], [30, 0.3], [31, 0.3]],
            embers: [[13, 0], [19.5, 0], [19.8, 1], [26, 0.75], [29, 0.5], [31, 0.45]],
            ash: [[19.9, 0], [22, 0.45], [28.5, 1], [31, 1]],
        },
        ...SKY,
        // Su noche puede durar unos segundos (ciclo `rockfall`): la luna y las estrellas
        // casi no se mueven, o parecería que el cielo se acelera.
        // Y sale entre el volcán y donde cae la Roca: el haz del golpe no la cruza (T12.9).
        moon: { ...MOON, rise: 15, set: 36, riseX: 0.43, setX: 0.54 },
        starRotPerHour: 0.006,
        layers: valleyLayers({ people: [kin('prehistory', { footing: 'valleyShore', parallax: 0.03 })] }),
    },
    // Ciudad (T02.4; con día desde el T12.8). Hasta entonces era una noche entera de neón:
    // el user la vio "muy Blade Runner". Ahora cuenta la canción como las demás: calles al
    // sol, la ciudad se enciende al atardecer y con el clímax caen la noche y los fuegos.
    city: {
        id: 'city',
        label: 'Ciudad',
        era: 'city',
        kind: 'ambient',
        selectable: true,
        blurb: 'Calles al sol con su museo, su tren y las aves que la cruzan. Al caer la noche se encienden las ventanas y hay fuegos artificiales.',
        palette: 'urban',
        cycle: 'journey',
        menuHour: 17.4,
        horizonRise: 0,
        wardrobe: 'city',
        rift: TO_HIS_ERA([[0, 19.2], [25, 40]]),
        call: [[0, 40]],
        arc: {
            windows: [[17.6, 0], [18.8, 0.45], [19.6, 0.8], [24, 0.9], [27, 0.55], [29, 0.3], [30.4, 0]],
        },
        ...SKY,
        layers: [
            // Los lejanos, pegados unos a otros: tapan el cielo de punta a punta
            // hasta el más bajo (el horizonte, con su neblina, no asoma cerca del
            // suelo, y el guardián lo sabe). Los cercanos dejan huecos.
            // Detrás de ellos, el espectro: luz que sube de entre los tejados.
            { type: 'fireworks', id: 'fireworks', label: 'Fuegos artificiales' },
            // Las aves que cruzan la ciudad, aunque no se las despierte.
            { ...FLOCK, label: 'Aves', params: { everyS: 17 } },
            CITY_SPECTRUM,
            { type: 'skyline', id: 'cityFar', label: 'Edificios lejanos', color: 'far',
                parts: [
                    { id: 'cityWindows', label: 'Ventanas' },
                    { id: 'cityBeacons', label: 'Luces de las antenas' },
                ],
                params: { seed: 5, minW: 5, maxW: 12, minH: 24, maxH: 50, gapMax: 0, antennaChance: 0.5, stepChance: 0.25, parallax: 0.05, windowAlpha: 0.72, hues: 0.35 } },
            // Por el viaducto pasa el tren.
            { type: 'city', id: 'cityRail', label: 'Viaducto', params: { lane: 'rail' } },
            { type: 'cityFolk', id: 'cityFolk', label: 'Tren' },
            { type: 'skyline', id: 'cityNear', label: 'Edificios cercanos', color: 'near',
                parts: [{ id: 'cityWindows', label: 'Ventanas' }],
                params: { seed: 41, minW: 6, maxW: 14, minH: 9, maxH: 22, gapMax: 2, antennaChance: 0, stepChance: 0.3, parallax: 0.1, windowAlpha: 1, hues: 1 } },
            { type: 'city', id: 'cityAvenue', label: 'Avenida',
                parts: [
                    { id: 'cityMuseum', label: 'Vitrina del museo' },
                    { id: 'cityNeon', label: 'Letrero del dinosaurio' },
                    { id: 'cityEqualizer', label: 'Valla de la música' },
                ],
                params: { lane: 'avenue' } },
            // Los tejados quedan a la altura del viaducto: va por encima de unos y de otro.
            kin('city', { footing: 'cityRail', parallax: 0.075 }),
            CLOUDS,
            { type: 'ground', id: 'ground', label: 'Calle', params: { sprite: 'groundCity' } },
        ],
    },
    // One Day (T02.6), historia de autor de UN oficial: la de Will y Elizabeth.
    // La Costa con el horizonte abierto (sin las islas ni el faro que pasan:
    // podrían tapar justo el punto donde el sol se pone o sale, y los dos
    // destellos no pueden depender del azar), un barco que se va con el sol y
    // vuelve con él, el destello verde y la isla donde ella espera con su farol:
    // una costa cercana con su cabo, su faro, su casa y sus palmeras.
    // Solo llega por el manifiesto del catálogo oficial: nunca se puede elegir.
    'one-day': {
        ...ONE_DAY_SKY,
        label: 'El destello verde',
        era: 'pirate',
        kind: 'story',
        selectable: false,
        blurb: 'One Day: la despedida en el mar, diez años de espera y el regreso con el destello verde.',
        cycle: 'story',
        story: ONE_DAY,
        greenFlash: true,
        wardrobe: 'pirate',
        // Los efectos, lo esencial y con sus colores (T03.1, decisión del user): late
        // la línea del suelo, titilan las estrellas de la noche de la espera y el
        // drop sigue teniendo su momento. Nada toca el horizonte, el sol, el mar ni
        // el barco (ni brillo del horizonte, ni espectro, ni latido del sol, ni
        // bombeo del cielo, ni motas sobre el agua), y todo va en el oro y el verde
        // azulado de su paleta. Lo que late, suave (la noche de la espera es
        // tranquila); el momento del drop, entero: cae en el destello verde. En sus
        // instantes clave (el destello, los rótulos) el aire se aparta.
        fx: {
            allow: ['groundPulse', 'starPulse', 'dropFlash', 'dropKick', 'dropWave', 'breakCalm', 'speedLines'],
            temper: { pulse: 0.6 },
            colors: { warm: '#ffbe55', cool: '#62d6c4' },
            hush: ['air'],
        },
        // Sin partida (panel dev): la despedida, con el barco en el sol.
        menuHour: 18.7,
        sea: { deep: '#03222b' },
        // El barco va detrás del mar (se hunde tras el horizonte); la isla, delante:
        // está cerca, con el pie en el agua junto a la orilla.
        layers: [
            { type: 'storyShip', id: 'storyShip', label: 'El barco',
                parts: [{ id: 'storySpray', label: 'Agua y estela' }, { id: 'storyShipLamp', label: 'Luces de popa' }],
                params: { tracks: ONE_DAY.tracks.ship } },
            STORY_SEA,
            { ...SEA_LIFE, label: 'Ballena', params: { cast: 'oneDay' } },
            { type: 'storyCliff', id: 'storyCliff', label: 'La isla',
                parts: [
                    { id: 'storyFigures', label: 'Ella y el hijo' },
                    { id: 'storyLantern', label: 'El farol' },
                    { id: 'storyHouse', label: 'La casa' },
                    { id: 'storyLighthouse', label: 'El faro' },
                    { id: 'storyPalms', label: 'Árboles, palmeras y bote' },
                ],
                params: { tracks: ONE_DAY.tracks.cliff } },
            CLOUDS,
            SAND,
        ],
    },
    // La primera canción (T21.4), historia de autor de la música propia: el valle, y tres eras
    // más de paso. Solo llega por el manifiesto del catálogo oficial.
    'first-song': {
        ...FIRST_SONG_SKY,
        label: 'La primera canción',
        era: 'prehistory',
        kind: 'story',
        selectable: false,
        blurb: 'La canción de Daino, de principio a fin.',
        cycle: 'story',
        story: FIRST_SONG,
        wardrobe: 'prehistory',
        menuHour: 24.6,
        sea: { deep: '#12606c', night: '#0c2c3e', bright: [0.92, 0.86] },
        overcast: { tint: '#4a2034', mix: 0.25, dark: 0.06 },
        arc: {
            overcast: [[19.55, 0], [21, 0.5], [24.4, 0.4], [28.6, 0.15], [30, 0]],
            embers: [[13, 0], [19.5, 0], [19.8, 1], [22, 0.4], [25, 0]],
            ash: [[19.9, 0], [21, 0.8], [22.6, 0.8], [25.2, 0.1], [27, 0]],
            // Vuelve antes del clímax, y se va de golpe con el sol.
            hush: [[19.6, 0], [20.6, 0.74], [22.55, 0.74], [22.75, 0.42], [23.3, 0.42], [23.45, 0.28], [23.9, 0.28], [24.05, 0.15], [24.5, 0.15], [25, 0.08], [27, 0.08], [28.2, 0.6], [28.6, 0.64], [FIRST_SUNRISE - 0.02, 0.46], [FIRST_SUNRISE, 0]],
        },
        layers: [...valleyLayers({
            cast: 'firstSong',
            people: [
                { type: 'crew', id: 'crew', label: 'Quienes corren con él', params: { footing: 'valleyShore', parallax: 0.03, beats: FIRST_SONG.moments.map(({ id, hour }) => ({ id, hour })) } },
                { type: 'crowd', id: 'crowd', label: 'Quienes corren por la otra orilla', params: { footing: 'valleyShore' } },
            ],
            above: [{ type: 'hush', id: 'hush', label: 'El silencio' }],
            open: [[18, 19.9], [22.4, 33]],
        }), { type: 'pack', id: 'pack', label: 'Quienes corren a su lado', params: { who: FIRST_SONG.callers.map((c) => c.who) } }],
    },
});

export const DEFAULT_SCENE = 'mountains';

/** Escena de un nivel que no eligió ninguna (`levels.scene` NULL). */
export const AUTO_SCENE = null;

/** Ambientes que se pueden elegir para un nivel, en el orden del selector. */
export const SELECTABLE_SCENES = Object.freeze(Object.values(SCENES).filter((s) => s.selectable));

/**
 * Lo que pinta el shader, con su hueco en `uShow0`/`uShow1`: el panel dev los
 * apaga uno a uno por su nombre.
 */
export const SKY_ELEMENTS = Object.freeze([
    Object.freeze({ id: 'sun', label: 'Sol', slot: 0 }),
    Object.freeze({ id: 'sunGlow', label: 'Halo del sol', slot: 1 }),
    Object.freeze({ id: 'moon', label: 'Luna', slot: 2 }),
    Object.freeze({ id: 'stars', label: 'Estrellas', slot: 3 }),
    Object.freeze({ id: 'lucero', label: 'Lucero', slot: 4 }),
    Object.freeze({ id: 'meteors', label: 'Estrellas fugaces', slot: 5 }),
    Object.freeze({ id: 'haze', label: 'Neblina del horizonte', slot: 6 }),
    // Solo en escenas con `greenFlash` (las historias que lo usan).
    Object.freeze({ id: 'greenFlash', label: 'Destello verde', slot: 7 }),
]);

/** El filo de luz de las crestas: un elemento propio dentro de las capas `ridge`. */
export const RIDGE_RIM_ELEMENT = Object.freeze({ id: 'ridgeRim', label: 'Filo de las crestas' });

/** La raja y la abertura de una grieta (T17): la escena de más se queda, solo deja de verse el rasgón. */
export const RIFT_ELEMENT = Object.freeze({ id: 'rift', label: 'Grieta' });

/** Escena por id; cualquier id desconocido cae a la de siempre. */
export function resolveScene(id) {
    return Object.prototype.hasOwnProperty.call(SCENES, id) ? SCENES[id] : SCENES[DEFAULT_SCENE];
}

/**
 * Escena con la que se juega un nivel: la que eligió su autor (o la de su
 * historia, en un oficial); si no eligió ninguna, la que propone Automático por
 * cómo suena la canción (T02.5, `scene_auto`: scenes/sceneCasting.js); y si no
 * hay propuesta, la de siempre. Una escena que este cliente no conoce (más nueva
 * que él) se salta.
 *
 * @param {{ scene?: string | null, scene_auto?: string | null } | null | undefined} level  Fila de la API.
 * @returns {string}
 */
export function playSceneId(level) {
    for (const id of [level?.scene, autoSceneId(level)]) {
        if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(SCENES, id)) return id;
    }
    return DEFAULT_SCENE;
}

/**
 * Lo que propone Automático para un nivel: un ambiente elegible que este cliente
 * conoce, o null (la de siempre).
 *
 * @param {{ scene_auto?: string | null } | null | undefined} level
 * @returns {string | null}
 */
export function autoSceneId(level) {
    const id = level?.scene_auto;
    return typeof id === 'string' && SELECTABLE_SCENES.some((scene) => scene.id === id) ? id : null;
}

/**
 * Todo lo que se puede apagar de una escena, con su nombre (panel dev). Un id que
 * comparten varias capas (las ventanas de las dos filas de edificios) sale una
 * vez: su interruptor las apaga todas.
 */
export function sceneElements(scene) {
    const all = [
        ...SKY_ELEMENTS.filter((e) => e.id !== 'greenFlash' || scene.greenFlash === true).map(({ id, label }) => ({ id, label })),
        ...scene.layers.flatMap((l) => [{ id: l.id, label: l.label }, ...(l.parts ?? []).map(({ id, label }) => ({ id, label }))]),
        ...(scene.layers.some((l) => l.type === 'ridge') ? [RIDGE_RIM_ELEMENT] : []),
        ...(scene.rift !== undefined ? [RIFT_ELEMENT] : []),
    ];
    const seen = new Set();
    return all.filter((e) => (seen.has(e.id) ? false : seen.add(e.id)));
}

/** Ciclo de una escena (o el de siempre). Una historia trae el suyo (T02.6). */
export function sceneCycle(scene) {
    if (scene.cycle === 'story' && scene.story) return { kind: 'story', rules: SKY_RULES, story: scene.story };
    return SKY_CYCLES[scene.cycle] ?? SKY_CYCLES.journey;
}

function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
        Object.freeze(o);
        for (const v of Object.values(o)) deepFreeze(v);
    }
    return o;
}
