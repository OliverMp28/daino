// Capa `hush` del escenario (T21.4): el mundo se apaga. Un gris por encima del cielo y de todo
// el escenario, tanto como diga el arco de la escena (`state.arc.hush`). Lo que se juega va por
// delante y conserva su color.
//
// Coste: un rectángulo, y solo mientras hace falta.

import { Container, Sprite, Texture } from 'pixi.js';

const ASH = 0x2c2b38;
/** Con el mundo parado y sin velo (engine.holdWorld). */
const ASHEN = 0.72;

export function createHushLayer(def, view) {
    const container = new Container({ label: def.id });
    const veil = new Sprite(Texture.WHITE);
    veil.tint = ASH;
    veil.alpha = 0;
    container.addChild(veil);
    let hush = 0;
    let ashen = false;
    const paint = () => { veil.alpha = Math.max(hush, ashen ? ASHEN : 0); };
    const fit = (w, h) => {
        // Con margen: la escena tiembla con los golpes.
        veil.position.set(-40, -40);
        veil.setSize(w + 80, h + 80);
    };
    fit(view.width, view.height);

    return {
        container,
        tick() {},
        resize(width, height) {
            fit(width, height);
        },
        light(state) {
            hush = state.arc.hush;
            paint();
        },
        setAshen(on) {
            ashen = on;
            paint();
        },
        setVisible(id, on) {
            if (id === def.id) container.renderable = on;
        },
        prewarm: () => [veil],
        dispose() {
            container.destroy({ children: true });
        },
    };
}
