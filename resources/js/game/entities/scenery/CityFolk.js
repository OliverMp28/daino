// Capa `cityFolk` del escenario (T12.3): el tren por el viaducto. Cuándo pasa, en
// cityPlan.js. Se carga bajo demanda.

import { CITY_CAST } from './cityPlan.js';
import { wanderersLayer } from './Wanderers.js';

export const createCityFolkLayer = wanderersLayer(CITY_CAST);
