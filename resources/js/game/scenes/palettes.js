// Paletas del cielo (T01): cómo se ve cada hora.
//
// Una paleta son dos listas de keyframes indexados por la ELEVACIÓN DEL SOL en
// grados (no por la hora): la luz depende de lo alto que está el sol, y así la
// misma paleta vale para cualquier recorrido del sol que declare una escena.
// La tarde (el sol bajando) y el alba (subiendo) tienen listas propias porque
// no se ven igual: el ocaso es más cálido y el alba más rosa y fría. Las dos
// comparten los keyframes de pleno día y de noche cerrada, así que pasar de una
// a otra (a mediodía o a medianoche) no da saltos.
//
// Los colores se interpolan en OKLab (color.js) y los números en lineal.
//
// Restricciones medidas, que vigila scenes/readability.js (guardián):
//   - El cielo de la franja donde se juega (40-364 unidades sobre el suelo) y
//     las montañas dejan leer el Dino (≥ 4.5:1), el cactus (≥ 3:1) y los
//     obstáculos de color (≥ 2.5:1). Por eso el día es AZUL INTENSO (decisión
//     del user): con un cielo pastel el cactus queda a 1.02:1.
//   - Los brillos fuertes (disco y halo del sol, neblina pegada al horizonte)
//     viven fuera de esa franja o son locales.
//   - La neblina del horizonte, a la mitad en las horas cálidas y en las de luz
//     baja (T02.2). El guardián creía que la cordillera tapaba el cielo hasta 40
//     unidades; mide la forma real desde la T02.2 y sus valles lo dejan ver casi
//     hasta el suelo (y en la Costa el horizonte está a la vista). Con la neblina
//     entera, el cristal afilado y el orbe se perdían contra el horizonte al
//     amanecer y al atardecer. Las noches conservan la suya: es oscura.

import { hexToRgb, oklabToRgb, rgbToOklab } from './color.js';

/** Campos de color de un keyframe: se interpolan en OKLab. */
export const COLOR_FIELDS = Object.freeze([
    'top', 'mid', 'horizon', 'haze',
    'sunCore', 'sunEdge', 'sunGlow',
    'cloudBody', 'cloudRimTop', 'cloudRimBottom',
    'far', 'near', 'rim',
    'ground',
]);

/** Campos numéricos de un keyframe: se interpolan en lineal. */
export const NUMBER_FIELDS = Object.freeze([
    'hazeAmt',          // fuerza de la neblina del horizonte
    'sunSize',          // radio del disco, en unidades del alto de pantalla
    'sunSlits',         // [0,1] rendijas synthwave en la mitad baja del disco
    'sunHalo',          // halo cercano (escenario)
    'sunGlowAmt',       // resplandor ancho alrededor del sol
    'stars',            // [0,1] cuánto cielo estrellado se ve
    'cloudRimTopAmt', 'cloudRimBottomAmt',
    'cloudCover',       // [0,1] fracción de nubes presentes
    'cloudAlpha',       // opacidad de las nubes presentes
    'rimAmt',           // filo de luz en las crestas
    'vignette',         // oscurecimiento de las esquinas
]);

// ---------------------------------------------------------------------------
// Keyframes compartidos por la tarde y el alba.

/** Pleno día: sol alto, cielo azul intenso, nubes blancas. */
const NOON = {
    elev: 60,
    top: '#3a78e0', mid: '#1f47c2', horizon: '#25449e', haze: '#a9ccff', hazeAmt: 0.05,
    sunCore: '#fffaf0', sunEdge: '#fff0c2', sunGlow: '#fff3d6', sunSize: 0.05, sunSlits: 0, sunHalo: 0.45, sunGlowAmt: 0.16,
    stars: 0,
    cloudBody: '#eef3ff', cloudRimTop: '#ffffff', cloudRimTopAmt: 0.9, cloudRimBottom: '#9fb0e2', cloudRimBottomAmt: 0.35, cloudCover: 0.75, cloudAlpha: 0.92,
    far: '#25398c', near: '#182a6c', rim: '#cfe0ff', rimAmt: 0,
    ground: '#ffffff',
    vignette: 0.12,
};

/** Tarde (el nivel empieza hacia las 14:30, con el sol a ~50°). */
const AFTERNOON = {
    ...NOON,
    elev: 30,
    top: '#3571da', mid: '#1e44bb', horizon: '#27459f', hazeAmt: 0.06,
    sunSize: 0.052, sunGlowAmt: 0.18,
    cloudCover: 0.7,
    far: '#24388a', near: '#182a6a',
};

/**
 * Noche cerrada (el sol a 18° o más bajo): el cielo de siempre del juego. Top y
 * horizonte son COLOR_BG_DEEP y COLOR_BG_LIFTED del shader v2; las montañas y el
 * suelo, los colores con los que se diseñó el pixel art.
 */
const NIGHT = {
    elev: -18,
    top: '#04050f', mid: '#0a0b1f', horizon: '#1d1433', haze: '#3a1f55', hazeAmt: 0.30,
    sunCore: '#ffc46b', sunEdge: '#ff3a8a', sunGlow: '#ff5a8a', sunSize: 0.108, sunSlits: 1, sunHalo: 0, sunGlowAmt: 0,
    stars: 1,
    // El filo de arriba de nubes y crestas es la luz de la luna: skyModel lo
    // multiplica por lo alta que está.
    cloudBody: '#161a36', cloudRimTop: '#8f9ce0', cloudRimTopAmt: 0.35, cloudRimBottom: '#5a4a8a', cloudRimBottomAmt: 0, cloudCover: 0.5, cloudAlpha: 0.9,
    far: '#14172e', near: '#0e1024', rim: '#8f9ce0', rimAmt: 0.25,
    ground: '#ffffff',
    vignette: 0.28,
};

// ---------------------------------------------------------------------------
// La tarde: del sol alto a la noche.

/** Última tarde (~17:30): la luz empieza a dorarse. */
const LATE_AFTERNOON = {
    ...AFTERNOON,
    elev: 16,
    top: '#2e62c8', mid: '#2141ab', horizon: '#30429a', haze: '#ffd9a0', hazeAmt: 0.05,
    sunCore: '#fff4d8', sunEdge: '#ffd98a', sunGlow: '#ffe2a8', sunSize: 0.058, sunHalo: 0.5, sunGlowAmt: 0.24,
    cloudBody: '#e6e3f5', cloudRimTop: '#fff6e0', cloudRimTopAmt: 0.8, cloudRimBottom: '#ffc58a', cloudRimBottomAmt: 0.5, cloudCover: 0.8,
    far: '#2a3886', near: '#1c2966', rim: '#ffd9a0', rimAmt: 0.15,
    ground: '#fff2f2',
};

/** Hora dorada: el sol crece, se calienta y le empiezan a salir las rendijas. */
const GOLDEN = {
    ...LATE_AFTERNOON,
    elev: 9,
    top: '#2a4bab', mid: '#352f8e', horizon: '#5a2f78', haze: '#ffb070', hazeAmt: 0.11,
    sunCore: '#ffe7a0', sunEdge: '#ffae52', sunGlow: '#ffb366', sunSize: 0.075, sunSlits: 0.3, sunHalo: 0.55, sunGlowAmt: 0.32,
    stars: 0,
    cloudBody: '#c4acd8', cloudRimTop: '#ffe8c0', cloudRimTopAmt: 0.45, cloudRimBottom: '#ffb36b', cloudRimBottomAmt: 0.85, cloudCover: 0.9,
    far: '#352c78', near: '#241f58', rim: '#ffb36b', rimAmt: 0.45,
    ground: '#ffe6ee',
    vignette: 0.16,
};

/**
 * Ocaso: el sol synthwave asomando sobre la cordillera, con la mitad baja ya
 * detrás de las crestas (que miden hasta 130 unidades: a 0° el disco entero
 * queda tapado). Es el cielo del menú.
 */
const SUNSET = {
    ...GOLDEN,
    elev: 4.5,
    top: '#1b1250', mid: '#3d176a', horizon: '#721c54', haze: '#ff7a4a', hazeAmt: 0.13,
    sunCore: '#ffd36b', sunEdge: '#ff3f8e', sunGlow: '#ff6a8a', sunSize: 0.105, sunSlits: 1, sunHalo: 0.5, sunGlowAmt: 0.34,
    stars: 0.10,
    cloudBody: '#56306f', cloudRimTop: '#ff9ad0', cloudRimTopAmt: 0.12, cloudRimBottom: '#ffae6b', cloudRimBottomAmt: 0.95, cloudCover: 0.95,
    far: '#371e5a', near: '#24143e', rim: '#ff8a5a', rimAmt: 0.7,
    ground: '#ffd6e6',
    vignette: 0.2,
};

/** El sol ya detrás de las montañas: queda el resplandor. */
const SUN_DOWN = {
    ...SUNSET,
    elev: 0,
    top: '#171049', mid: '#35166a', horizon: '#681a50', haze: '#ff6a5a', hazeAmt: 0.12,
    sunCore: '#ffc46b', sunEdge: '#ff3a8a', sunGlow: '#ff5a8a', sunSize: 0.108, sunHalo: 0.45, sunGlowAmt: 0.34,
    stars: 0.22,
    cloudBody: '#43245e', cloudRimBottom: '#ff8a6b', cloudRimBottomAmt: 0.8, cloudRimTopAmt: 0.1, cloudCover: 0.85,
    far: '#2e1a50', near: '#1f1236', rim: '#ff7a6a', rimAmt: 0.5,
    ground: '#ffd0e0',
};

/** Hora azul: queda el resplandor rosa en el horizonte y salen las estrellas. */
const BLUE_HOUR = {
    ...SUN_DOWN,
    elev: -4,
    top: '#100c38', mid: '#28145a', horizon: '#561a4e', haze: '#d8506a', hazeAmt: 0.12,
    sunHalo: 0, sunGlowAmt: 0,
    stars: 0.5,
    cloudBody: '#2c1d4c', cloudRimTop: '#9a8ad8', cloudRimTopAmt: 0.1, cloudRimBottom: '#e0607a', cloudRimBottomAmt: 0.45, cloudCover: 0.75,
    far: '#221640', near: '#170f2e', rim: '#d8607a', rimAmt: 0.25,
    ground: '#e8dcff',
    vignette: 0.24,
};

/** Crepúsculo náutico: casi de noche. */
const DUSK = {
    ...NIGHT,
    elev: -9,
    top: '#080a24', mid: '#140f3a', horizon: '#2e1646', haze: '#7a3a8a', hazeAmt: 0.22,
    stars: 0.85,
    cloudBody: '#1c1a3c', cloudRimTop: '#8f9ce0', cloudRimTopAmt: 0.2, cloudRimBottom: '#7a4a9a', cloudRimBottomAmt: 0.2, cloudCover: 0.6,
    far: '#171a38', near: '#0f1228', rim: '#8f9ce0', rimAmt: 0.15,
    ground: '#e4e8ff',
};

// ---------------------------------------------------------------------------
// El alba: de la noche al sol alto. Más fría y más rosa que la tarde.

/** Primera luz: el horizonte se aclara en azul. */
const FIRST_LIGHT = {
    ...NIGHT,
    elev: -12,
    top: '#060a22', mid: '#0e1640', horizon: '#1e2a5a', haze: '#3a5aa0', hazeAmt: 0.25,
    stars: 0.7,
    cloudBody: '#1a2244', cloudRimTop: '#7a8ad0', cloudRimTopAmt: 0.2, cloudRimBottom: '#5a6ab0', cloudRimBottomAmt: 0.2, cloudCover: 0.55,
    far: '#151c3c', near: '#0e1430', rim: '#6a7ac8', rimAmt: 0.15,
    ground: '#e4eaff',
};

/** Alba azul que se vuelve rosa. */
const BLUE_DAWN = {
    ...FIRST_LIGHT,
    elev: -6,
    top: '#0e1a48', mid: '#1c2864', horizon: '#4e3474', haze: '#ff8aa8', hazeAmt: 0.12,
    stars: 0.3,
    cloudBody: '#3a3a70', cloudRimTop: '#b0b8f0', cloudRimTopAmt: 0.2, cloudRimBottom: '#ffa0b8', cloudRimBottomAmt: 0.6, cloudCover: 0.65,
    far: '#22285a', near: '#161c44', rim: '#ff9ab0', rimAmt: 0.3,
    ground: '#f0e4ff',
    vignette: 0.22,
};

/** Alba rosa: el sol está a punto de salir. */
const PINK_DAWN = {
    ...BLUE_DAWN,
    elev: -1.5,
    top: '#172868', mid: '#302f7a', horizon: '#632a5e', haze: '#ffb09a', hazeAmt: 0.13,
    sunCore: '#ffe6a8', sunEdge: '#ff7a9a', sunGlow: '#ffb0a0', sunSize: 0.1, sunSlits: 0.6, sunHalo: 0.3, sunGlowAmt: 0.25,
    stars: 0.08,
    cloudBody: '#6a5a98', cloudRimTop: '#ffd6e0', cloudRimTopAmt: 0.3, cloudRimBottom: '#ffc0a0', cloudRimBottomAmt: 0.9, cloudCover: 0.75,
    far: '#2c2a66', near: '#1c1c4a', rim: '#ffb09a', rimAmt: 0.55,
    ground: '#ffe6ee',
    vignette: 0.18,
};

/** Sale el sol por encima de las crestas: disco rosa-dorado con rendijas finas. */
const SUNRISE = {
    ...PINK_DAWN,
    elev: 3.5,
    top: '#2140a0', mid: '#332f8c', horizon: '#5c2a62', haze: '#ffc08a', hazeAmt: 0.12,
    sunCore: '#ffd98c', sunEdge: '#ff6f8a', sunGlow: '#ffb098', sunSize: 0.098, sunSlits: 0.55, sunHalo: 0.4, sunGlowAmt: 0.24,
    stars: 0,
    cloudBody: '#a896c8', cloudRimTop: '#fff0e0', cloudRimTopAmt: 0.4, cloudRimBottom: '#ffd0a0', cloudRimBottomAmt: 0.9, cloudCover: 0.8,
    far: '#30327a', near: '#20225a', rim: '#ffc08a', rimAmt: 0.6,
    ground: '#fff0f0',
    vignette: 0.16,
};

/** Primera mañana: el sol ya brilla blanco y dorado. */
const MORNING = {
    ...NOON,
    elev: 14,
    top: '#2b5cc4', mid: '#2442aa', horizon: '#343c8e', haze: '#ffd0a0', hazeAmt: 0.06,
    sunCore: '#fff2cc', sunEdge: '#ffcc84', sunGlow: '#ffe0b0', sunSize: 0.07, sunSlits: 0.15, sunHalo: 0.45, sunGlowAmt: 0.16,
    cloudBody: '#dcdcf5', cloudRimTop: '#ffffff', cloudRimTopAmt: 0.6, cloudRimBottom: '#ffd8b0', cloudRimBottomAmt: 0.6, cloudCover: 0.75,
    far: '#2a3880', near: '#1c2a62', rim: '#ffd8b0', rimAmt: 0.25,
    ground: '#fff6f6',
    vignette: 0.14,
};

/** Mañana (el sol ya alto). */
const LATE_MORNING = {
    ...AFTERNOON,
    elev: 24,
    top: '#3068d0', mid: '#2045b8', horizon: '#2a459c', haze: '#cfe0ff', hazeAmt: 0.035,
};

// ---------------------------------------------------------------------------
// La paleta "dorada" de One Day (T02.6): la luz de una película de piratas.
//
// Teal y oro en vez de neón: el día es un azul marino algo verdoso, el ocaso es
// ámbar y óxido con un sol de oro SIN rendijas (las rendijas son synthwave), la
// noche es azul petróleo y el alba, rosa y oro. Las mismas restricciones que la
// synthwave (el guardián las mide): la franja jugable del cielo se queda oscura
// y la luz dorada la ponen el disco, su halo, las nubes y el reflejo del mar.
// Por eso el horizonte del ocaso es óxido profundo y no naranja claro.

/** Pleno día: azul marino con un punto verdoso, nubes de un blanco cálido. */
const G_NOON = {
    ...NOON,
    top: '#2f6cc0', mid: '#1b4a9a', horizon: '#244c7e', haze: '#d9ecff', hazeAmt: 0.04,
    sunCore: '#fffbf0', sunEdge: '#fff2c8', sunGlow: '#fff1d0',
    cloudBody: '#f4f1ea', cloudRimBottom: '#b9b0a0', cloudCover: 0.6,
    far: '#20406e', near: '#152c4c', rim: '#ffe9c0',
};

/** Tarde: el oro empieza en la neblina. */
const G_AFTERNOON = {
    ...G_NOON,
    elev: 30,
    top: '#2c66b8', mid: '#1b4794', horizon: '#2a4a78', haze: '#ffdcaa', hazeAmt: 0.06,
    sunGlow: '#ffe6b8', sunSize: 0.052, sunGlowAmt: 0.24,
    cloudRimBottom: '#e8c8a0', cloudRimBottomAmt: 0.45,
    far: '#22406a', near: '#16304e', rim: '#ffe2b0', rimAmt: 0.05,
};

/** Media mañana: como la tarde, con la neblina aún fría. */
const G_LATE_MORNING = {
    ...G_AFTERNOON,
    elev: 24,
    haze: '#d9ecff', hazeAmt: 0.035, rimAmt: 0,
};

/** Última tarde: la luz se vuelve oro; nubes color crema con los bajos encendidos. */
const G_LATE_AFTERNOON = {
    ...G_AFTERNOON,
    elev: 16,
    top: '#2b5ca8', mid: '#23448a', horizon: '#3c4870', haze: '#ffc880', hazeAmt: 0.07,
    sunCore: '#fff4d0', sunEdge: '#ffd27a', sunGlow: '#ffd88c', sunSize: 0.06, sunHalo: 0.5, sunGlowAmt: 0.32,
    cloudBody: '#e8dcc8', cloudRimTop: '#fff4dc', cloudRimTopAmt: 0.8, cloudRimBottom: '#ffbf70', cloudRimBottomAmt: 0.55, cloudCover: 0.7,
    far: '#2c3f66', near: '#1d2c48', rim: '#ffcf8a', rimAmt: 0.2,
    ground: '#fff4e6',
};

/** Hora dorada: el sol crece y se vuelve oro viejo; el horizonte se calienta. */
const G_GOLDEN = {
    ...G_LATE_AFTERNOON,
    elev: 9,
    top: '#2a4c94', mid: '#3c3a78', horizon: '#5c3438', haze: '#ffa65a', hazeAmt: 0.07,
    sunCore: '#ffefb0', sunEdge: '#ffb04a', sunGlow: '#ffb860', sunSize: 0.078, sunHalo: 0.55, sunGlowAmt: 0.36,
    cloudBody: '#c9a690', cloudRimTop: '#ffe2b0', cloudRimTopAmt: 0.45, cloudRimBottom: '#ffa85a', cloudRimBottomAmt: 0.85, cloudCover: 0.8,
    far: '#3b3354', near: '#272238', rim: '#ffae5a', rimAmt: 0.5,
    ground: '#fff0e0',
    vignette: 0.16,
};

/** Ocaso: un sol de oro enorme sobre el mar; el cielo, de índigo a óxido. */
const G_SUNSET = {
    ...G_GOLDEN,
    elev: 4.5,
    top: '#1a1a4a', mid: '#461c3e', horizon: '#702a1c', haze: '#ff8a3a', hazeAmt: 0.07,
    sunCore: '#fff1b8', sunEdge: '#ff8a2e', sunGlow: '#ff9a40', sunSize: 0.105, sunHalo: 0.5, sunGlowAmt: 0.4,
    stars: 0.04,
    cloudBody: '#4a2a3e', cloudRimTop: '#ffb07a', cloudRimTopAmt: 0.15, cloudRimBottom: '#ffb050', cloudRimBottomAmt: 0.95, cloudCover: 0.85,
    far: '#3a2030', near: '#241420', rim: '#ff9a4a', rimAmt: 0.7,
    ground: '#ffe0cc',
    vignette: 0.2,
};

/** El sol ya en el agua: queda el oro del resplandor. */
const G_SUN_DOWN = {
    ...G_SUNSET,
    elev: 0,
    top: '#171640', mid: '#3c1a3a', horizon: '#622418', haze: '#ff7030', hazeAmt: 0.07,
    sunCore: '#ffe2a0', sunEdge: '#ff7a28', sunGlow: '#ff8a3a', sunSize: 0.108, sunHalo: 0.45, sunGlowAmt: 0.36,
    stars: 0.1,
    cloudBody: '#3a2034', cloudRimBottom: '#ff8a4a', cloudRimBottomAmt: 0.8, cloudRimTopAmt: 0.1, cloudCover: 0.8,
    far: '#301a28', near: '#1f121c', rim: '#ff8040', rimAmt: 0.5,
    ground: '#ffd8c8',
};

/** Brasas en el horizonte: aquí cae el destello verde, sobre su complementario. */
const G_BLUE_HOUR = {
    ...G_SUN_DOWN,
    elev: -4,
    top: '#10123a', mid: '#281838', horizon: '#4a1c1c', haze: '#d04a2a', hazeAmt: 0.09,
    sunHalo: 0, sunGlowAmt: 0,
    stars: 0.4,
    cloudBody: '#28182e', cloudRimTop: '#8a7ab0', cloudRimTopAmt: 0.1, cloudRimBottom: '#d0603a', cloudRimBottomAmt: 0.45, cloudCover: 0.7,
    far: '#24162a', near: '#170e1c', rim: '#d06040', rimAmt: 0.25,
    ground: '#eadcff',
    vignette: 0.24,
};

/** Noche cerrada: azul petróleo, la luz de la luna en los filos. */
const G_NIGHT = {
    ...NIGHT,
    top: '#03060f', mid: '#06101e', horizon: '#0c1c2c', haze: '#14324a', hazeAmt: 0.25,
    sunCore: '#ffd9a0', sunEdge: '#ff7a28', sunGlow: '#ff8a3a', sunSlits: 0,
    cloudBody: '#101828', cloudRimTop: '#8fa8d0', cloudRimTopAmt: 0.35, cloudRimBottom: '#3a4a6a', cloudCover: 0.45,
    far: '#0e1826', near: '#09101c', rim: '#8fb0d8', rimAmt: 0.25,
};

/** Crepúsculo: lo último del rojo, ya casi de noche. */
const G_DUSK = {
    ...G_NIGHT,
    elev: -9,
    top: '#08102a', mid: '#121a3a', horizon: '#2a1a2a', haze: '#6a2a3a', hazeAmt: 0.18,
    stars: 0.8,
    cloudBody: '#18182e', cloudRimTop: '#7a8ac0', cloudRimTopAmt: 0.2, cloudRimBottom: '#6a3a5a', cloudRimBottomAmt: 0.2, cloudCover: 0.55,
    far: '#141a32', near: '#0d1124', rim: '#7a8ac0', rimAmt: 0.15,
    ground: '#e4e8ff',
};

/** Primera luz: el horizonte se aclara en azul petróleo. */
const G_FIRST_LIGHT = {
    ...G_NIGHT,
    elev: -12,
    top: '#050c1e', mid: '#0a1a34', horizon: '#16304e', haze: '#2a5a7a', hazeAmt: 0.2,
    stars: 0.7,
    cloudBody: '#14203a', cloudRimTop: '#7a90c0', cloudRimTopAmt: 0.2, cloudRimBottom: '#4a6a9a', cloudRimBottomAmt: 0.2, cloudCover: 0.5,
    far: '#121c34', near: '#0c1428', rim: '#6a8ac0', rimAmt: 0.15,
    ground: '#e4eaff',
};

/** Alba que se vuelve rosa: aquí vuelve el destello verde. */
const G_BLUE_DAWN = {
    ...G_FIRST_LIGHT,
    elev: -6,
    top: '#0c1a40', mid: '#1c2a58', horizon: '#46304c', haze: '#ff9a8a', hazeAmt: 0.09,
    stars: 0.3,
    cloudBody: '#34345e', cloudRimTop: '#a8b4e0', cloudRimTopAmt: 0.2, cloudRimBottom: '#ffa898', cloudRimBottomAmt: 0.6, cloudCover: 0.6,
    far: '#202650', near: '#151a3c', rim: '#ffa0a0', rimAmt: 0.3,
    ground: '#f0e4ff',
    vignette: 0.22,
};

/** Alba rosa y oro: el sol está a punto de salir. */
const G_PINK_DAWN = {
    ...G_BLUE_DAWN,
    elev: -1.5,
    top: '#16285e', mid: '#33306e', horizon: '#62303e', haze: '#ffb08a', hazeAmt: 0.09,
    sunCore: '#ffeab0', sunEdge: '#ff9a6a', sunGlow: '#ffb890', sunSize: 0.1, sunSlits: 0, sunHalo: 0.3, sunGlowAmt: 0.26,
    stars: 0.06,
    cloudBody: '#6a5a8a', cloudRimTop: '#ffd8d0', cloudRimTopAmt: 0.3, cloudRimBottom: '#ffc090', cloudRimBottomAmt: 0.9, cloudCover: 0.7,
    far: '#2c2a5a', near: '#1c1c42', rim: '#ffb08a', rimAmt: 0.55,
    ground: '#ffe8ee',
    vignette: 0.18,
};

/** Sale el sol: un disco de oro limpio. */
const G_SUNRISE = {
    ...G_PINK_DAWN,
    elev: 3.5,
    top: '#203c94', mid: '#38347e', horizon: '#643a40', haze: '#ffc080', hazeAmt: 0.09,
    sunCore: '#fff0c0', sunEdge: '#ffa860', sunGlow: '#ffc080', sunSize: 0.098, sunHalo: 0.4, sunGlowAmt: 0.26,
    stars: 0,
    cloudBody: '#b0a0c0', cloudRimTop: '#fff2e0', cloudRimTopAmt: 0.4, cloudRimBottom: '#ffd0a0', cloudRimBottomAmt: 0.9, cloudCover: 0.75,
    far: '#30366e', near: '#20264e', rim: '#ffc080', rimAmt: 0.6,
    ground: '#fff0f0',
    vignette: 0.16,
};

/** Primera mañana: luz blanca y dorada. */
const G_MORNING = {
    ...G_NOON,
    elev: 14,
    top: '#2a5cb4', mid: '#24449a', horizon: '#34467a', haze: '#ffd8a8', hazeAmt: 0.05,
    sunCore: '#fff6dc', sunEdge: '#ffd48c', sunGlow: '#ffe4b8', sunSize: 0.07, sunHalo: 0.45, sunGlowAmt: 0.18,
    cloudBody: '#e4e0f0', cloudRimTop: '#ffffff', cloudRimTopAmt: 0.6, cloudRimBottom: '#ffd8b8', cloudRimBottomAmt: 0.6, cloudCover: 0.65,
    far: '#2a3c70', near: '#1c2c56', rim: '#ffd8b0', rimAmt: 0.25,
    ground: '#fff6f6',
    vignette: 0.14,
};

// ---------------------------------------------------------------------------
// La paleta "glacial" de la Era glacial (T12.2): aire frío y limpio.
//
// Un día celeste (aquí el juego va perfilado, ver `outline` en scenes/registry.js: la
// franja jugable admite más luz que en las demás), un ocaso rosa y lila sin
// rendijas que enciende la nieve, una noche azul de luna y un alba de escarcha.

const I_NOON = {
    ...NOON,
    top: '#438bdc', mid: '#2f64cd', horizon: '#4380d0', haze: '#e6f7ff', hazeAmt: 0.11,
    sunGlow: '#f4fbff', sunGlowAmt: 0.14,
    cloudBody: '#f4f9ff', cloudRimTop: '#ffffff', cloudRimBottom: '#a9c4ea', cloudCover: 0.7,
    far: '#3a68b0', near: '#234a86', rim: '#e6f4ff',
};
const I_AFTERNOON = {
    ...I_NOON,
    elev: 30,
    top: '#3f86d6', mid: '#2c60c6', horizon: '#427bca', hazeAmt: 0.11,
    sunSize: 0.052, sunGlowAmt: 0.16,
};
const I_LATE_AFTERNOON = {
    ...I_AFTERNOON,
    elev: 16,
    top: '#4886d6', mid: '#3763ba', horizon: '#587abc', haze: '#ffe2cc', hazeAmt: 0.1,
    sunCore: '#fff6e0', sunEdge: '#ffdf9e', sunGlow: '#ffe6c0', sunSize: 0.058, sunHalo: 0.5, sunGlowAmt: 0.22,
    cloudBody: '#efe9f6', cloudRimTop: '#fff6ee', cloudRimTopAmt: 0.8, cloudRimBottom: '#ffcfae', cloudRimBottomAmt: 0.5, cloudCover: 0.75,
    far: '#4a62a4', near: '#2e437c', rim: '#ffe2c0', rimAmt: 0.15,
    ground: '#fff4f0',
};
const I_GOLDEN = {
    ...I_LATE_AFTERNOON,
    elev: 9,
    top: '#4668b8', mid: '#4d4a98', horizon: '#80507e', haze: '#ffc0a0', hazeAmt: 0.12,
    sunCore: '#fff0c4', sunEdge: '#ffb874', sunGlow: '#ffc296', sunSize: 0.075, sunHalo: 0.55, sunGlowAmt: 0.3,
    cloudBody: '#cdb6dc', cloudRimTop: '#ffeadc', cloudRimTopAmt: 0.45, cloudRimBottom: '#ffb892', cloudRimBottomAmt: 0.85, cloudCover: 0.85,
    far: '#554a86', near: '#383060', rim: '#ffbe92', rimAmt: 0.45,
    ground: '#ffe8e6',
    vignette: 0.16,
};
const I_SUNSET = {
    ...I_GOLDEN,
    elev: 4.5,
    top: '#2c2f74', mid: '#54307a', horizon: '#8a3a64', haze: '#ff9a86', hazeAmt: 0.13,
    sunCore: '#ffe9b4', sunEdge: '#ff8a7a', sunGlow: '#ff9a92', sunSize: 0.1, sunHalo: 0.5, sunGlowAmt: 0.34,
    stars: 0.08,
    cloudBody: '#6a4684', cloudRimTop: '#ffb8d0', cloudRimTopAmt: 0.12, cloudRimBottom: '#ffae92', cloudRimBottomAmt: 0.95, cloudCover: 0.9,
    far: '#4c2f66', near: '#321f48', rim: '#ff9a82', rimAmt: 0.65,
    ground: '#ffd8dc',
    vignette: 0.2,
};
const I_SUN_DOWN = {
    ...I_SUNSET,
    elev: 0,
    top: '#22266a', mid: '#46286f', horizon: '#74305c', haze: '#ff8a86', hazeAmt: 0.12,
    sunCore: '#ffdca0', sunEdge: '#ff7a78', sunGlow: '#ff8a8a', sunSize: 0.105, sunHalo: 0.45, sunGlowAmt: 0.32,
    stars: 0.2,
    cloudBody: '#50356f', cloudRimBottom: '#ff9088', cloudRimBottomAmt: 0.8, cloudRimTopAmt: 0.1, cloudCover: 0.85,
    far: '#3c2658', near: '#28183e', rim: '#ff8a86', rimAmt: 0.5,
    ground: '#ffd2dc',
};
const I_BLUE_HOUR = {
    ...I_SUN_DOWN,
    elev: -4,
    top: '#161c54', mid: '#2e2566', horizon: '#583064', haze: '#d87a9a', hazeAmt: 0.12,
    sunHalo: 0, sunGlowAmt: 0,
    stars: 0.5,
    cloudBody: '#33285a', cloudRimTop: '#a2a0e0', cloudRimTopAmt: 0.1, cloudRimBottom: '#d8789a', cloudRimBottomAmt: 0.4, cloudCover: 0.75,
    far: '#2c2352', near: '#1d173c', rim: '#d880a0', rimAmt: 0.25,
    ground: '#e4dcff',
    vignette: 0.22,
};
const I_NIGHT = {
    ...NIGHT,
    top: '#050b20', mid: '#0b1938', horizon: '#16305c', haze: '#3a6aa0', hazeAmt: 0.2,
    cloudBody: '#1a2748', cloudRimTop: '#9ab8ea', cloudRimTopAmt: 0.4, cloudRimBottom: '#4a6aa0',
    far: '#152444', near: '#0e1932', rim: '#a4c4f0', rimAmt: 0.3,
    ground: '#dce8ff',
    vignette: 0.24,
};
const I_DUSK = {
    ...I_NIGHT,
    elev: -9,
    top: '#0b1238', mid: '#1b1e50', horizon: '#33305e', haze: '#7a5a96', hazeAmt: 0.18,
    stars: 0.85,
    cloudBody: '#22264a', cloudRimTop: '#9ab0e4', cloudRimTopAmt: 0.2, cloudRimBottom: '#7a6aa6', cloudRimBottomAmt: 0.2, cloudCover: 0.6,
    far: '#1f2146', near: '#151833', rim: '#9ab0e4', rimAmt: 0.18,
    ground: '#e0e6ff',
};
const I_FIRST_LIGHT = {
    ...I_NIGHT,
    elev: -12,
    top: '#081434', mid: '#12285a', horizon: '#24487c', haze: '#5a90c0', hazeAmt: 0.22,
    stars: 0.7,
    cloudBody: '#22345e', cloudRimTop: '#8fa8e0', cloudRimTopAmt: 0.2, cloudRimBottom: '#6a8ac4', cloudRimBottomAmt: 0.2, cloudCover: 0.55,
    far: '#1b2f58', near: '#122242', rim: '#8aa4e0', rimAmt: 0.18,
};
const I_BLUE_DAWN = {
    ...I_FIRST_LIGHT,
    elev: -6,
    top: '#152a68', mid: '#2a3f80', horizon: '#5c4c86', haze: '#ffaac0', hazeAmt: 0.13,
    stars: 0.3,
    cloudBody: '#4a5088', cloudRimTop: '#c0ccf6', cloudRimTopAmt: 0.2, cloudRimBottom: '#ffb4c4', cloudRimBottomAmt: 0.6, cloudCover: 0.65,
    far: '#303f78', near: '#202b58', rim: '#ffb0c0', rimAmt: 0.3,
    ground: '#ece8ff',
    vignette: 0.2,
};
const I_PINK_DAWN = {
    ...I_BLUE_DAWN,
    elev: -1.5,
    top: '#264488', mid: '#424592', horizon: '#744776', haze: '#ffc4b0', hazeAmt: 0.11,
    sunCore: '#fff0c8', sunEdge: '#ff9aa0', sunGlow: '#ffc4b4', sunSize: 0.1, sunSlits: 0, sunHalo: 0.3, sunGlowAmt: 0.25,
    stars: 0.08,
    cloudBody: '#8278ac', cloudRimTop: '#ffe2ea', cloudRimTopAmt: 0.3, cloudRimBottom: '#ffceb8', cloudRimBottomAmt: 0.9, cloudCover: 0.7,
    far: '#42488a', near: '#2c3064', rim: '#ffc0b0', rimAmt: 0.5,
    ground: '#ffecf2',
    vignette: 0.16,
};
const I_SUNRISE = {
    ...I_PINK_DAWN,
    elev: 3.5,
    top: '#3a68b8', mid: '#4650a2', horizon: '#74507a', haze: '#ffd0a8', hazeAmt: 0.09,
    sunCore: '#fff2cc', sunEdge: '#ffb092', sunGlow: '#ffc8ac', sunSize: 0.095, sunHalo: 0.4, sunGlowAmt: 0.24,
    stars: 0,
    cloudBody: '#b8aed6', cloudRimTop: '#fff6ec', cloudRimTopAmt: 0.4, cloudRimBottom: '#ffdcb8', cloudRimBottomAmt: 0.9, cloudCover: 0.75,
    far: '#4a589c', near: '#303c74', rim: '#ffd0a8', rimAmt: 0.55,
    ground: '#fff4f4',
};
const I_MORNING = {
    ...I_NOON,
    elev: 14,
    top: '#4a8ad8', mid: '#3565ba', horizon: '#5474b6', haze: '#ffe0c4', hazeAmt: 0.09,
    sunCore: '#fff8e2', sunEdge: '#ffd8a0', sunGlow: '#ffeacc', sunSize: 0.07, sunHalo: 0.45, sunGlowAmt: 0.16,
    cloudBody: '#e8e8fa', cloudRimTopAmt: 0.6, cloudRimBottom: '#ffdfc4', cloudRimBottomAmt: 0.6,
    far: '#4664a6', near: '#2c467e', rim: '#ffe2c4', rimAmt: 0.25,
    ground: '#fffafa',
};
const I_LATE_MORNING = { ...I_AFTERNOON, elev: 24, top: '#428adc', horizon: '#437ac4', haze: '#e6f4ff', hazeAmt: 0.09 };

// ---------------------------------------------------------------------------
// La paleta "amber" de la Prehistoria (T12.5): aire cálido y húmedo.
//
// Un día azul con el horizonte dorado, un ocaso de violeta a naranja sin rendijas (aquí
// el juego va perfilado: cabe un cielo encendido), una noche índigo con brasas en el
// horizonte y un alba de melocotón.

const J_NOON = {
    ...NOON,
    top: '#3f8ad4', mid: '#2f5cc0', horizon: '#4c7cc0', haze: '#fff2cc', hazeAmt: 0.1,
    sunGlow: '#fff2cc', sunGlowAmt: 0.16,
    cloudBody: '#fbf8ee', cloudRimTop: '#ffffff', cloudRimBottom: '#c8bfae', cloudCover: 0.7,
    far: '#4a64a0', near: '#2c4a74', rim: '#ffeec4',
};
const J_AFTERNOON = {
    ...J_NOON,
    elev: 30,
    top: '#3c84ce', mid: '#2e58bc', horizon: '#527cba', haze: '#ffeac0', hazeAmt: 0.11,
    sunSize: 0.052, sunGlowAmt: 0.2,
};
const J_LATE_AFTERNOON = {
    ...J_AFTERNOON,
    elev: 16,
    top: '#4478c4', mid: '#3e58a8', horizon: '#7e7098', haze: '#ffd090', hazeAmt: 0.14,
    sunCore: '#fff4cc', sunEdge: '#ffd488', sunGlow: '#ffdc9c', sunSize: 0.06, sunHalo: 0.5, sunGlowAmt: 0.28,
    cloudBody: '#f4e6da', cloudRimTop: '#fff4e0', cloudRimTopAmt: 0.8, cloudRimBottom: '#ffc890', cloudRimBottomAmt: 0.55, cloudCover: 0.75,
    far: '#5a5c98', near: '#3a3f70', rim: '#ffd8a0', rimAmt: 0.2,
    ground: '#fff2e2',
};
const J_GOLDEN = {
    ...J_LATE_AFTERNOON,
    elev: 9,
    top: '#4458ac', mid: '#5e4992', horizon: '#9e5472', haze: '#ffac58', hazeAmt: 0.32,
    sunCore: '#fff0b8', sunEdge: '#ffb65a', sunGlow: '#ffbe70', sunSize: 0.078, sunHalo: 0.55, sunGlowAmt: 0.34,
    cloudBody: '#d2aebc', cloudRimTop: '#ffe6c4', cloudRimTopAmt: 0.45, cloudRimBottom: '#ffb068', cloudRimBottomAmt: 0.85, cloudCover: 0.85,
    far: '#5e4680', near: '#3e2e5c', rim: '#ffb868', rimAmt: 0.5,
    ground: '#ffe8d2',
    vignette: 0.16,
};
const J_SUNSET = {
    ...J_GOLDEN,
    elev: 4.5,
    top: '#363684', mid: '#633980', horizon: '#a14664', haze: '#ff9648', hazeAmt: 0.34,
    sunCore: '#fff0b0', sunEdge: '#ffa04a', sunGlow: '#ffa050', sunSize: 0.104, sunHalo: 0.5, sunGlowAmt: 0.4,
    stars: 0.06,
    cloudBody: '#6e4078', cloudRimTop: '#ffb8a0', cloudRimTopAmt: 0.14, cloudRimBottom: '#ffaa58', cloudRimBottomAmt: 0.95, cloudCover: 0.9,
    far: '#542c5c', near: '#381d40', rim: '#ff9c50', rimAmt: 0.7,
    ground: '#ffdcc4',
    vignette: 0.2,
};
const J_SUN_DOWN = {
    ...J_SUNSET,
    elev: 0,
    top: '#28286c', mid: '#522d70', horizon: '#8c3c56', haze: '#ff7c44', hazeAmt: 0.24,
    sunCore: '#ffe0a0', sunEdge: '#ff843c', sunGlow: '#ff8c48', sunSize: 0.107, sunHalo: 0.45, sunGlowAmt: 0.36,
    stars: 0.18,
    cloudBody: '#523064', cloudRimBottom: '#ff8c50', cloudRimBottomAmt: 0.8, cloudRimTopAmt: 0.1, cloudCover: 0.85,
    far: '#40224e', near: '#2a1634', rim: '#ff8448', rimAmt: 0.5,
    ground: '#ffd4c0',
};
const J_BLUE_HOUR = {
    ...J_SUN_DOWN,
    elev: -4,
    top: '#171a4e', mid: '#33235e', horizon: '#602c4a', haze: '#e0644a', hazeAmt: 0.13,
    sunHalo: 0, sunGlowAmt: 0,
    stars: 0.5,
    cloudBody: '#342250', cloudRimTop: '#a090d0', cloudRimTopAmt: 0.1, cloudRimBottom: '#e06a50', cloudRimBottomAmt: 0.42, cloudCover: 0.75,
    far: '#2c1c42', near: '#1c122c', rim: '#e06c50', rimAmt: 0.25,
    ground: '#eadcf4',
    vignette: 0.22,
};
const J_NIGHT = {
    ...NIGHT,
    top: '#060a1e', mid: '#0e1230', horizon: '#26182f', haze: '#6a3034', hazeAmt: 0.22,
    cloudBody: '#1c1a34', cloudRimTop: '#96a0dc', cloudRimTopAmt: 0.35, cloudRimBottom: '#8a4a48', cloudRimBottomAmt: 0.2,
    far: '#191630', near: '#100e22', rim: '#a08cc8', rimAmt: 0.25,
    ground: '#e6e0f6',
    vignette: 0.26,
};
const J_DUSK = {
    ...J_NIGHT,
    elev: -9,
    top: '#0d1036', mid: '#1d1946', horizon: '#3e2140', haze: '#9a4448', hazeAmt: 0.18,
    stars: 0.85,
    cloudBody: '#251e42', cloudRimTop: '#98a0dc', cloudRimTopAmt: 0.2, cloudRimBottom: '#a05450', cloudRimBottomAmt: 0.25, cloudCover: 0.6,
    far: '#231a3a', near: '#17112a', rim: '#b080a8', rimAmt: 0.18,
};
const J_FIRST_LIGHT = {
    ...J_NIGHT,
    elev: -12,
    top: '#0a1230', mid: '#161e4c', horizon: '#322c52', haze: '#7a5a80', hazeAmt: 0.2,
    stars: 0.7,
    cloudBody: '#28284c', cloudRimTop: '#8c98d4', cloudRimTopAmt: 0.2, cloudRimBottom: '#8a6a90', cloudRimBottomAmt: 0.2, cloudCover: 0.55,
    far: '#211f42', near: '#161530', rim: '#9088c4', rimAmt: 0.18,
};
const J_BLUE_DAWN = {
    ...J_FIRST_LIGHT,
    elev: -6,
    top: '#16265c', mid: '#2e3674', horizon: '#64446c', haze: '#ffa890', hazeAmt: 0.14,
    stars: 0.3,
    cloudBody: '#4c4a7e', cloudRimTop: '#c0c4ee', cloudRimTopAmt: 0.2, cloudRimBottom: '#ffb49c', cloudRimBottomAmt: 0.6, cloudCover: 0.65,
    far: '#38335e', near: '#262344', rim: '#ffb098', rimAmt: 0.3,
    ground: '#f2e6f6',
    vignette: 0.2,
};
const J_PINK_DAWN = {
    ...J_BLUE_DAWN,
    elev: -1.5,
    top: '#264284', mid: '#46428c', horizon: '#844c66', haze: '#ffc094', hazeAmt: 0.13,
    sunCore: '#fff0c0', sunEdge: '#ffa67a', sunGlow: '#ffc496', sunSize: 0.1, sunSlits: 0, sunHalo: 0.3, sunGlowAmt: 0.28,
    stars: 0.06,
    cloudBody: '#8a749e', cloudRimTop: '#ffe4d8', cloudRimTopAmt: 0.3, cloudRimBottom: '#ffcc9c', cloudRimBottomAmt: 0.9, cloudCover: 0.7,
    far: '#4c3f76', near: '#332a52', rim: '#ffc094', rimAmt: 0.5,
    ground: '#ffece4',
    vignette: 0.16,
};
const J_SUNRISE = {
    ...J_PINK_DAWN,
    elev: 3.5,
    top: '#3a64ac', mid: '#4a4e98', horizon: '#866072', haze: '#ffd29c', hazeAmt: 0.11,
    sunCore: '#fff2c8', sunEdge: '#ffb878', sunGlow: '#ffcc94', sunSize: 0.096, sunHalo: 0.4, sunGlowAmt: 0.28,
    stars: 0,
    cloudBody: '#c0acca', cloudRimTop: '#fff4e4', cloudRimTopAmt: 0.4, cloudRimBottom: '#ffd8a8', cloudRimBottomAmt: 0.9, cloudCover: 0.75,
    far: '#58528c', near: '#3a3864', rim: '#ffcc94', rimAmt: 0.55,
    ground: '#fff4ea',
};
const J_MORNING = {
    ...J_NOON,
    elev: 14,
    top: '#4684cc', mid: '#3860b4', horizon: '#687fb2', haze: '#ffe6bc', hazeAmt: 0.1,
    sunCore: '#fff8de', sunEdge: '#ffdc9c', sunGlow: '#ffe8bc', sunSize: 0.07, sunHalo: 0.45, sunGlowAmt: 0.2,
    cloudBody: '#ece6f2', cloudRimTopAmt: 0.6, cloudRimBottom: '#ffe0b8', cloudRimBottomAmt: 0.6,
    far: '#4f689e', near: '#324a74', rim: '#ffe4bc', rimAmt: 0.25,
    ground: '#fffaf2',
};
// EL AMANECER de La primera canción (T21.6): sale por donde se corre, enorme y de oro, y deja a
// contraluz a quien tiene delante.
const H_PINK_DAWN = {
    ...J_PINK_DAWN,
    top: '#1c2a66', mid: '#4a3a82', horizon: '#9a4a66', haze: '#ffa468', hazeAmt: 0.26,
    sunCore: '#fff0b8', sunEdge: '#ff9c50', sunGlow: '#ffa85c', sunSize: 0.13, sunHalo: 0.5, sunGlowAmt: 0.4,
    cloudBody: '#5e4678', cloudRimTop: '#ffc8b0', cloudRimTopAmt: 0.16, cloudRimBottom: '#ffb068', cloudRimBottomAmt: 0.95, cloudCover: 0.8,
    far: '#4a3060', near: '#2e2046', rim: '#ffa85c', rimAmt: 0.6,
    ground: '#f0cdb8',
    vignette: 0.2,
};
const H_SUNRISE = {
    ...H_PINK_DAWN,
    elev: 3.5,
    top: '#2c3e88', mid: '#6c4a8c', horizon: '#b45c68', haze: '#ffb662', hazeAmt: 0.32,
    sunCore: '#fff6cc', sunEdge: '#ffb458', sunGlow: '#ffbc68', sunSize: 0.14, sunHalo: 0.55, sunGlowAmt: 0.42,
    stars: 0,
    cloudBody: '#8e6688', cloudRimTopAmt: 0.3, cloudRimBottom: '#ffc27c', cloudCover: 0.85,
    far: '#5c4068', near: '#3c2a4c', rim: '#ffb868', rimAmt: 0.65,
    ground: '#f4d2b8',
    vignette: 0.18,
};
const H_GOLDEN = {
    ...H_SUNRISE,
    elev: 9,
    top: '#4460aa', mid: '#6e5c9e', horizon: '#ba6e78', haze: '#ffca80', hazeAmt: 0.28,
    sunCore: '#fffadc', sunEdge: '#ffd084', sunGlow: '#ffd490', sunSize: 0.11,
    cloudBody: '#c49cac', cloudRimTopAmt: 0.45,
    far: '#6a5680', near: '#463a62',
    ground: '#fae0c8',
    vignette: 0.14,
};
const J_LATE_MORNING = { ...J_AFTERNOON, elev: 24, top: '#3f86d0', horizon: '#547fbc', haze: '#fff0c8', hazeAmt: 0.1 };
// EL ALBA DE CENIZA (T12.10), la de la Prehistoria: allí solo amanece después de la Roca. El
// humo tapa el cielo, el sol sale rojo y sin fuerza, y no llega a hacerse de día. (Un rojo
// tirando a granate: con uno anaranjado detrás, dos paletas de efectos se confunden.)
const ASH_FIRST_LIGHT = {
    ...J_NIGHT,
    elev: -12,
    top: '#0b0c1e', mid: '#1e1432', horizon: '#421f32', haze: '#b04a30', hazeAmt: 0.26,
    stars: 0.35,
    cloudBody: '#2a2034', cloudRimTop: '#8c7c9c', cloudRimTopAmt: 0.15, cloudRimBottom: '#c05a38', cloudRimBottomAmt: 0.4, cloudCover: 0.75,
    far: '#241a30', near: '#181224', rim: '#a8644c', rimAmt: 0.2,
};
const ASH_BLUE_DAWN = {
    ...ASH_FIRST_LIGHT,
    elev: -6,
    top: '#160f24', mid: '#381a33', horizon: '#6a2840', haze: '#dc5030', hazeAmt: 0.22,
    stars: 0.1,
    cloudBody: '#3e2636', cloudRimTop: '#a88890', cloudRimTopAmt: 0.12, cloudRimBottom: '#e86838', cloudRimBottomAmt: 0.6, cloudCover: 0.85,
    far: '#33202f', near: '#221622', rim: '#e07448', rimAmt: 0.3,
    ground: '#ead8d6',
    vignette: 0.26,
};
const ASH_PINK_DAWN = {
    ...ASH_BLUE_DAWN,
    elev: -1.5,
    top: '#21152e', mid: '#54233e', horizon: '#862f50', haze: '#f0623c', hazeAmt: 0.2,
    sunCore: '#ffc078', sunEdge: '#ff4526', sunGlow: '#ff6434', sunSize: 0.112, sunSlits: 0, sunHalo: 0.24, sunGlowAmt: 0.26,
    stars: 0,
    cloudBody: '#5c343e', cloudRimTop: '#c89c94', cloudRimTopAmt: 0.12, cloudRimBottom: '#ff8244', cloudRimBottomAmt: 0.7, cloudCover: 0.95,
    far: '#452634', near: '#2e1a28', rim: '#fa8448', rimAmt: 0.4,
    ground: '#eedcd6',
    vignette: 0.25,
};
const ASH_SUNRISE = {
    ...ASH_PINK_DAWN,
    elev: 3.5,
    top: '#2a1b38', mid: '#602a49', horizon: '#92365a', haze: '#ff7446', hazeAmt: 0.18,
    sunCore: '#ffcc84', sunEdge: '#ff4e2a', sunGlow: '#ff7038', sunSize: 0.11, sunHalo: 0.26, sunGlowAmt: 0.28,
    cloudBody: '#744048', cloudRimBottom: '#ff9450', cloudCover: 1,
    far: '#563040', near: '#3a2230', rim: '#ff9252', rimAmt: 0.42,
    ground: '#f0e0da',
    vignette: 0.24,
};
const ASH_MORNING = {
    ...ASH_SUNRISE,
    elev: 18,
    top: '#35203a', mid: '#64304c', horizon: '#98425a', haze: '#ff8250', hazeAmt: 0.16,
    sunSize: 0.09,
    cloudBody: '#824e50',
    far: '#613a46', near: '#432a36',
    ground: '#f2e4de',
};

// ---------------------------------------------------------------------------
// La paleta "urban" de la Ciudad (T12.8): un día de verano con la calima clara, un ocaso
// de melocotón y lila, una noche azul marino con el resplandor cálido de las calles y un
// alba de color crema. `far` y `near` son fachadas al sol, no montes: van claros de día.

const U_NOON = {
    ...J_NOON,
    top: '#3f8cd8', mid: '#366cc8', horizon: '#467abf', haze: '#f2f6f4', hazeAmt: 0.09,
    sunGlow: '#fff4d8',
    cloudBody: '#fbfaf6', cloudRimBottom: '#c4ccd8',
    far: '#8ea4cc', near: '#aab0c4', rim: '#fff2d8',
};
const U_AFTERNOON = { ...U_NOON, elev: 30, top: '#3c86d2', mid: '#3666c0', horizon: '#4c78b6', haze: '#fbf2e0', hazeAmt: 0.1, sunSize: 0.052, sunGlowAmt: 0.2 };
const U_LATE_AFTERNOON = {
    ...J_LATE_AFTERNOON,
    top: '#447ecc', mid: '#4a66b4', horizon: '#6f73a6', haze: '#ffdcac', hazeAmt: 0.13,
    cloudBody: '#f6ebe2', cloudRimBottom: '#ffd2a4',
    far: '#8a90ba', near: '#a69eb2', rim: '#ffe0b4',
};
const U_GOLDEN = {
    ...J_GOLDEN,
    top: '#4662b4', mid: '#62589e', horizon: '#965c86', haze: '#ffb676', hazeAmt: 0.3,
    far: '#7a6a9a', near: '#8c7086', rim: '#ffc484',
};
const U_SUNSET = {
    ...J_SUNSET,
    top: '#38408e', mid: '#5e4288', horizon: '#904a74', haze: '#ffa062', hazeAmt: 0.32,
    cloudBody: '#74487e',
    far: '#5a4678', near: '#5e4664', rim: '#ffa868',
};
const U_SUN_DOWN = {
    ...J_SUN_DOWN,
    top: '#283276', mid: '#4a367a', horizon: '#783e68', haze: '#ff8a5c', hazeAmt: 0.24,
    cloudBody: '#54386c',
    far: '#433a68', near: '#443752', rim: '#ff9258',
};
const U_BLUE_HOUR = {
    ...J_BLUE_HOUR,
    top: '#16245c', mid: '#2c2e6a', horizon: '#4e3860', haze: '#f09468', hazeAmt: 0.15,
    cloudBody: '#33305e', cloudRimBottom: '#e89070',
    far: '#2f3260', near: '#2e2e4c', rim: '#e88c64',
};
const U_NIGHT = {
    ...J_NIGHT,
    top: '#0a1332', mid: '#131f48', horizon: '#2b2f58', haze: '#c08a5c', hazeAmt: 0.16,
    cloudBody: '#20284c', cloudRimTop: '#a4b2e4', cloudRimBottom: '#b08868', cloudRimBottomAmt: 0.28,
    far: '#202a52', near: '#1d2442', rim: '#a4a8d8',
};
const U_DUSK = {
    ...J_DUSK,
    top: '#0f1c4a', mid: '#1e2a5c', horizon: '#3c325c', haze: '#d08c64', hazeAmt: 0.16,
    cloudBody: '#282c56', cloudRimBottom: '#c08468',
    far: '#262e5a', near: '#232746', rim: '#b894b0',
};
const U_FIRST_LIGHT = {
    ...J_FIRST_LIGHT,
    top: '#0f1e48', mid: '#1e3064', horizon: '#3a3c68', haze: '#c08c80', hazeAmt: 0.16,
    cloudBody: '#2e3660', cloudRimBottom: '#b48c94',
    far: '#29345e', near: '#272e4e', rim: '#a4a0cc',
};
const U_BLUE_DAWN = {
    ...J_BLUE_DAWN,
    top: '#1e3874', mid: '#38478a', horizon: '#665482', haze: '#ffb89c', hazeAmt: 0.16,
    far: '#46507e', near: '#4a4a6c',
};
const U_PINK_DAWN = {
    ...J_PINK_DAWN,
    top: '#30589c', mid: '#4f569e', horizon: '#7e6090', haze: '#ffccaa', hazeAmt: 0.17,
    far: '#666c9c', near: '#706888',
};
const U_SUNRISE = {
    ...J_SUNRISE,
    top: '#4078c0', mid: '#5064ae', horizon: '#7a74a8', haze: '#ffdcb8', hazeAmt: 0.17,
    far: '#7e88b4', near: '#948ea6',
};
const U_MORNING = {
    ...J_MORNING,
    top: '#4488ce', mid: '#3e68b8', horizon: '#5c7ab0', haze: '#fdf0dc', hazeAmt: 0.09,
    far: '#8c9ec8', near: '#a6aabe',
};
const U_LATE_MORNING = { ...U_AFTERNOON, elev: 24, top: '#3e88d4', horizon: '#4e7ab8', hazeAmt: 0.09 };

/**
 * Paletas por nombre (el `palette` de una escena).
 *   synthwave  La de siempre: día azul intenso, ocaso synthwave y noche de neón.
 *   golden     La de One Day (T02.6): teal y oro, sol sin rendijas.
 *   glacial    La de la Era glacial (T12.2): día celeste, ocaso rosa, noche de luna.
 *   amber      La de la Prehistoria (T12.5): día dorado, ocaso naranja, noche con brasas, alba de ceniza.
 *   homecoming La misma, con un amanecer de oro: la de La primera canción (T21.6).
 *   urban      La de la Ciudad (T12.8): día de verano, ocaso de melocotón, noche azul marino.
 */
export const SKY_PALETTES = Object.freeze({
    synthwave: compilePalette({
        evening: [NIGHT, DUSK, BLUE_HOUR, SUN_DOWN, SUNSET, GOLDEN, LATE_AFTERNOON, AFTERNOON, NOON],
        morning: [NIGHT, FIRST_LIGHT, BLUE_DAWN, PINK_DAWN, SUNRISE, MORNING, LATE_MORNING, AFTERNOON, NOON],
    }),
    golden: compilePalette({
        evening: [G_NIGHT, G_DUSK, G_BLUE_HOUR, G_SUN_DOWN, G_SUNSET, G_GOLDEN, G_LATE_AFTERNOON, G_AFTERNOON, G_NOON],
        morning: [G_NIGHT, G_FIRST_LIGHT, G_BLUE_DAWN, G_PINK_DAWN, G_SUNRISE, G_MORNING, G_LATE_MORNING, G_AFTERNOON, G_NOON],
    }),
    glacial: compilePalette({
        evening: [I_NIGHT, I_DUSK, I_BLUE_HOUR, I_SUN_DOWN, I_SUNSET, I_GOLDEN, I_LATE_AFTERNOON, I_AFTERNOON, I_NOON],
        morning: [I_NIGHT, I_FIRST_LIGHT, I_BLUE_DAWN, I_PINK_DAWN, I_SUNRISE, I_MORNING, I_LATE_MORNING, I_AFTERNOON, I_NOON],
    }),
    amber: compilePalette({
        evening: [J_NIGHT, J_DUSK, J_BLUE_HOUR, J_SUN_DOWN, J_SUNSET, J_GOLDEN, J_LATE_AFTERNOON, J_AFTERNOON, J_NOON],
        morning: [J_NIGHT, ASH_FIRST_LIGHT, ASH_BLUE_DAWN, ASH_PINK_DAWN, ASH_SUNRISE, ASH_MORNING, J_LATE_MORNING, J_AFTERNOON, J_NOON],
    }),
    homecoming: compilePalette({
        evening: [J_NIGHT, J_DUSK, J_BLUE_HOUR, J_SUN_DOWN, J_SUNSET, J_GOLDEN, J_LATE_AFTERNOON, J_AFTERNOON, J_NOON],
        morning: [J_NIGHT, J_FIRST_LIGHT, J_BLUE_DAWN, H_PINK_DAWN, H_SUNRISE, H_GOLDEN, J_MORNING, J_LATE_MORNING, J_AFTERNOON, J_NOON],
    }),
    urban: compilePalette({
        evening: [U_NIGHT, U_DUSK, U_BLUE_HOUR, U_SUN_DOWN, U_SUNSET, U_GOLDEN, U_LATE_AFTERNOON, U_AFTERNOON, U_NOON],
        morning: [U_NIGHT, U_FIRST_LIGHT, U_BLUE_DAWN, U_PINK_DAWN, U_SUNRISE, U_MORNING, U_LATE_MORNING, U_AFTERNOON, U_NOON],
    }),
});

// ---------------------------------------------------------------------------

/**
 * Pasa los keyframes a OKLab una sola vez y los ordena por elevación.
 * @param {{ evening: object[], morning: object[] }} def
 */
export function compilePalette(def) {
    const compile = (list) => list
        .map((k) => {
            const lab = {};
            for (const f of COLOR_FIELDS) {
                if (typeof k[f] !== 'string') throw new Error(`paleta: falta el color "${f}" en el keyframe ${k.elev}°`);
                lab[f] = rgbToOklab(hexToRgb(k[f]));
            }
            const num = {};
            for (const f of NUMBER_FIELDS) {
                if (!Number.isFinite(k[f])) throw new Error(`paleta: falta el número "${f}" en el keyframe ${k.elev}°`);
                num[f] = k[f];
            }
            return { elev: k.elev, lab, num, hex: k };
        })
        .sort((a, b) => a.elev - b.elev);
    return Object.freeze({ evening: compile(def.evening), morning: compile(def.morning) });
}

/** Un contenedor de muestra reutilizable (sin asignaciones por frame). */
export function createPaletteSample() {
    const out = {};
    for (const f of COLOR_FIELDS) out[f] = new Float32Array(3);
    for (const f of NUMBER_FIELDS) out[f] = 0;
    return out;
}

const tmpLab = [0, 0, 0];

/**
 * Colores y números del cielo para una elevación del sol.
 *
 * @param {ReturnType<typeof compilePalette>} palette
 * @param {number} elev    Elevación del sol en grados.
 * @param {boolean} rising Mañana (el sol sube) o tarde.
 * @param {ReturnType<typeof createPaletteSample>} out
 */
export function samplePalette(palette, elev, rising, out) {
    const keys = rising ? palette.morning : palette.evening;
    let i = 0;
    while (i < keys.length - 2 && elev > keys[i + 1].elev) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const t = Math.max(0, Math.min(1, (elev - a.elev) / (b.elev - a.elev)));
    for (const f of COLOR_FIELDS) {
        const la = a.lab[f];
        const lb = b.lab[f];
        tmpLab[0] = la[0] + (lb[0] - la[0]) * t;
        tmpLab[1] = la[1] + (lb[1] - la[1]) * t;
        tmpLab[2] = la[2] + (lb[2] - la[2]) * t;
        oklabToRgb(tmpLab, out[f]);
    }
    for (const f of NUMBER_FIELDS) out[f] = a.num[f] + (b.num[f] - a.num[f]) * t;
    return out;
}
