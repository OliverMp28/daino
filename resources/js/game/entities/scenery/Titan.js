// Capa `titan` del escenario (T12.3): el que duerme en la Tormenta. Qué hace y cuándo, en
// titanPlan.js. Se carga bajo demanda.

import { TITAN_CAST } from './titanPlan.js';
import { wanderersLayer } from './Wanderers.js';

export const createTitanLayer = wanderersLayer(TITAN_CAST);
