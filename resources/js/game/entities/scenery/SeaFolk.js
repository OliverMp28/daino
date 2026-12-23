// Capas `fleet` y `seaLife` del escenario (T12.3, T12.4): los barcos del horizonte —el
// galeón que se va con el sol y el errante que sale del agua con la noche— y lo que vive
// en el mar: la ballena, las orcas y las gaviotas. Quién hace qué y cuándo, en
// piratePlan.js. Se cargan bajo demanda.

import { COAST_SEA_LIFE, FLEET_CAST, ONE_DAY_SEA_LIFE } from './piratePlan.js';
import { wanderersLayer } from './Wanderers.js';

export const createFleetLayer = wanderersLayer(FLEET_CAST);

const SEA_LIFE = Object.freeze({ coast: wanderersLayer(COAST_SEA_LIFE), oneDay: wanderersLayer(ONE_DAY_SEA_LIFE) });

/** @param {{ id: string, params: { cast: keyof typeof SEA_LIFE } }} def */
export const createSeaLifeLayer = (def, view) => SEA_LIFE[def.params.cast](def, view);
