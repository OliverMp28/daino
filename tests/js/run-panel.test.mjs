// Panel de partida (reintentos, Sep 2026): qué se enseña al pausar y al
// terminar, qué hace cada tecla y cómo se cuentan los intentos. Sin DOM.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { RUN_ACTION, createAttemptCounter, keyAction, runPanelView } from '../../resources/js/ui/runPanelModel.js';

const SECTIONS = [
    { t: 0, level: 1 },
    { t: 60, level: 2 },
    { t: 150, level: 4, climax: true },
    { t: 185, level: 1 },
];

const base = {
    mode: 'results',
    kind: 'collision',
    percentage: 57,
    points: 12345,
    reachedSec: 123,
    durationSec: 215,
    attempt: 3,
    previousBest: null,
    title: "What's Up Danger",
    sections: SECTIONS,
};

test('al chocar: el porcentaje manda y REINTENTAR es la acción principal (Espacio), con Niveles (Esc) y Menú', () => {
    const v = runPanelView(base);
    assert.equal(v.tone, 'fail');
    assert.equal(v.heading, 'Llegaste al');
    assert.equal(v.percentLabel, '57 %');
    assert.deepEqual(v.primary, { action: RUN_ACTION.RETRY, label: 'Reintentar', key: 'Espacio' });
    assert.deepEqual(v.secondary.map((a) => [a.action, a.key]), [[RUN_ACTION.PRACTICE, 'P'], [RUN_ACTION.LEVELS, 'Esc'], [RUN_ACTION.MENU, null]]);
    assert.deepEqual(v.stats.map((s) => s.value), ['12.345', '2:03 / 3:35', '3']);
    assert.equal(v.offerAutoRetry, true);
    assert.equal(v.bar.fill, 0.57);
});

test('récord: solo si supera una marca que ya había; la primera partida no "bate" nada', () => {
    const first = runPanelView(base);
    assert.equal(first.newBest, false);
    assert.equal(first.bar.best, null);

    const better = runPanelView({ ...base, previousBest: { points: 9000, percentage: 42 } });
    assert.equal(better.newBest, true);
    assert.equal(better.tone, 'record');
    assert.equal(better.heading, '¡Nuevo récord!');
    assert.equal(better.note, 'Superas tu marca del 42 %.');
    assert.equal(better.bar.best, 0.42, 'la marca anterior sigue marcada en la barra');

    const worse = runPanelView({ ...base, previousBest: { points: 20000, percentage: 72 } });
    assert.equal(worse.newBest, false);
    assert.equal(worse.note, 'Tu mejor marca: 72 %.');
});

test('puntos: cuánto fue en el golpe, y superar los tuyos al repetir un nivel completado', () => {
    const stat = (v) => v.stats.find((s) => s.label === 'A ritmo')?.value;
    assert.equal(stat(runPanelView({ ...base, onBeat: { hits: 34, cleared: 70 } })), '34 de 70');
    assert.equal(stat(runPanelView({ ...base, onBeat: { hits: 0, cleared: 0 } })), undefined, 'caer en el primero no enseña un 0 de 0');
    assert.equal(stat(runPanelView({ ...base, practice: true, onBeat: { hits: 3, cleared: 7 } })), '3 de 7', 'en práctica no se puntúa, pero se aprende');

    const win = { ...base, kind: 'win', percentage: 100, previousBest: { points: 9000, percentage: 100 } };
    assert.equal(runPanelView({ ...win, points: 9500 }).note, 'Superas tus 9000 puntos.');
    assert.equal(runPanelView({ ...win, points: 8000 }).note, null);
});

test('notas: casi al final, en pleno clímax', () => {
    assert.equal(runPanelView({ ...base, percentage: 93, reachedSec: 200 }).note, '¡Te faltaba muy poco!');
    assert.equal(runPanelView({ ...base, percentage: 75, reachedSec: 160 }).note, 'Caíste en pleno clímax.');
    assert.equal(runPanelView({ ...base, percentage: 20, reachedSec: 40 }).note, null);
});

test('la costumbre de pulsar pronto o tarde se dice en el panel, si no hay nada más importante', () => {
    const fail = (o) => runPanelView({ ...base, previousBest: { points: 100, percentage: 80 }, percentage: 40, ...o }).note;
    assert.equal(fail({ habit: 'early' }), 'Sueles pulsar un poco pronto.');
    assert.equal(fail({ habit: 'late' }), 'Sueles pulsar un poco tarde.');
    assert.equal(fail({ habit: null }), 'Tu mejor marca: 80 %.');
    assert.equal(fail({ habit: 'late', percentage: 95, previousBest: null }), '¡Te faltaba muy poco!');
    assert.equal(fail({ habit: 'late', lesson: { label: 'Muro duro', text: 'x' } }), null, 'con lección, solo la lección');
});

test('victoria: "Otra vez" delante, sin interruptor de reintento automático', () => {
    const v = runPanelView({ ...base, kind: 'win', percentage: 100, reachedSec: 215, previousBest: { points: 1, percentage: 80 } });
    assert.equal(v.tone, 'win');
    assert.equal(v.heading, '¡Nivel superado!');
    assert.equal(v.primary.label, 'Otra vez');
    assert.equal(v.note, 'Primera vez que lo completas.');
    assert.equal(v.offerAutoRetry, false);
    assert.equal(runPanelView({ ...base, kind: 'win', percentage: 100, points: 900, previousBest: { points: 900, percentage: 100 } }).note, null, 'ni primera vez ni más puntos');
});

test('invitado del portal (VOUT_GUEST): se le dice dónde queda su marca cuando hay algo que guardar, no en cada caída', () => {
    const guest = { ...base, guest: true };
    assert.match(runPanelView(guest).signInHint, /Entra con tu cuenta de Vout/, 'la primera marca');
    assert.match(runPanelView({ ...guest, previousBest: { points: 1, percentage: 42 } }).signInHint, /solo en este navegador/, 'una mejor');
    assert.equal(runPanelView({ ...guest, previousBest: { points: 1, percentage: 72 } }).signInHint, null, 'peor que su marca');
    assert.notEqual(runPanelView({ ...guest, kind: 'win', percentage: 100, previousBest: { points: 1, percentage: 80 } }).signInHint, null, 'completarlo');
    assert.equal(runPanelView({ ...guest, kind: 'win', percentage: 100, previousBest: { points: 1, percentage: 100 } }).signInHint, null);
    assert.equal(runPanelView({ ...guest, mode: 'pause', kind: undefined }).signInHint, null, 'en la pausa, nada');
    assert.equal(runPanelView(base).signInHint, null, 'con cuenta, o fuera del portal, nada');
});

test('pausa: Reanudar delante (Esc) y Reintentar, Niveles y Menú detrás; sugiere girar el móvil en vertical', () => {
    const v = runPanelView({ ...base, mode: 'pause', kind: undefined, percentage: 40 });
    assert.equal(v.heading, 'Pausa');
    assert.deepEqual(v.primary, { action: RUN_ACTION.RESUME, label: 'Reanudar', key: 'Esc' });
    assert.deepEqual(v.secondary.map((a) => a.action), [RUN_ACTION.RETRY, RUN_ACTION.PRACTICE, RUN_ACTION.LEVELS, RUN_ACTION.MENU]);
    assert.equal(v.offerAutoRetry, false);
    assert.equal(v.newBest, false, 'pausar no es terminar');
    assert.match(runPanelView({ ...base, mode: 'pause', rotate: true }).note, /Gira el móvil/);
});

test('mapa de la barra: los tramos de la canción como fracciones, con el clímax marcado', () => {
    const { segments } = runPanelView(base).bar;
    assert.equal(segments.length, 4);
    assert.deepEqual(segments[2], { from: 150 / 215, to: 185 / 215, level: 4, climax: true });
    assert.equal(segments.at(-1).to, 1);
    assert.deepEqual(runPanelView({ ...base, durationSec: 0 }).bar.segments, []);
});

test('teclas: en resultados Espacio/Enter/↑/R reintentan y Esc va a Niveles; en pausa Esc reanuda', () => {
    assert.equal(keyAction('results', { key: ' ', code: 'Space' }), RUN_ACTION.RETRY);
    assert.equal(keyAction('results', { key: 'Enter', code: 'Enter' }), RUN_ACTION.RETRY);
    assert.equal(keyAction('results', { key: 'ArrowUp', code: 'ArrowUp' }), RUN_ACTION.RETRY);
    assert.equal(keyAction('results', { key: 'r', code: 'KeyR' }), RUN_ACTION.RETRY);
    assert.equal(keyAction('results', { key: 'Escape', code: 'Escape' }), RUN_ACTION.LEVELS);
    assert.equal(keyAction('pause', { key: 'Escape', code: 'Escape' }), RUN_ACTION.RESUME);
    assert.equal(keyAction('pause', { key: ' ', code: 'Space' }), null, 'en pausa Espacio no reanuda por sorpresa');
    assert.equal(keyAction('pause', { key: 'r', code: 'KeyR' }), RUN_ACTION.RETRY);
});

test('teclas: una tecla mantenida desde antes (repetición) no decide; con el foco en Menú, Enter pulsa Menú', () => {
    assert.equal(keyAction('results', { key: ' ', code: 'Space', repeat: true }), null);
    assert.equal(keyAction('results', { key: 'Enter', code: 'Enter' }, { focusedSecondary: true }), null);
    assert.equal(keyAction('results', { key: 'Tab', code: 'Tab' }), null);
});

test('Practicar está siempre: tras chocar pronto o tarde, al superarlo y en la pausa', () => {
    const v = runPanelView({ ...base });
    assert.equal(v.primary.action, RUN_ACTION.RETRY, 'la partida de verdad sigue siendo lo principal');
    assert.deepEqual(v.secondary.map((a) => [a.action, a.label, a.key]), [
        [RUN_ACTION.PRACTICE, 'Practicar', 'P'], [RUN_ACTION.LEVELS, 'Niveles', 'Esc'], [RUN_ACTION.MENU, 'Menú', null],
    ]);
    assert.equal(v.bar.checkpoint, null);

    const pause = runPanelView({ ...base, mode: 'pause', kind: undefined });
    assert.deepEqual(pause.secondary.map((a) => a.action), [RUN_ACTION.RETRY, RUN_ACTION.PRACTICE, RUN_ACTION.LEVELS, RUN_ACTION.MENU]);
    for (const run of [{ percentage: 1, reachedSec: 2 }, { kind: 'win', percentage: 100 }, { practice: true, checkpointSec: 0 }, { mode: 'pause', practice: true, checkpointSec: 0 }]) {
        const { secondary } = runPanelView({ ...base, ...run });
        assert.equal(secondary.filter((a) => a.action === RUN_ACTION.PRACTICE && a.key === 'P').length, 1, JSON.stringify(run));
    }
});

test('práctica: no presume de marca ni de puntos; repetir el tramo es lo principal y jugar de verdad está a mano', () => {
    const v = runPanelView({ ...base, practice: true, counts: false, checkpointSec: 100, percentage: 60, guest: true, previousBest: { points: 1, percentage: 42 } });
    assert.equal(v.newBest, false);
    assert.equal(v.signInHint, null);
    assert.equal(v.note, 'En práctica no se guarda la marca.');
    assert.deepEqual(v.primary, { action: RUN_ACTION.REPEAT, label: 'Repetir', key: 'Espacio' });
    assert.equal(v.bar.checkpoint, 100 / 215);
    assert.deepEqual(v.secondary.map((a) => [a.action, a.label]), [
        [RUN_ACTION.RETRY, 'Jugar entero'], [RUN_ACTION.PRACTICE, 'Otro tramo'], [RUN_ACTION.LEVELS, 'Niveles'], [RUN_ACTION.MENU, 'Menú'],
    ]);
    assert.deepEqual(v.stats.map((s) => s.label), ['Tiempo']);

    const done = runPanelView({ ...base, kind: 'win', practice: true, counts: false, checkpointSec: 190, percentage: 100 });
    assert.equal(done.heading, '¡Llegaste al final!');
    assert.deepEqual(done.primary, { action: RUN_ACTION.RETRY, label: 'Jugar entero', key: 'Espacio' });
    assert.deepEqual(done.secondary.map((a) => a.action), [RUN_ACTION.PRACTICE, RUN_ACTION.LEVELS, RUN_ACTION.MENU]);
    const safe = (bumps) => runPanelView({ ...base, kind: 'win', practice: true, counts: false, percentage: 100, bumps }).note;
    assert.match(safe(3), /chocado 3 veces/);
    assert.match(safe(1), /chocado 1 vez/);
    assert.match(safe(0), /Sin un solo choque/);
});

test('una partida que "Sin colisiones" ha salvado no bate récords', () => {
    const v = runPanelView({ ...base, counts: false, previousBest: { points: 1, percentage: 42 } });
    assert.equal(v.newBest, false);
    assert.equal(v.note, 'Sin colisiones: esta partida no deja marca.');
});

test('teclas en práctica: Espacio repite el tramo, R lo juega de verdad y P elige otro, siempre', () => {
    const ctx = { primary: RUN_ACTION.REPEAT };
    assert.equal(keyAction('results', { key: ' ', code: 'Space' }, ctx), RUN_ACTION.REPEAT);
    assert.equal(keyAction('results', { key: 'r', code: 'KeyR' }, ctx), RUN_ACTION.RETRY);
    assert.equal(keyAction('results', { key: 'p', code: 'KeyP' }), RUN_ACTION.PRACTICE);
    assert.equal(keyAction('pause', { key: 'p', code: 'KeyP' }), RUN_ACTION.PRACTICE);
});

test('intentos: se cuentan por nivel y siguen al volver a elegir el mismo nivel', () => {
    const attempts = createAttemptCounter();
    assert.equal(attempts.next('level:7'), 1);
    assert.equal(attempts.next('level:7'), 2);
    assert.equal(attempts.next('audio:abc'), 1);
    assert.equal(attempts.next('level:7'), 3);
    assert.equal(attempts.peek('level:9'), 0);
});
