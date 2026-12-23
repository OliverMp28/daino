// Capa `dinosaurs` del escenario (T12.5): los que viven en el valle, y los que esperan a
// Daino al otro lado de la noche. Quién hace qué y cuándo, en valleyPlan.js
// (VALLEY_CAST). Se carga bajo demanda.

import { VALLEY_CAST } from './valleyPlan.js';
import { wanderersLayer } from './Wanderers.js';

export const createDinosaurLayer = wanderersLayer(VALLEY_CAST);
