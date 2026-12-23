// Capas `cityFolk` y `balloon` del escenario (T12.3): el tren por el viaducto y, sobre los
// tejados, el globo con forma de Daino. Quién y cuándo, en cityPlan.js. Se cargan bajo demanda.

import { BALLOON_CAST, CITY_CAST } from './cityPlan.js';
import { wanderersLayer } from './Wanderers.js';

export const createCityFolkLayer = wanderersLayer(CITY_CAST);
export const createBalloonLayer = wanderersLayer(BALLOON_CAST);
