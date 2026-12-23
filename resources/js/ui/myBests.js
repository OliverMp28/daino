// Las marcas de quien juega ahora en este navegador (T09.2): una sola instancia para el
// catálogo, la partida y el seguimiento de lo publicado.

import { getUser } from '../api/client.js';
import { createLocalBests } from '../storage/localBests.js';

export const myBests = createLocalBests({ who: () => getUser()?.vout_id ?? null });
