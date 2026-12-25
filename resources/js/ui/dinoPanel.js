// «Tu Dino» (T14.2): su color y su ropa, y los fósiles con los que se consigue.
//
// Arriba, el Dino trotando tal como va a jugar; debajo, lo que se le puede cambiar. Lo que
// aún no se tiene se enseña en silueta con los fósiles que pide: se ve qué hay por
// conseguir sin tener que explicarlo. Cambiar algo se ve al momento, aquí y en el menú. Al
// final, las llamadas a las que ha contestado (T18, callStrip.js).

import { DINO_SKINS } from '../game/assets/pixelart.js';
import { NO_OUTFIT, OUTFITS, nextOutfit, outfitUnlocked } from '../game/assets/outfits.js';
import { createCallStrip } from './callStrip.js';
import { el, segmented } from './kit.js';
import { createModal } from './modals.js';
import { DINO_EVENT, myDinoLook, myFinds, myFossils } from './myDino.js';
import { runningDinoEl, silhouetteEl, spriteEl } from './pixel/sprite.js';
import { pixelText } from './pixel/text.js';
import { setOutfit, setSkin } from './settings.js';

/** «1 fósil», «3 fósiles». */
export const fossilsText = (n) => `${n} ${n === 1 ? 'fósil' : 'fósiles'}`;

export function openDinoModal() {
    const body = el('div', 'daino-settings daino-dressing');
    const stage = el('div', 'daino-dressing__stage');
    const fossils = el('div', 'daino-dressing__fossils');
    const colour = el('section', 'daino-field');
    const clothes = el('section', 'daino-field');
    const calls = createCallStrip(myFinds);
    let heard = myFinds.all().length;
    body.append(stage, fossils, colour, clothes, calls.node);

    const paintStage = () => {
        const { skin, outfit } = myDinoLook();
        stage.replaceChildren(runningDinoEl({ skin, outfit, className: 'daino-dressing__dino' }), el('span', 'daino-dressing__ground'));
    };

    const paintFossils = () => {
        const total = myFossils.total();
        const next = nextOutfit(total);
        fossils.replaceChildren(
            spriteEl('fossil0', { className: 'daino-dressing__fossil' }),
            pixelText(fossilsText(total), { className: 'daino-dressing__count' }),
            el('p', 'daino-field__hint', next === null
                ? 'Ya tienes toda la ropa.'
                : `Hay tres en cada nivel. Te ${next.missing === 1 ? 'falta' : 'faltan'} ${next.missing} para la siguiente prenda: ${OUTFITS[next.id].label.toLowerCase()}.`),
        );
    };

    const paintColour = () => {
        colour.replaceChildren(pixelText('Color', { className: 'daino-field__label' }), segmented({
            label: 'Color',
            options: Object.entries(DINO_SKINS).map(([id, def]) => ({
                value: id, label: def.label, className: 'daino-skin', node: spriteEl('dinoRunA', { skin: id }),
            })),
            value: myDinoLook().skin,
            onChange: setSkin,
        }));
    };

    const paintClothes = () => {
        const total = myFossils.total();
        const { skin, outfit } = myDinoLook();
        clothes.replaceChildren(pixelText('Ropa', { className: 'daino-field__label' }), segmented({
            label: 'Ropa',
            options: [
                { value: NO_OUTFIT, label: 'Sin nada', className: 'daino-skin', node: spriteEl('dinoRunA', { skin }) },
                ...Object.entries(OUTFITS).map(([id, def]) => {
                    const mine = outfitUnlocked(id, total);
                    return {
                        value: id,
                        label: mine ? def.label : fossilsText(def.needs),
                        title: mine ? undefined : `${def.label}: con ${fossilsText(def.needs)}`,
                        disabled: !mine,
                        className: 'daino-skin',
                        node: mine ? spriteEl('dinoRunA', { skin, outfit: id }) : silhouetteEl('dinoRunA', { outfit: id }),
                    };
                }),
            ],
            value: outfit ?? NO_OUTFIT,
            onChange: setOutfit,
        }));
    };

    paintStage();
    paintFossils();
    paintColour();
    paintClothes();

    // El color cambia los dibujos de la ropa; la ropa, solo el de arriba (rehacer su fila
    // le quitaría el foco a quien la recorre con el teclado).
    let shown = `${myDinoLook().skin}/${myFossils.total()}`;
    const refresh = () => {
        paintStage();
        if (myFinds.all().length !== heard) {
            heard = myFinds.all().length;
            calls.refresh();
        }
        const now = `${myDinoLook().skin}/${myFossils.total()}`;
        if (now === shown) return;
        shown = now;
        paintFossils();
        paintClothes();
    };
    window.addEventListener(DINO_EVENT, refresh);

    const dialog = createModal('dino', { title: 'Tu Dino', body });
    dialog.addEventListener('close', () => {
        window.removeEventListener(DINO_EVENT, refresh);
        calls.stop();
    }, { once: true });
    dialog.showModal();
}
