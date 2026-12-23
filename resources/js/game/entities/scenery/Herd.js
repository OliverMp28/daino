// Capa `herd` del escenario (T12.2): la manada de mamuts que cruza la Era glacial por la
// orilla del horizonte, en la dirección del Dino, y la cría que se queda atrás. Quién
// hace qué y cuándo, en glacierPlan.js (ICE_HERD). Se carga bajo demanda.

import { ICE_HERD } from './glacierPlan.js';
import { wanderersLayer } from './Wanderers.js';

export const createHerdLayer = wanderersLayer(ICE_HERD);
