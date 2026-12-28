// Girar el móvil con la partida quieta (28 dic 2026): dentro de Vout el iframe ocupa casi toda
// la ventana y cambia de forma al girar, sin recargar. En pausa nadie recolocaba lo que se
// juega y el Dino se quedaba fuera de la pantalla durante la cuenta atrás.

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWorldView } from '../../resources/js/game/systems/worldView.js';

globalThis.document ??= { querySelector: () => null, addEventListener() {} };
globalThis.window ??= { addEventListener() {} };
globalThis.matchMedia ??= () => ({ matches: false });
const { GameSession } = await import('../../resources/js/game/GameSession.js');

const LYING = computeWorldView({ width: 676, height: 360, dpr: 2 });
const STANDING = computeWorldView({ width: 390, height: 607, dpr: 2 });

/** Lo justo de una partida: dónde está el suelo y las capas que cuelgan de él. */
function run(state = {}) {
    const layer = () => ({ position: { x: 0, y: 0 } });
    const s = Object.create(GameSession.prototype);
    Object.assign(s, {
        now: LYING, _isRunning: true, _isPaused: false, _dying: false, _groundShift: 0,
        _groundY: LYING.groundY, _layers: { gameLayer: layer(), burstLayer: layer() }, dino: { y: LYING.groundY - 84 }, ...state,
    });
    s._view = () => s.now;
    s.turn = (view) => { s.now = view; s._refit(); };
    s.feet = () => s.dino.y + 84 + s._layers.gameLayer.position.y;
    return s;
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test('quieta (en pausa, chocando o terminada), los pies siguen en el suelo al girar', () => {
    for (const state of [{ _isPaused: true }, { _dying: true }, { _isRunning: false, _ended: true }]) {
        const s = run(state);
        s.turn(STANDING);
        near(s.feet(), STANDING.groundY);
        near(s._layers.burstLayer.position.y, s._layers.gameLayer.position.y);
        s.turn(LYING);
        near(s.feet(), LYING.groundY);
    }
});

test('al reanudar, el Dino se queda donde se le veía y la capa vuelve a su sitio', () => {
    const s = run({ _isPaused: true });
    s.turn(STANDING);
    s._isPaused = false;
    s._followGround(s._view().groundY);
    near(s._layers.gameLayer.position.y, 0);
    near(s.feet(), STANDING.groundY);
});

test('jugando, el suelo se sigue en el fotograma y la altura del salto no cambia', () => {
    const s = run();
    s.dino.y -= 100;
    s.turn(STANDING);
    near(s._layers.gameLayer.position.y, 0);
    s._followGround(s._view().groundY);
    near(STANDING.groundY - s.feet(), 100);
});
