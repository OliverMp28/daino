// Cómo va el Dino de quien juega ahora (T14): su color, su ropa y los fósiles con los
// que la ha conseguido. Lo preguntan aquí el menú, la partida, la carga y los paneles:
// así va igual en todas partes.
//
// La ropa se comprueba cada vez que se mira y no al elegirla: una prenda guardada en este
// navegador puede ser de otra persona, y la de temporada depende del día.

import { getUser, init as whenIdentityKnown, isAuthenticated, isIdentityKnown, onAuthChange, request as apiRequest } from '../api/client.js';
import { createLocalFossils } from '../storage/localFossils.js';
import { resolveOutfit } from '../game/assets/outfits.js';
import { normalizeSkinId } from '../game/assets/pixelart.js';
import { getOutfit, getSkin } from './settings.js';

/** Ha cambiado el color, la ropa o los fósiles de quien juega. */
export const DINO_EVENT = 'daino:dinochange';

const announce = () => window.dispatchEvent(new CustomEvent(DINO_EVENT));

export const myFossils = createLocalFossils({ who: () => getUser()?.vout_id ?? null, onChange: announce });

/** @returns {{ skin: string, outfit: string | null }} */
export function myDinoLook() {
    return {
        skin: normalizeSkinId(getSkin()),
        outfit: resolveOutfit(getOutfit(), { date: new Date(), fossils: myFossils.total() }),
    };
}

/**
 * Llama a `paint` ahora y cada vez que cambie. Al saberse quién juega se piden sus
 * fósiles; si no llegan, quedan los de este navegador.
 *
 * @param {(look: ReturnType<typeof myDinoLook>) => void} paint
 */
export function followMyDino(paint) {
    const refresh = () => paint(myDinoLook());
    refresh();
    window.addEventListener(DINO_EVENT, refresh);
    void whenIdentityKnown().then(loadMine);
    onAuthChange(({ kind }) => {
        // La primera identidad ya la espera la línea de arriba.
        if (isIdentityKnown() && kind !== 'token-refreshed') void loadMine();
    });
}

async function loadMine() {
    announce();
    if (!isAuthenticated()) return;
    const who = getUser()?.vout_id;
    const res = await apiRequest('GET', '/api/fossils');
    if (res.ok && getUser()?.vout_id === who) myFossils.merge(res.data?.levels);
}
