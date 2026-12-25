// «Retar» (T20): convertir una carrera en un enlace y mandarlo.
//
// Se abre desde el panel de resultados y desde la ficha de un nivel, siempre con la mejor
// carrera de quien juega en ese nivel. Son dos pasos a propósito: primero se crea el enlace y
// después se manda. La hoja de compartir del móvil solo se abre dentro de un toque, y el
// enlace no existe hasta que el servidor contesta.

import { isAuthenticated } from '../api/client.js';
import { formatPoints } from './catalogModel.js';
import { shareText } from './challengeModel.js';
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
        const lead = el('p', null, 'Quien abra el enlace verá correr a tu Dino a su lado, tal como lo hiciste tú. Vale para un grupo entero: cada quien juega cuando puede y todos salen en la misma tabla.');
        const who = el('p', 'daino-dare__who');
        if (!isAuthenticated()) who.append('Saldrás como «Un amigo». ', ...signInNote(' antes para salir con tu nombre.', () => myRuns.offer(level.id)));
        create.addEventListener('click', async () => {
            create.disabled = true;
            setLabel(create, 'Creando…');
            status.textContent = '';
            const res = await myChallenges.create(level, run);
            if (!dialog.open) return;
            if (!res.ok) {
                create.disabled = false;
                setLabel(create, 'Crear enlace');
                status.textContent = res.message;
                return;
            }
            created(res.data);
        });
        body.append(mine, lead, who, create, status);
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
        queueMicrotask(() => body.querySelector('button')?.focus());
    });
}
