// «Retar» (T20): convertir una carrera en un enlace y mandarlo.
//
// Se abre desde el panel de resultados y desde la ficha de un nivel, siempre con la mejor
// carrera de quien juega en ese nivel. Son dos pasos a propósito: primero se crea el enlace y
// después se manda. La hoja de compartir del móvil solo se abre dentro de un toque, y el
// enlace no existe hasta que el servidor contesta.
//
// Quien reta sin cuenta dice cómo se llama: «Edwin te reta» se entiende, y «te han retado», en
// un grupo, no. No se obliga: a la segunda pulsación sale sin nombre, y el botón lo avisa.

import { getUser } from '../api/client.js';
import { formatPoints } from './catalogModel.js';
import { cleanName, shareText } from './challengeModel.js';
import { guestNameField } from './guestName.js';
import { button, el, setLabel } from './kit.js';
import { createModal } from './modals.js';
import { myChallenges, myRuns } from './myChallenges.js';
import { runningDinoEl } from './pixel/sprite.js';
import { routePath } from './routeModel.js';
import { copyOnlyEnv, hasShareSheet, shareLink } from './share.js';
import { signInNote } from './signIn.js';
import { showToast } from './toast.js';

export const challengeUrl = (code) => new URL(routePath({ name: 'challenge', code }), window.location.origin).href;

/** Lo que hace el botón, dicho en él. */
export const sendLabel = () => (hasShareSheet() ? 'Mandar enlace' : 'Copiar enlace');

/**
 * Manda el enlace de un reto: con la hoja de compartir del móvil, o copiándolo. Hay que
 * llamarla dentro de un toque.
 * @returns {Promise<string | null>}  Lo que hay que enseñar si no se ha podido ni copiar.
 */
export async function sendChallenge({ code, title, text }) {
    const url = challengeUrl(code);
    const result = await shareLink({ title: `Reto en ${title} · Daino`, text, url }, hasShareSheet() ? undefined : copyOnlyEnv());
    if (result === 'copied') showToast('Enlace copiado: pégalo donde quieras mandarlo.', 'info');
    return result === 'failed' ? `Cópialo a mano: ${url}` : null;
}

/**
 * @param {object} cfg
 * @param {{ id: number, title: string, chart_hash: string | null }} cfg.level  Un nivel publicado.
 * @param {(() => void) | null} [cfg.onPlay]            Jugarlo, si aún no hay carrera con la que retar.
 * @param {(challenge: import('./challengeModel.js').Challenge) => void} cfg.onSee  Ver el reto recién creado.
 * @returns {Promise<void>}  Cuando se cierra.
 */
export function openDareDialog({ level, onPlay = null, onSee }) {
    const run = myRuns.get(level.id, level.chart_hash);
    const body = el('div', 'daino-dare__send');
    const dialog = createModal('dare', { title: 'Retar a un amigo', body });
    dialog.classList.add('daino-modal--center');

    const status = el('p', 'daino-detail__status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    if (run === null || run.points === 0) {
        body.append(
            el('p', null, `Tu amigo correrá contra una carrera tuya, tal como la hagas. Juega «${level.title}», supera algún obstáculo y vuelve a pulsar «Retar».`),
        );
        if (onPlay !== null) {
            const play = button('Jugar', 'daino-btn daino-btn--primary daino-btn--lg', { before: '▶' });
            play.addEventListener('click', () => {
                dialog.close();
                onPlay();
            });
            body.appendChild(play);
        }
    } else {
        const mine = el('div', 'daino-dare__rival');
        const text = el('div');
        text.append(el('strong', null, level.title), el('span', null, `Tu mejor carrera: ${formatPoints(run.points)} puntos · ${run.percentage >= 100 ? 'nivel superado' : `${run.percentage} %`}`));
        mine.append(runningDinoEl({ skin: run.skin, outfit: run.outfit }), text);

        const create = button('Crear enlace', 'daino-btn daino-btn--primary daino-btn--lg');
        const lead = el('p', null, 'Quien abra el enlace correrá con tu Dino al lado. Vale para un grupo entero: cada quien juega cuando puede.');
        const who = el('div', 'daino-dare__who');
        const orSignIn = el('p', 'daino-dare__who');
        /** El campo del nombre: solo sin cuenta. */
        let field = null;
        let asked = false;
        const label = () => (asked && field !== null && cleanName(field.read()) === null ? 'Crear sin nombre' : 'Crear enlace');
        const paintWho = () => {
            const typed = field?.read() ?? myChallenges.name ?? '';
            const user = getUser();
            field = null;
            if (user !== null) {
                const p = el('p', null, 'Te verán como ');
                p.append(el('strong', null, user.username), '.');
                who.replaceChildren(p);
                orSignIn.replaceChildren();
            } else {
                field = guestNameField({ label: '¿Quién reta?', value: typed, onEnter: () => create.click() });
                field.input.addEventListener('input', () => { if (!create.disabled) setLabel(create, label()); });
                who.replaceChildren(field.node);
                orSignIn.replaceChildren(...signInNote(' y sale el nombre de tu cuenta.', () => myRuns.offer(level.id)));
            }
            if (!create.disabled) setLabel(create, label());
        };
        paintWho();
        // La sesión puede llegar tarde, o acabarse con esto abierto.
        const events = ['daino:auth:ready', 'daino:auth:login', 'daino:auth:logout'];
        for (const name of events) window.addEventListener(name, paintWho);
        dialog.addEventListener('close', () => { for (const name of events) window.removeEventListener(name, paintWho); }, { once: true });

        create.addEventListener('click', async () => {
            if (field !== null) {
                if (field.complain()) return;
                if (cleanName(field.read()) === null && !asked) {
                    asked = true;
                    field.say('Ponlo y sabrán quién les reta. Si no quieres, pulsa otra vez.');
                    setLabel(create, label());
                    return;
                }
                myChallenges.setName(field.read());
            }
            const by = myChallenges.who();
            create.disabled = true;
            setLabel(create, 'Creando…');
            status.textContent = '';
            const res = await myChallenges.create(level, run);
            if (!dialog.open) return;
            if (!res.ok) {
                create.disabled = false;
                setLabel(create, label());
                status.textContent = by !== myChallenges.who()
                    ? 'Tu sesión ha terminado. Inicia sesión otra vez, o reta sin cuenta con tu nombre.'
                    : res.message;
                return;
            }
            created(res.data);
        });
        body.append(mine, lead, who, create, orSignIn, status);
    }

    function created(challenge) {
        const link = el('p', 'daino-dare__link', challengeUrl(challenge.code));
        const send = button(sendLabel(), 'daino-btn daino-btn--primary daino-btn--lg');
        send.addEventListener('click', async () => {
            const failed = await sendChallenge({ code: challenge.code, title: level.title, text: shareText(challenge) });
            if (failed !== null) status.textContent = failed;
        });
        const see = button('Ver el reto');
        see.addEventListener('click', () => {
            dialog.close();
            onSee(challenge);
        });
        const row = el('div', 'daino-dare__buttons');
        row.append(send, see);
        body.replaceChildren(el('p', null, 'Reto listo. Mándalo, y vuelve cuando quieras a ver quién te ha ganado: está en Niveles, en la pestaña «Retos».'), link, row, status);
        send.focus();
    }

    return new Promise((resolve) => {
        dialog.addEventListener('close', () => resolve(), { once: true });
        if (!dialog.open) dialog.showModal();
        queueMicrotask(() => {
            // En un móvil no: saldría el teclado encima antes de leer nada.
            const name = window.matchMedia('(pointer: fine)').matches ? body.querySelector('input') : null;
            if (name !== null && name.value === '') name.focus();
            else body.querySelector('button')?.focus();
        });
    });
}
