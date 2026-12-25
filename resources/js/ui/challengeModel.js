// Lo que se enseña de un reto (T20): cómo se llama cada quien, contra quién toca correr y qué
// se dice antes, durante y después. Puro, sin DOM: se prueba en Node.
//
// Nadie escribe su nombre. Con cuenta sale el suyo; sin ella, «Invitado 2», y quien reta es
// «Un amigo»: quien abre el enlace ya sabe quién se lo ha mandado.

import { formatPoints } from './catalogModel.js';

/**
 * Una carrera de un reto, como la da la API (App\Services\ChallengeService).
 *
 * @typedef {Object} Entry
 * @property {number} id
 * @property {string | null} name    null: juega sin cuenta.
 * @property {number | null} guest   Qué invitado es (null también en quien reta).
 * @property {boolean} host
 * @property {boolean} me
 * @property {number} points
 * @property {number} percentage
 * @property {number} reached_ms
 * @property {string} skin
 * @property {string | null} outfit
 * @property {string} set_at
 *
 * @typedef {Object} Challenge
 * @property {string} code
 * @property {'open' | 'changed'} state   `changed`: el nivel ya no es el que era; se mira y no se juega.
 * @property {object} level
 * @property {Entry[]} entries            De más a menos.
 * @property {number} days_left
 */

/** @param {Pick<Entry, 'name' | 'guest' | 'host'>} entry */
export function entryName({ name, guest, host }) {
    return name ?? (host || guest === null ? 'Un amigo' : `Invitado ${guest}`);
}

/** Dentro de una frase: «Le sacas 300 puntos a un amigo». Al empezarla, con `entryName`. */
export const inSentence = (entry) => (entry.name === null && (entry.host || entry.guest === null) ? 'un amigo' : entryName(entry));

/** Mejor primero: puntos y, a igualdad, quien llegó más lejos; si no, quien lo hizo antes. */
const byBest = (a, b) => b.points - a.points || b.reached_ms - a.reached_ms;

export const myEntry = (challenge) => challenge.entries.find((e) => e.me) ?? null;
export const hostEntry = (challenge) => challenge.entries.find((e) => e.host) ?? null;

/** ¿Mejora esa carrera la que ya se tiene en el reto? */
export function improves(challenge, run) {
    const mine = myEntry(challenge);
    return mine === null || byBest(run, mine) < 0;
}

/**
 * El reto con una carrera recién hecha ya puesta, sin esperar al servidor.
 *
 * @param {Challenge} challenge
 * @param {{ points: number, percentage: number, reached_ms: number, skin: string, outfit: string | null }} run
 * @returns {Challenge}
 */
export function withRun(challenge, run) {
    if (!improves(challenge, run)) return challenge;
    const mine = myEntry(challenge) ?? { id: 0, name: null, guest: 1 + Math.max(0, ...challenge.entries.map((e) => e.guest ?? 0)), host: false, me: true, set_at: '' };
    // El orden de llegada se respeta: la mía es la última en llegar a esos puntos.
    const entries = [...challenge.entries.filter((e) => !e.me), { ...mine, ...run }].sort(byBest);
    return { ...challenge, entries };
}

/**
 * Contra quién toca correr si no se elige: la primera vez, contra quien reta; después, contra
 * quien se tiene justo delante; en cabeza, contra uno mismo. Siempre hay a quien ganar.
 *
 * @param {Challenge} challenge
 * @returns {Entry | null}
 */
export function pickRival(challenge) {
    const at = challenge.entries.findIndex((e) => e.me);
    if (at < 0) return hostEntry(challenge) ?? challenge.entries[0] ?? null;
    return challenge.entries[Math.max(0, at - 1)];
}

/** Dónde cayeron los demás, para notarlo al pasar por allí. Ni el rival (se le ve caer) ni uno mismo. */
export function fallenOf(challenge, rivalId) {
    return challenge.entries
        .filter((e) => !e.me && e.id !== rivalId && e.percentage < 100)
        .map((e) => ({ name: inSentence(e), t: e.reached_ms / 1000 }));
}

/** Los datos de una fila de la tabla. */
export function rowView(entry, rank) {
    // Sin nombre propio, basta con «Tú».
    const named = !entry.me || entry.name !== null;
    return {
        id: entry.id,
        rank,
        name: named ? entryName(entry) : 'Tú',
        me: entry.me && named,
        mine: entry.me,
        host: entry.host,
        points: formatPoints(entry.points),
        detail: entry.percentage >= 100 ? 'Nivel superado' : `Cayó en ${clock(entry.reached_ms / 1000)} · ${entry.percentage} %`,
        skin: entry.skin,
        outfit: entry.outfit,
        fell: entry.percentage < 100,
    };
}

/** Un instante de la canción, sin redondear hacia arriba: «1:12» es que en 1:12 aún estaba. */
function clock(sec) {
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** @param {Challenge} challenge */
export function challengeView(challenge) {
    const { entries } = challenge;
    const mine = myEntry(challenge);
    const host = hostEntry(challenge);
    const first = entries[0];
    const rank = mine === null ? null : entries.indexOf(mine) + 1;

    let heading = 'Tu reto';
    if (!mine?.host) heading = mine === null ? `${host === null ? 'Un amigo' : entryName(host)} te reta` : host?.name ? `Reto de ${host.name}` : 'El reto de un amigo';

    let line;
    let play;
    if (mine === null) {
        line = host === null || first === host
            ? `Hay que superar ${formatPoints(first.points)} puntos.`
            : `Hizo ${formatPoints(host.points)} puntos. Ahora va en cabeza ${inSentence(first)}, con ${formatPoints(first.points)}.`;
        play = 'Aceptar reto';
    } else if (rank === 1) {
        line = entries.length === 1
            ? 'Todavía no lo ha jugado nadie más. ¡Mándalo!'
            : `Vas en cabeza. Te sigue ${inSentence(entries[1])}, ${behindText(first.points - entries[1].points)}.`;
        play = 'Jugar otra vez';
    } else {
        const above = entries[rank - 2];
        line = `Vas ${rank}.º de ${entries.length}. ${entryName(above)} va delante, ${behindText(above.points - mine.points)}.`;
        play = 'Revancha';
    }
    if (challenge.state === 'changed') line = 'El nivel ha cambiado desde este reto, así que ya no se puede jugar. Estas son sus marcas.';

    return {
        heading,
        line,
        play,
        playable: challenge.state === 'open',
        rank,
        total: entries.length,
        hosting: mine?.host === true,
        joined: mine !== null,
        /** Jugó sin cuenta en este navegador: con ella puede ponerle su nombre. */
        nameless: mine !== null && mine.name === null,
        expires: challenge.days_left <= 7
            ? `Caduca en ${challenge.days_left} ${challenge.days_left === 1 ? 'día' : 'días'} si nadie lo juega.`
            : null,
    };
}

const behindText = (gap) => (gap === 0 ? 'con los mismos puntos' : `a ${formatPoints(gap)} ${gap === 1 ? 'punto' : 'puntos'}`);

/** Lo que se manda con el enlace. */
export function shareText(challenge) {
    const mine = myEntry(challenge);
    const song = `«${challenge.level.title}»`;
    const top = formatPoints(challenge.entries[0].points);
    if (mine === null || mine !== challenge.entries[0]) return `Reto de Daino en ${song}: hay que superar ${top} puntos.`;
    return mine.host
        ? `Te reto en ${song}: he hecho ${top} puntos. ¿Me ganas?`
        : `He hecho ${top} puntos en ${song} y voy en cabeza. ¿Quién me gana?`;
}

/**
 * Lo que dice el panel al acabar una carrera de un reto.
 *
 * @param {object} o
 * @param {Challenge} o.before   El reto antes de esta carrera.
 * @param {Challenge} o.after    Con ella puesta, si mejora la que había.
 * @param {Entry} o.rival        Contra quien se ha corrido.
 * @param {{ points: number, percentage: number }} o.run
 * @param {Entry | null} [o.next]  Contra quién se corre si se reintenta.
 * @returns {{ rival: Entry, rank: number, total: number, at: number, fell: boolean, won: boolean, passed?: boolean, title: string, text: string }}
 *        `passed`: es la primera vez que se le gana.
 */
export function resultView({ before, after, rival, run, next = null }) {
    const rank = after.entries.findIndex((e) => e.me) + 1;
    const total = after.entries.length;
    const gap = run.points - rival.points;
    let place = '';
    if (rank === 1 && total > 1) place = ` Vas en cabeza de ${total}.`;
    else if (rank > 1) place = ` Vas ${rank}.º de ${total}.`;
    if (next !== null && next.id !== rival.id && !(next.me && rival.me)) place += next.me ? ' Ahora, contra tu mejor carrera.' : ` Ahora, a por ${inSentence(next)}.`;
    const common = { rival, rank, total, at: rival.percentage / 100, fell: rival.percentage < 100 };

    if (rival.me) {
        return gap > 0
            ? { ...common, won: true, passed: true, title: '¡Te superas!', text: `${formatPoints(gap)} puntos más que en tu mejor carrera.${place}` }
            : { ...common, won: false, title: 'Tu mejor carrera sigue en pie', text: `${gap === 0 ? 'Has hecho los mismos puntos.' : `Te han faltado ${formatPoints(-gap)} puntos.`}${place}` };
    }
    const name = inSentence(rival);
    if (gap > 0) {
        const had = myEntry(before);
        // Ya se le había ganado: no se le «pasa» dos veces.
        const again = had !== null && byBest(had, rival) < 0;
        return { ...common, won: true, passed: !again, title: again ? `Le ganas a ${name}` : `¡Pasas a ${name}!`, text: `Le sacas ${formatPoints(gap)} puntos.${place}` };
    }
    return {
        ...common, won: false,
        title: `${entryName(rival)} sigue delante`,
        text: `${gap === 0 ? 'Habéis hecho los mismos puntos.' : `Te han faltado ${formatPoints(-gap)} puntos.`}${place}`,
    };
}

// --------------------------- «Retos» ---------------------------

/**
 * Un reto de la lista de la API (`GET /api/challenges`).
 * @typedef {{ code: string, state: 'open' | 'changed', level: object, total: number, rank: number, me: Entry, next: Entry | null, days_left: number }} MineItem
 */

/** @param {MineItem} item */
export function itemView({ level, total, rank, me, next }) {
    let line;
    if (total === 1) line = me.host ? 'Nadie lo ha jugado todavía' : 'Estás solo en este reto';
    else if (rank === 1) line = `Te sigue ${inSentence(next)}, ${behindText(me.points - next.points)}`;
    else line = `${entryName(next)} va delante, ${behindText(next.points - me.points)}`;
    return { title: level.title, place: total === 1 ? 'Esperando' : `${rank}.º de ${total}`, first: rank === 1 && total > 1, line, points: formatPoints(me.points) };
}

/**
 * Qué ha pasado desde la última vez que se miró.
 *
 * @param {MineItem[]} items
 * @param {Record<string, { rank: number, total: number }>} seen
 * @returns {{ codes: string[], text: string | null }}  Los que tienen algo nuevo, y lo más importante, dicho.
 */
export function challengeNews(items, seen) {
    const passed = [];
    const joined = [];
    for (const item of items) {
        const was = seen[item.code];
        if (was === undefined) continue;
        if (item.rank > was.rank) passed.push(item);
        else if (item.total > was.total) joined.push(item);
    }
    let text = null;
    if (passed.length > 0) {
        const [{ next, level }] = passed;
        text = passed.length === 1
            ? `${entryName(next)} te ha pasado en «${level.title}».`
            : `Te han pasado en ${passed.length} retos.`;
    } else if (joined.length > 0) {
        const [{ code, total, level }] = joined;
        const more = total - seen[code].total;
        text = joined.length === 1
            ? `${more === 1 ? 'Alguien ha jugado' : `${more} personas han jugado`} tu reto de «${level.title}», y sigues por delante.`
            : `Han jugado ${joined.length} de tus retos.`;
    }
    return { codes: [...passed, ...joined].map((i) => i.code), text };
}
