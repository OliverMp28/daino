// Capa `dinosaurs` del escenario (T12.5): los que viven en el valle, y los que esperan a
// Daino al otro lado de la noche. Quién hace qué y cuándo, en valleyPlan.js
// (VALLEY_CAST). Se carga bajo demanda.

import { FIRST_SONG_CAST, VALLEY_CAST } from './valleyPlan.js';
import { wanderersLayer } from './Wanderers.js';

const CASTS = { valley: wanderersLayer(VALLEY_CAST), firstSong: wanderersLayer(FIRST_SONG_CAST) };

/** @param {{ id: string, params?: { cast?: keyof typeof CASTS } }} def */
export const createDinosaurLayer = (def, view) => CASTS[def.params?.cast ?? 'valley'](def, view);
createDinosaurLayer.prepare = (def) => CASTS[def.params?.cast ?? 'valley'].prepare?.(def);
