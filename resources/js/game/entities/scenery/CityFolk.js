// Capas `cityFolk` y `airship` del escenario (T12.3): por el viaducto, el tren y el
// esqueleto que ha salido del museo; sobre los tejados, el dirigible. Quién y cuándo, en
// cityPlan.js. Se cargan bajo demanda.

import { AIRSHIP_CAST, CITY_CAST } from './cityPlan.js';
import { wanderersLayer } from './Wanderers.js';

export const createCityFolkLayer = wanderersLayer(CITY_CAST);
export const createAirshipLayer = wanderersLayer(AIRSHIP_CAST);
