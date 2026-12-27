// Tipos de capa del escenario (T01): el `type` de cada capa de una escena
// (scenes/registry.js) elige aquí su implementación. Una capa nueva es un módulo
// con la misma forma y una entrada en este mapa:
//
//   create(def, { width, height, groundY, horizonRise, still, find }) → {
//       container,                        Pixi, en unidades de mundo
//       tick(dt, worldSpeed),             scroll y animación propia
//       resize(width, height, groundY),
//       light(skyState),                  color de la hora y arco (scenes/skyModel.js)
//       setVisible(elementId, on),        interruptores del panel dev
//       setFx?(fx),                       efectos (T03.1): niveles, colores, señales
//                                         y espectro del fotograma (solo si pinta alguno)
//       heightAt?(x), heightRange?(),     su silueta (si otra capa se apoya en ella)
//       answer?(level),                   contesta a la racha de quien juega (T15.3)
//       call?(who?), callSpot?(),         quien llama a Daino (T18.7, Kin.js)…
//       endCall?(heard), clearCall?(),    …si se le ha contestado, y otro intento
//       setArrivals?(looks),              quienes han llegado antes hasta aquí (T21.4, Pack.js)
//       pack?,                            quienes corren a su lado al final (T21.5): lo dirige game/Finale.js
//       crowd?,                           y quienes corren por la otra orilla (T21.6, Crowd.js)
//       quake?(),                         cuánto hace temblar al fondo, en unidades (T12.9)
//       prewarm?(),                       nodos que saldrán a mitad de canción (systems/prewarm.js)
//       setDetail?(ratio),                presupuesto de render: lluvia y nieve
//       setFlashes?(on),                  "Reducir efectos visuales": relámpagos
//       dispose(),
//   }
//
// `find(id)` da otra capa de la misma escena (las barras del espectro nacen de
// la silueta de su anfitriona).
//
// Y su entrada en scenes/backdrops.js: qué pone detrás del juego, para el
// guardián de legibilidad.
//
// Carga bajo demanda (T02.1): las capas de la escena de siempre van en el bundle
// (`LAYER_TYPES`); las de las escenas nuevas (`LAZY_LAYER_TYPES`) se descargan al
// preparar un nivel que las usa, con el `import()` literal que Vite parte en su
// propio chunk. Así cada escena nueva no engorda la carga del juego.

import { createCloudLayer } from './Clouds.js';
import { createFlockLayer } from './Flock.js';
import { createGroundLayer } from './Ground.js';
import { createRidgeLayer } from './Ridge.js';
import { createSpectrumLayer } from './SilhouetteSpectrum.js';

export const LAYER_TYPES = Object.freeze({
    ridge: createRidgeLayer,
    clouds: createCloudLayer,
    flock: createFlockLayer,
    ground: createGroundLayer,
    spectrum: createSpectrumLayer,
});

export const LAZY_LAYER_TYPES = Object.freeze({
    sea: () => import('./Sea.js').then((m) => m.createSeaLayer),
    lighthouse: () => import('./Lighthouse.js').then((m) => m.createLighthouseLayer),
    rain: () => import('./Rain.js').then((m) => m.createRainLayer),
    snow: () => import('./Snow.js').then((m) => m.createSnowLayer),
    lightning: () => import('./Lightning.js').then((m) => m.createLightningLayer),
    skyline: () => import('./Skyline.js').then((m) => m.createSkylineLayer),
    storyShip: () => import('./StoryShip.js').then((m) => m.createStoryShipLayer),
    storyCliff: () => import('./StoryCliff.js').then((m) => m.createStoryCliffLayer),
    glacier: () => import('./Glacier.js').then((m) => m.createGlacierLayer),
    herd: () => import('./Herd.js').then((m) => m.createHerdLayer),
    kin: () => import('./Kin.js').then((m) => m.createKinLayer),
    valley: () => import('./Valley.js').then((m) => m.createValleyLayer),
    dinosaurs: () => import('./Dinosaurs.js').then((m) => m.createDinosaurLayer),
    rock: () => import('./Rock.js').then((m) => m.createRockLayer),
    crew: () => import('./Crew.js').then((m) => m.createCrewLayer),
    hush: () => import('./Hush.js').then((m) => m.createHushLayer),
    pack: () => import('./Pack.js').then((m) => m.createPackLayer),
    crowd: () => import('./Crowd.js').then((m) => m.createCrowdLayer),
    cove: () => import('./Cove.js').then((m) => m.createCoveLayer),
    fleet: () => import('./SeaFolk.js').then((m) => m.createFleetLayer),
    seaLife: () => import('./SeaFolk.js').then((m) => m.createSeaLifeLayer),
    city: () => import('./City.js').then((m) => m.createCityLayer),
    cityFolk: () => import('./CityFolk.js').then((m) => m.createCityFolkLayer),
    titan: () => import('./Titan.js').then((m) => m.createTitanLayer),
    fireworks: () => import('./Fireworks.js').then((m) => m.createFireworksLayer),
});

/** Implementaciones disponibles ya (las del bundle y las que se han cargado). */
const ready = new Map(Object.entries(LAYER_TYPES));
/** Cargas en curso, para no pedir dos veces el mismo chunk. */
const loading = new Map();

/** Implementación de un tipo de capa, o null si aún no se ha cargado. */
export function layerFactory(type) {
    return ready.get(type) ?? null;
}

/** Si todas las capas de una escena se pueden montar ya. */
export function layerTypesReady(scene) {
    return scene.layers.every((l) => ready.has(l.type));
}

/**
 * Carga las capas que le falten a una escena y deja dibujado el arte de las que lo
 * hacen por adelantado (`prepare`, prepare.js). Idempotente; rechaza si un tipo no
 * existe o su chunk no llega (sin red, por ejemplo).
 *
 * @param {import('../../scenes/registry.js').SceneDef} scene
 */
export async function loadLayerTypes(scene) {
    await Promise.all(scene.layers.map((l) => {
        if (ready.has(l.type)) return undefined;
        const load = LAZY_LAYER_TYPES[l.type];
        if (load === undefined) return Promise.reject(new Error(`escenario: tipo de capa desconocido "${l.type}" (escena "${scene.id}")`));
        if (!loading.has(l.type)) {
            loading.set(l.type, load()
                .then((create) => { ready.set(l.type, create); })
                .finally(() => { loading.delete(l.type); }));
        }
        return loading.get(l.type);
    }));
    // De una en una: cada una suelta el hilo cuando le toca.
    for (const l of scene.layers) await ready.get(l.type).prepare?.(l);
}
