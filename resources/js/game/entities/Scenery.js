// Scenery — el mundo alrededor del gameplay. Vive en su propia capa entre el
// shader de fondo (el cielo) y el gameLayer, y está SIEMPRE visible (menú y
// partida): el menú scrollea suave a SCENERY.menuSpeed y la partida a gameSpeed,
// así el mundo "arranca" al empezar a jugar en vez de aparecer.
//
// Desde el T01 es un COMPOSITOR: las capas (cordilleras, nubes,
// suelo…) las declara la escena (scenes/registry.js) y cada `type` tiene su
// implementación (entities/scenery/). La hora del cielo las tiñe (`light`).
// Desde el T02 cada nivel trae su escena: las capas que no van en el bundle se
// cargan antes de montarla (engine.loadScene).
//
// Sin física, sin audio, sin timeline: recibe (dt, worldSpeed) del tick del
// engine y el estado del cielo cuando cambia. Además monta el dino ambiente del
// menú, que no es parte de ninguna escena.

import { Container, Sprite } from 'pixi.js';
import { GROUND_OFFSET_PX, DINO_X, DINO_SIZE } from '../config.js';
import { artTexture, getTexture, normalizeSkinId, PIXEL_SCALE } from '../assets/pixelart.js';
import { kinRows, outlinedRows } from '../assets/kin.js';
import { layerFactory } from './scenery/index.js';

/** Las zetas de quien duerme, en unidades de mundo desde su centro y desde el suelo. */
const SNORE = Object.freeze({ count: 3, lifeS: 3.6, x: 44, y: 40, drift: 34, rise: 76 });

/** Periodo fijo del trote del dino ambiente del menú (no depende del BPM). */
const AMBIENT_RUN_PERIOD_S = 0.3;
/** Quién va a su lado en el menú (T21.4), y a cuánto de él: uno detrás y los demás delante. */
const COMPANY = Object.freeze([{ who: 'prehistory', dx: -74 }, { who: 'ice', dx: 74 }, { who: 'pirate', dx: 146 }, { who: 'city', dx: 218 }]);

/**
 * @param {{ width: number, height: number }} viewport  Vista en unidades de mundo.
 * @param {import('../scenes/registry.js').SceneDef} scene
 * @param {{ still?: boolean }} [opts]  `still`: prefers-reduced-motion. Sin shader
 *   no hay sol, luna ni estrellas, y las capas tampoco pintan su reflejo.
 */
export function createScenery(viewport, scene, opts = {}) {
    const still = opts.still === true;
    const container = new Container({ label: 'scenery' });

    let W = viewport.width;
    let H = viewport.height;
    let groundY = H - GROUND_OFFSET_PX;

    /** Capas montadas (la forma de cada una: entities/scenery/index.js). */
    let layers = [];
    /** Las mismas por su id: una capa puede apoyarse en otra (las barras del espectro, en su silueta). */
    const byId = new Map();
    const find = (id) => byId.get(id) ?? null;
    /** Elementos apagados desde el panel dev: sobreviven a un cambio de escena. */
    const hidden = new Set();
    let lastState = null;
    /** Cuánto falta para una hora del cielo, si se sabe (T12.10). */
    let forecast = null;
    /** Horizonte del cielo de la escena sobre el suelo (T02.2): lo usan el mar, las islas y el faro. */
    let horizonRise = 0;
    /** Cuánto tiembla el fondo (T12.9: el golpe de la Gran Roca). El suelo por el que se corre, nunca. */
    let shaken = 0;
    /** Presupuesto de render para la lluvia y la nieve (T02.3), y si hay relámpagos. */
    let detail = 1;
    let flashes = true;
    /** Cómo iban quienes han llegado antes a donde se juega (T21.4). */
    let arrivals = [];

    // ---------- Dino ambiente (solo menú) ----------
    // Corre en el MISMO sitio donde la GameSession montará el Dino real: la
    // transición menú→partida se siente continua. AppController lo muestra u
    // oculta según el estado; su color y su ropa los empuja la UI («Tu Dino»).
    const ambientDino = new Sprite(getTexture('dinoRunA'));
    ambientDino.anchor.set(0.5, 1);
    ambientDino.scale.set(PIXEL_SCALE);
    let ambientLook = { skin: 'classic', outfit: null };
    let ambientFrame = 0;
    let ambientT = 0;
    /** Cansado de esperar (T18): 'sit', 'sleep' o null, y lo que sale de quien duerme. */
    let ambientRest = null;
    const snores = Array.from({ length: SNORE.count }, () => {
        const s = new Sprite(getTexture('snore'));
        s.anchor.set(0.5);
        s.alpha = 0;
        return s;
    });
    /** Los cuatro, a su lado en el menú (T21.4): quien llega al final ya no corre solo. */
    let company = [];
    container.addChild(ambientDino, ...snores);

    function paintAmbientDino() {
        const pose = ambientRest === 'sleep' ? 'dinoDuckSleep' : ambientRest === 'sit' ? 'dinoSit' : ambientFrame === 0 ? 'dinoRunA' : 'dinoRunB';
        ambientDino.texture = getTexture(pose, ambientLook.skin, ambientLook.outfit);
    }

    /** Las zetas: salen de una en una, suben y se van. */
    function tickSnores(dt) {
        ambientT += dt;
        snores.forEach((s, i) => {
            const k = still ? (i + 1) / (SNORE.count + 1) : ((ambientT / SNORE.lifeS + i / SNORE.count) % 1);
            s.position.set(Math.round(ambientDino.x + SNORE.x + SNORE.drift * k + 6 * Math.sin(k * 9)), Math.round(groundY - SNORE.y - SNORE.rise * k));
            s.scale.set(k < 0.4 ? 2 : k < 0.75 ? 3 : 4);
            s.alpha = Math.min(1, k * 6) * Math.min(1, (1 - k) * 3) * 0.9;
        });
    }

    function layoutAmbientDino() {
        ambientDino.position.set(DINO_X + DINO_SIZE.w / 2, groundY);
        company.forEach(({ sprite, dx }) => sprite.position.set(ambientDino.x + dx, groundY));
    }

    /** Cada uno a su paso; si Daino se sienta o se duerme, ellos también. */
    function paintCompany() {
        const pose = ambientRest === 'sleep' ? 'dinoDuckSleep' : ambientRest === 'sit' ? 'dinoSit' : null;
        company.forEach(({ sprite, who }, i) => {
            const name = pose ?? ((ambientFrame + i) % 2 === 0 ? 'dinoRunA' : 'dinoRunB');
            sprite.texture = artTexture(`company:${who}:${name}`, outlinedRows(kinRows(who, name)));
            sprite.visible = ambientDino.visible;
        });
    }

    /**
     * Monta las capas de una escena (de atrás adelante, bajo el dino ambiente).
     * Sus tipos de capa tienen que estar cargados (engine.loadScene).
     */
    function build(sceneDef) {
        for (const l of layers) l.dispose();
        shaken = 0;
        byId.clear();
        horizonRise = sceneDef.horizonRise ?? 0;
        layers = sceneDef.layers.map((def) => {
            const create = layerFactory(def.type);
            if (!create) throw new Error(`Scenery: la capa "${def.type}" de la escena "${sceneDef.id}" no está cargada`);
            const layer = create(def, { width: W, height: H, groundY, horizonRise, still, find });
            byId.set(def.id, layer);
            return layer;
        });
        layers.forEach((l, i) => container.addChildAt(l.container, i));
        for (const id of hidden) for (const l of layers) l.setVisible(id, false);
        for (const l of layers) {
            l.setDetail?.(detail);
            l.setFlashes?.(flashes);
            l.setForecast?.(forecast);
            l.setArrivals?.(arrivals);
        }
        if (lastState) for (const l of layers) l.light(lastState);
    }

    build(scene);
    layoutAmbientDino();

    return {
        container,

        tick(dt, worldSpeed) {
            let shake = 0;
            for (let i = 0; i < layers.length; i++) {
                layers[i].tick(dt, worldSpeed);
                shake = Math.max(shake, layers[i].quake?.() ?? 0);
            }
            if (shake !== shaken) {
                for (const l of layers) if (l.container !== byId.get('ground')?.container) l.container.y += shake - shaken;
                shaken = shake;
            }

            // Dino ambiente: trote a periodo fijo mientras esté visible.
            if (ambientDino.visible && ambientRest === 'sleep') tickSnores(dt);
            else if (ambientDino.visible && ambientRest === null) {
                ambientT += dt;
                if (ambientT >= AMBIENT_RUN_PERIOD_S) {
                    ambientT -= AMBIENT_RUN_PERIOD_S;
                    ambientFrame = 1 - ambientFrame;
                    paintAmbientDino();
                    paintCompany();
                }
            }
        },

        resize(width, height) {
            W = width;
            H = height;
            groundY = H - GROUND_OFFSET_PX;
            for (const l of layers) l.resize(W, H, groundY);
            // Lo que se rehace a otro ancho nace sin luz, y con el juego quieto (en pausa, tras un
            // choque) nadie se la da hasta seguir: la ciudad salía blanca en pleno atardecer.
            if (lastState !== null) for (const l of layers) l.light(lastState);
            layoutAmbientDino();
        },

        /**
         * La hora del cielo tiñe cada capa (scenes/skyModel.js).
         * @param {ReturnType<import('../scenes/skyModel.js').createSkyState>} state
         */
        light(state) {
            lastState = state;
            for (let i = 0; i < layers.length; i++) layers[i].light(state);
        },

        /** Cuántos segundos faltan para una hora del cielo (null, no se sabe): lo dice el plan de la canción. */
        setForecast(until) {
            if (until === forecast) return;
            forecast = until;
            for (const l of layers) l.setForecast?.(until);
        },

        /** Suelta sus capas (la otra era de una grieta, al cambiar de nivel). */
        dispose() {
            for (const l of layers) l.dispose();
            layers = [];
            byId.clear();
            container.destroy({ children: true });
        },

        /** Cambia de escena: otras capas, mismo dino ambiente. */
        setScene(sceneDef) {
            build(sceneDef);
        },

        /**
         * Presupuesto de render (RenderProfile.particleRatio, T02.3): cuánta lluvia
         * y nieve. El tier bajo pinta menos gotas.
         * @param {number} ratio  [0,1]
         */
        setDetail(ratio) {
            detail = ratio;
            for (const l of layers) l.setDetail?.(ratio);
        },

        /** Destellos del escenario (los relámpagos) sí/no: "Reducir efectos visuales". */
        setFlashes(on) {
            flashes = on;
            for (const l of layers) l.setFlashes?.(on);
        },

        /** Enciende o apaga un elemento del escenario por su id (panel dev). */
        setElementVisible(id, on) {
            if (on) hidden.delete(id);
            else hidden.add(id);
            for (const l of layers) l.setVisible(id, on);
        },

        /** Muestra/oculta el dino ambiente (AppController: visible solo en MENU). */
        setAmbientDinoVisible(visible) {
            ambientDino.visible = visible;
            if (visible) paintAmbientDino();
            paintCompany();
            for (const s of snores) s.visible = visible;
        },

        /** Cómo descansa (T18): 'sit', 'sleep' o null, corriendo. */
        setAmbientRest(rest) {
            ambientRest = rest;
            ambientT = 0;
            for (const s of snores) s.alpha = 0;
            paintAmbientDino();
            paintCompany();
        },

        /** Que los cuatro corran con él en el menú (T21.4). */
        setCompany(on) {
            if (on === company.length > 0) return;
            for (const { sprite } of company) sprite.destroy();
            company = on ? COMPANY.map(({ who, dx }) => {
                const sprite = new Sprite();
                sprite.anchor.set(0.5, 1);
                sprite.scale.set(PIXEL_SCALE);
                container.addChildAt(sprite, container.getChildIndex(ambientDino));
                return { sprite, who, dx };
            }) : [];
            layoutAmbientDino();
            paintCompany();
        },

        /**
         * Cambia el color y la ropa del dino ambiente en vivo.
         * @param {{ skin: string, outfit: string | null }} look
         */
        setAmbientDinoLook({ skin, outfit }) {
            ambientLook = { skin: normalizeSkinId(skin), outfit };
            paintAmbientDino();
        },

        /** Lo que saldrá a mitad de canción: se pinta una vez al empezar el intento (systems/prewarm.js). */
        prewarm() {
            return layers.flatMap((l) => l.prewarm?.() ?? []);
        },

        /** El fondo contesta a la racha (T15.3). @param {number} level  El de la racha. */
        answer(level) {
            for (let i = 0; i < layers.length; i++) layers[i].answer?.(level);
        },

        /** Va a haber una llamada de lejos (T18): entra quien la hace (scenery/Kin.js). */
        call(who) {
            for (const l of layers) l.call?.(who);
        },
        /** Quienes han llegado antes hasta aquí (T21.4). */
        setArrivals(looks) {
            arrivals = looks;
            for (const l of layers) l.setArrivals?.(looks);
        },
        /** Nada alto delante de lo que se cuenta (scenery/Landscape.js). */
        clearView() {
            for (const l of layers) l.clearView?.();
        },
        /** Un intento empieza habiendo encontrado ya a estos (T21.4, la práctica). @param {ReadonlyArray<string>} who */
        setMet(who) {
            for (const l of layers) l.setMet?.(who);
        },
        /** De dónde salen sus luces, en unidades de mundo; null si no se ve a nadie. */
        callSpot() {
            for (const l of layers) if (l.callSpot !== undefined) return l.callSpot();
            return null;
        },
        /** Se le ha contestado, o se le ha dejado pasar. `stays`: da su luz y se queda (T21.5). */
        endCall(heard, stays) {
            for (const l of layers) l.endCall?.(heard, stays);
        },
        /** Sin velo que lo ponga gris (movimiento reducido), cada capa se apaga por su cuenta. */
        setAshen(on) {
            for (const l of layers) l.setAshen?.(on);
        },
        /** Quienes corren al lado de Daino al final (T21.5, scenery/Pack.js), o null. */
        get pack() {
            return layers.find((l) => l.pack !== undefined)?.pack ?? null;
        },
        /** Y los de la otra orilla (T21.6, scenery/Crowd.js), o null. */
        get crowd() {
            return layers.find((l) => l.crowd !== undefined)?.crowd ?? null;
        },
        /** Otro intento, u otra era: aquí no ha llamado nadie. */
        clearCall() {
            for (const l of layers) l.clearCall?.();
        },

        /**
         * (efectos, T03.1) El fotograma de los efectos para las capas que pintan
         * alguno: el pulso del suelo, el espectro en la silueta o en el mar. Cada
         * capa lee el nivel de SU efecto (lo decide el director, fx/director.js).
         * @param {{ levels: Record<string, number>, colors: { warm: number[], cool: number[] }, signals: import('../fx/signals.js').FxSignals, spectrum: ReturnType<import('../fx/spectrum.js').createSpectrum> }} fx
         */
        setFx(fx) {
            for (let i = 0; i < layers.length; i++) layers[i].setFx?.(fx);
        },
    };
}
