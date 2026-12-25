// Una sesión de mentira para mirar la interfaz: quien modera, con niveles propios en todos
// los estados y nombres largos. Se ejecuta DENTRO de la página antes que la app (viaja como
// texto): no puede usar nada de fuera. Nada de esto llega al servidor.

/**
 * Retos de mentira (T20): `/api/challenges` contesta con ellos. También DENTRO de la página.
 * @param {object} base  Un nivel de verdad.
 * @returns {string[]}   Sus códigos.
 */
export function fakeChallenges(base) {
    const level = { ...base, title: 'Una canción con un título verdaderamente largo', artist: 'Orquesta Sinfónica Internacional' };
    const entry = (id, points, over = {}) => ({
        id, name: `Usuario_con_nombre_largo_${id}`, account: true, guest: null, host: false, me: false, points, percentage: 87, reached_ms: 191_000,
        skin: ['classic', 'beat', 'gold'][id % 3], outfit: id % 2 ? 'explorer' : null, set_at: '1', ...over,
    });
    const crowd = Array.from({ length: 11 }, (_, i) => entry(i + 1, 1234567 - i * 1000, i === 6 ? { name: null, account: false, guest: 12 } : {}));
    const me = (points, over) => entry(50, points, { me: true, ...over });
    const all = {
        invitacion: { state: 'open', days_left: 30, entries: [entry(1, 1234567, { host: true })] },
        muchos: { state: 'open', days_left: 5, entries: [...crowd, entry(12, 900, { host: true })] },
        segundo: { state: 'open', days_left: 1, entries: [crowd[0], me(1200000), ...crowd.slice(5), entry(12, 900, { host: true })] },
        sinnombre: { state: 'open', days_left: 30, entries: [crowd[0], me(1200, { name: null, account: false, guest: 3 }), entry(12, 900, { name: null, account: false, host: true })] },
        retado: { state: 'open', days_left: 30, entries: [entry(12, 900, { name: null, account: false, host: true })] },
        mio: { state: 'open', days_left: 30, entries: [me(1234567, { host: true }), crowd[4]] },
        cambiado: { state: 'changed', days_left: 30, entries: [crowd[0], me(1200000), entry(12, 900, { host: true })] },
    };
    for (const [code, c] of Object.entries(all)) Object.assign(c, { code, level });
    const items = Object.values(all).map((c) => {
        const at = c.entries.findIndex((e) => e.me);
        return at < 0 ? null : { code: c.code, state: c.state, level, total: c.entries.length, rank: at + 1, me: c.entries[at], next: c.entries[at === 0 ? 1 : at - 1], host: c.entries.find((e) => e.host)?.name ?? null, days_left: 5 };
    }).filter(Boolean);
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
        const m = /\/api\/challenges(?:\/(\w+))?$/.exec(String(input.url ?? input));
        if (!m) return realFetch(input, init);
        if (m[1] === 'name') return new Response('{"name":"x"}', { status: 200, headers: { 'Content-Type': 'application/json' } });
        const answer = init?.method === 'POST' ? all.mio : m[1] ? all[m[1]] : { items };
        return new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    return Object.keys(all);
}

/** @param {object} base  Un nivel de verdad (GET /api/levels/{id}), del que se copia todo lo demás. */
export function fakeSession(base) {
    const LONG = 'Una canción con un título verdaderamente largo';
    const AT = '2026-12-01 10:00:00';
    const me = { id: 1, vout_id: 'yo', username: 'Bartolomeo_Fernandez_99', email: null, avatar_url: null, can_moderate: true };
    const other = { username: 'Usuario_con_nombre_largo', vout_id: 'otro' };
    const level = (id, extra) => ({
        ...base, id, title: `${LONG} ${id}`, artist: 'Orquesta Sinfónica Internacional', is_official: false, is_mine: true, is_public: false,
        author: { username: me.username, vout_id: me.vout_id }, difficulty_choice: null, ...extra,
    });
    const mine = [
        level(901),
        level(902, { pending_public: true, analysis: { status: 'running', stage: 'sections', progress: 0.4, attempts: 1 } }),
        level(903, { publish_ready: true, difficulty: 4, difficulty_choice: { requested: 'auto', options: [1, 2, 3, 4, 5] } }),
        level(904, { has_audio: true, analysis: { status: 'failed', error: { code: 'timeout' } } }),
        level(905, { moderation: { state: 'review' } }),
        level(906, { moderation: { state: 'removed', reason: 'copyright' } }),
        level(907, { is_public: true, players: 1234, my_best: { points: 123456, percentage: 87 } }),
        level(908, { publish_max_minutes: 7 }),
    ];
    const theirs = (id, extra) => level(id, { is_mine: false, author: other, players: 12, published_at: AT, ...extra });
    const moderation = {
        new: [theirs(1, { review_pending: true, moderation: { state: 'review' } }), theirs(2, { is_public: true, reviewed_at: null })],
        public: [theirs(2, { is_public: true, reviewed_at: AT })],
        removed: [{ title: LONG, artist: 'Alguien', reason: 'copyright', author: other, created_at: AT, audio_sha256: 'a' }],
        authors: [{ ...other, blocked_at: AT }],
        runs: [theirs(1, { runs: { buckets: [5, 4, 3, 9, 2, 1, 1, 1, 1, 1, 8], practice: 12 } })],
    };
    const ranking = Array.from({ length: 10 }, (_, i) => ({
        rank: i + 1, points: 1234567 - i * 1000, percentage: 100, total_points: 1234567 - i * 1000, levels_played: 12, avg_percentage: 87,
        user: i === 3 ? { username: me.username, vout_id: me.vout_id } : { username: `Usuario_con_nombre_${i}`, vout_id: `u${i}` },
    }));
    const list = (items) => ({ items, total: items.length, limit: 50, offset: 0 });

    const answers = [
        [/\/api\/me\/token/, () => ({ access_token: 'x.y.z', expires_in: 3600, user: me })],
        [/\/api\/me$/, () => ({ user: me, ...me })],
        [/\/api\/fossils/, () => ({ levels: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, 7])) })],
        [/\/api\/finds/, () => ({ finds: ['call-ice', 'call-pirate', 'call-city', 'call-prehistory'] })],
        [/\/ranking/, () => list(ranking)],
        [/\/api\/levels\?scope=mine/, () => list(mine)],
        [/\/api\/levels\/(90\d)(\/analysis)?$/, (m) => mine.find((l) => l.id === Number(m[1]))],
        [/\/api\/moderation\/summary/, () => ({ review_before_publish: true, counts: { new: 12, public: 128, removed: 3, authors: 2, runs: 9 }, storage: { files: 128, bytes: 1.2e9, free_bytes: 3.1e10 } })],
        [/\/api\/moderation\/items/, (m, url) => list(moderation[new URL(url, location.href).searchParams.get('filter') ?? 'new'])],
    ];
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
        const url = String(input.url ?? input);
        for (const [pattern, answer] of answers) {
            const m = pattern.exec(url);
            if (m) return new Response(JSON.stringify(answer(m, url)), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return realFetch(input, init);
    };
    // La página dice que no hay sesión (la escribió el servidor); con esto, la app pregunta.
    const realGet = Element.prototype.getAttribute;
    Element.prototype.getAttribute = function getAttribute(name) {
        return name === 'content' && realGet.call(this, 'name') === 'daino:session' ? '' : realGet.call(this, name);
    };
}
