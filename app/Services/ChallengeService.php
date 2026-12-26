<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Core\ValidationException;
use App\Core\Validator;
use App\Models\Challenge;
use App\Models\Level;

/**
 * ChallengeService — retar a un amigo (T20, doc 14).
 *
 * Un reto es un enlace a un nivel con las carreras de quienes lo han jugado. Cada quien
 * juega cuando puede: no hay nada que sincronizar. Quien llega corre contra la carrera de
 * otro, que se repite tal cual fue, y deja la suya. Vale con cuenta y sin ella.
 *
 * Reglas:
 *   - Solo niveles publicados, y con el nivel tal como era: si su chart cambia, las carreras
 *     de antes ya no se comparan con las de ahora (`changed`: se ve la tabla y no se juega).
 *   - Una carrera por persona, la mejor. Mandarla dos veces no cambia nada, así que una que no
 *     llegó por falta de red se puede volver a mandar.
 *   - Lo que se guarda lo ha mandado un navegador: se comprueba que la carrera cuadra
 *     (RunTape) y que ese nivel da esos puntos (Scoring).
 *   - Con cuenta sale su nombre; sin ella, el que cada quien se ponga, si quiere (GuestName).
 *     Solo lo ve quien tiene el enlace, y se borra con el reto.
 *   - Lo jugado aquí sin cuenta pasa a la cuenta con la que se entra: es la misma persona, salvo
 *     que diga que no (`here`, `claim`).
 *   - Caduca `DAYS` días después de la última carrera.
 */
final class ChallengeService
{
    public const DAYS = 30;
    /** Los que caben en un reto. */
    public const MAX_ENTRIES = 100;
    /** Retos vivos abiertos por una misma persona. */
    public const MAX_HOSTED = 30;
    /** Los que se guardan en total: unos pocos cientos de MB en el peor de los casos. */
    private const MAX_LIVE = 5_000;
    private const LIST_LIMIT = 30;

    /** Sin las que se confunden al leerlas o dictarlas (0/o, 1/l/i). */
    private const CODE_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
    public const CODE_LENGTH = 12;
    public const CODE_PATTERN = '/^[2-9a-hjkmnp-z]{12}$/D';

    /**
     * Abre un reto con la carrera de quien lo abre.
     *
     * @return array<string, mixed>  Como `view()`.
     */
    public static function create(Challenger $who, int $levelId, string $chartHash, mixed $run): array
    {
        self::assertKnown($who);
        $level = Level::findById($levelId);
        // Tampoco en el que hay que encontrar (T21.4): el enlace se lo daría hecho a los demás.
        if ($level === null || !$level->isPublic || $level->isSecret) {
            throw new ChallengeDenied('not_found', 'Solo se puede retar en un nivel publicado.', 404);
        }
        if ($level->chartHash !== $chartHash) {
            throw new ChallengeDenied('level_changed', 'El nivel ha cambiado desde que lo jugaste. Juégalo otra vez y reta con esa carrera.');
        }
        $run = self::checkedRun($level, $run);
        if (Challenge::countHostedBy($who->user?->id, $who->guestKey, self::DAYS) >= self::MAX_HOSTED) {
            throw new ChallengeDenied('quota', 'Ya tienes ' . self::MAX_HOSTED . ' retos abiertos: cierra alguno en «Retos» para abrir otro.');
        }

        Challenge::purge(self::DAYS, self::MAX_LIVE - 1);
        RateLimiter::purge();
        return Database::transaction(static function () use ($who, $level, $run): array {
            $challenge = Challenge::create(self::newCode(), $level->id, (string) $level->chartHash);
            $challenge->addEntry(self::identity($who, host: true), $run);
            return self::present($challenge, $level, $who);
        });
    }

    /**
     * Deja una carrera en un reto. Si ya tenía una mejor, se queda esa.
     *
     * @return array<string, mixed>  Como `view()`, con `kept`: si ha contado.
     */
    public static function submit(Challenger $who, string $code, string $chartHash, mixed $run): array
    {
        self::assertKnown($who);
        [$challenge, $level] = self::find($code);
        if ($challenge->chartHash !== $chartHash || $level->chartHash !== $chartHash) {
            throw new ChallengeDenied('level_changed', 'El nivel ha cambiado desde este reto: esa carrera ya no se puede comparar.');
        }
        $run = self::checkedRun($level, $run);

        return Database::transaction(static function () use ($who, $challenge, $level, $run): array {
            // Con el reto cogido: dos carreras a la vez, o la misma mandada dos veces, entran de una en una.
            $locked = Challenge::findByCode($challenge->code, lock: true);
            if ($locked === null) {
                throw self::unknown();
            }
            $entries = $locked->entries();
            $own = $who->own($entries);
            $kept = true;
            if ($own === null) {
                if (count($entries) >= self::MAX_ENTRIES) {
                    throw new ChallengeDenied('full', 'Este reto ya tiene ' . self::MAX_ENTRIES . ' jugadores. Abre otro con tu carrera.');
                }
                $locked->addEntry(self::identity($who, host: false, entries: $entries), $run);
            } else {
                $kept = $run['points'] > (int) $own['points']
                    || ($run['points'] === (int) $own['points'] && $run['reached_ms'] > (int) $own['reached_ms']);
                if ($kept) {
                    Challenge::improveEntry((int) $own['id'], $run);
                }
                // Jugó antes sin cuenta en este navegador y ahora juega con ella: es la misma carrera.
                if ($who->user !== null && $own['user_id'] === null) {
                    Challenge::giveEntryTo((int) $own['id'], $who->user->id);
                }
            }
            if ($who->user === null && $who->guestName !== null) {
                Challenge::nameGuest((string) $who->guestKey, $who->guestName);
            }
            $locked->touch();
            return self::present($locked, $level, $who) + ['kept' => $kept];
        });
    }

    /**
     * El reto, para quien mira.
     *
     * @return array<string, mixed>
     */
    public static function view(Challenger $who, string $code): array
    {
        [$challenge, $level] = self::find($code);
        return self::present($challenge, $level, $who);
    }

    /** La cinta de una de sus carreras, como la lee el juego. */
    public static function tape(string $code, int $entryId): string
    {
        [$challenge] = self::find($code);
        $bytes = $challenge->tapeOf($entryId);
        return $bytes === null ? throw self::unknown() : RunTape::encode($bytes);
    }

    /** Quien juega sin cuenta se pone un nombre, lo cambia o se lo quita, en todos sus retos. */
    public static function rename(Challenger $who): ?string
    {
        if ($who->user !== null || $who->guestKey === null) {
            throw new ValidationException(['key' => 'Required.']);
        }
        Challenge::nameGuest($who->guestKey, $who->guestName);
        return $who->guestName;
    }

    /**
     * «Era yo»: lo que se dejó sin cuenta en este navegador pasa a la cuenta. Si con ella ya
     * se había jugado, se queda la mejor de las dos.
     *
     * @return array<string, mixed>
     */
    public static function claim(Challenger $who, string $code): array
    {
        [$challenge, $level] = self::find($code);
        return Database::transaction(static function () use ($who, $challenge, $level): array {
            $locked = Challenge::findByCode($challenge->code, lock: true) ?? throw self::unknown();
            $entries = $locked->entries();
            $guest = $who->leftHere($entries);
            if ($guest !== null) {
                // Van de mejor a peor: la primera de las dos es la buena.
                $both = array_values(array_filter($entries, static fn (array $e): bool => $e['id'] === $guest['id']
                    || ($e['user_id'] !== null && (int) $e['user_id'] === $who->user->id)));
                [$best, $other] = [$both[0], $both[1] ?? null];
                if ($other !== null) {
                    Challenge::deleteEntry((int) $other['id']);
                    if ((bool) $other['is_host']) {
                        Challenge::makeHost((int) $best['id']);
                    }
                }
                if ($best['user_id'] === null) {
                    Challenge::giveEntryTo((int) $best['id'], $who->user->id);
                }
            }
            return self::present($locked, $level, $who);
        });
    }

    /**
     * Quien lo abrió lo cierra, y desaparece para todos; los demás se quitan de él.
     *
     * @return bool  true si se ha cerrado entero.
     */
    public static function leave(Challenger $who, string $code): bool
    {
        // También de un nivel que ya no está: lo que es de uno siempre se puede borrar.
        $challenge = self::live($code);
        return Database::transaction(static function () use ($who, $challenge): bool {
            $locked = Challenge::findByCode($challenge->code, lock: true) ?? throw self::unknown();
            $own = $who->own($locked->entries()) ?? throw self::unknown();
            if ((bool) $own['is_host']) {
                $locked->delete();
                return true;
            }
            Challenge::deleteEntry((int) $own['id']);
            return false;
        });
    }

    /**
     * Los retos de alguien, para «Retos»: cómo va en cada uno.
     *
     * @return list<array<string, mixed>>
     */
    public static function mine(Challenger $who): array
    {
        if (!$who->known()) {
            return [];
        }
        $challenges = Challenge::of($who->user?->id, $who->guestKey, self::DAYS, self::LIST_LIMIT);
        $entries = Challenge::entriesOf(array_map(static fn (Challenge $c): int => $c->id, $challenges));
        $levels = [];
        foreach ($challenges as $c) {
            $levels[$c->levelId] ??= Level::findById($c->levelId);
        }
        $shown = array_column(LevelPresenter::many(array_values(array_filter($levels)), $who->user), null, 'id');
        $out = [];
        foreach ($challenges as $c) {
            if (!isset($shown[$c->levelId])) {
                continue;
            }
            $rows = self::rows($entries[$c->id], $who);
            $host = array_values(array_filter($rows, static fn (array $r): bool => $r['host']))[0] ?? null;
            $rank = array_search(true, array_column($rows, 'me'), true) + 1;
            $out[] = [
                'code'   => $c->code,
                'state'  => self::state($c, $levels[$c->levelId]),
                'level'  => $shown[$c->levelId],
                'total'  => count($rows),
                'rank'   => $rank,
                'me'     => $rows[$rank - 1],
                // De quién es el reto. null: de alguien sin nombre.
                'host'   => $host['name'] ?? null,
                // A quien hay que ganar: el de justo encima; para quien va en cabeza, quien le sigue.
                'next'   => $rows[$rank === 1 ? 1 : $rank - 2] ?? null,
                'days_left' => self::daysLeft($c),
            ];
        }
        return $out;
    }

    /**
     * Lo que se lee en el enlace antes de abrirlo (HomeController), o null.
     *
     * @return array{title: string, host: ?string, points: int, others: int}|null
     */
    public static function headline(string $code): ?array
    {
        try {
            [$challenge, $level] = self::find($code);
        } catch (ChallengeDenied) {
            return null;
        }
        $entries = $challenge->entries();
        $host = array_values(array_filter($entries, static fn (array $e): bool => (bool) $e['is_host']))[0] ?? null;
        return $host === null ? null : [
            'title'  => $level->title,
            'host'   => GuestName::apart($entries)[(int) $host['id']],
            'points' => (int) $entries[0]['points'],
            'others' => count($entries) - 1,
        ];
    }

    // --------------------------- Por dentro ---------------------------

    /** @return array{0: Challenge, 1: Level} */
    private static function find(string $code): array
    {
        $challenge = self::live($code);
        $level = Level::findById($challenge->levelId);
        if ($level === null || !$level->isPublic) {
            throw new ChallengeDenied('level_gone', 'El nivel de este reto ya no está en el catálogo.', 410);
        }
        return [$challenge, $level];
    }

    private static function live(string $code): Challenge
    {
        $challenge = preg_match(self::CODE_PATTERN, $code) === 1 ? Challenge::findByCode($code) : null;
        if ($challenge === null || self::daysLeft($challenge) === 0) {
            throw self::unknown();
        }
        return $challenge;
    }

    private static function unknown(): ChallengeDenied
    {
        return new ChallengeDenied('not_found', 'Este reto ya no existe: se cerró, o nadie lo jugaba desde hace ' . self::DAYS . ' días.', 404);
    }

    private static function assertKnown(Challenger $who): void
    {
        if (!$who->known()) {
            throw new ValidationException(['key' => 'Required.']);
        }
    }

    private static function daysLeft(Challenge $c): int
    {
        $idle = Database::getInstance()->prepare('SELECT TIMESTAMPDIFF(SECOND, :at, NOW())');
        $idle->execute(['at' => $c->activeAt]);
        return max(0, (int) ceil(self::DAYS - (int) $idle->fetchColumn() / 86400));
    }

    private static function state(Challenge $c, Level $level): string
    {
        return $level->chartHash === $c->chartHash ? 'open' : 'changed';
    }

    private static function newCode(): string
    {
        $code = '';
        for ($i = 0; $i < self::CODE_LENGTH; $i++) {
            $code .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
        }
        return $code;
    }

    /**
     * Cómo queda apuntado quien juega. Los invitados se numeran por orden de llegada; quien
     * abre el reto no: es quien reta.
     *
     * @param list<array<string, mixed>> $entries
     * @return array{user_id: ?int, guest_key: ?string, guest_no: ?int, guest_name: ?string, is_host: bool}
     */
    private static function identity(Challenger $who, bool $host, array $entries = []): array
    {
        if ($who->user !== null) {
            return ['user_id' => $who->user->id, 'guest_key' => null, 'guest_no' => null, 'guest_name' => null, 'is_host' => $host];
        }
        $number = 1 + max([0, ...array_map(static fn (array $e): int => (int) $e['guest_no'], $entries)]);
        return ['user_id' => null, 'guest_key' => $who->guestKey, 'guest_no' => $host ? null : $number, 'guest_name' => $who->guestName, 'is_host' => $host];
    }

    /**
     * La carrera que manda el navegador, comprobada contra el nivel.
     *
     * @return array{points: int, percentage: int, reached_ms: int, skin: string, outfit: ?string, tape: string}
     */
    private static function checkedRun(Level $level, mixed $run): array
    {
        if (!is_array($run)) {
            throw new ValidationException(['run' => 'Required.']);
        }
        if (($run['scoring'] ?? null) !== Scoring::VERSION) {
            throw new ChallengeDenied('old_client', 'Hay una versión nueva de Daino: recarga la página y juega otra vez.');
        }
        $points = Validator::int($run['points'] ?? null, ['min' => 0, 'max' => 100_000_000, 'field' => 'points']);
        $percentage = Validator::int($run['percentage'] ?? null, ['min' => 0, 'max' => 100, 'field' => 'percentage']);
        $look = ['max' => 16, 'pattern' => '/^[a-z][a-z-]*$/D'];
        $skin = Validator::string($run['skin'] ?? null, ['field' => 'skin'] + $look);
        $outfit = Validator::string($run['outfit'] ?? null, ['field' => 'outfit', 'required' => false] + $look);
        $tape = RunTape::parse($run['tape'] ?? null);

        if ($points === 0) {
            throw new ChallengeDenied('no_points', 'Esa carrera no tiene ni un punto: juega un poco más y reta con otra.');
        }
        $chart = Level::findChart($level->id)['json'] ?? throw self::unknown();
        $max = Scoring::maxPoints($chart);
        // Medio segundo de margen: una acción se paga cuando ya ha pasado, no antes.
        $reachable = Scoring::maxPoints($chart, $tape->endS + 0.5);
        if ($tape->points !== $points || $points > $reachable) {
            throw new ValidationException(['points' => 'No son los de esa carrera.']);
        }
        if ($tape->endS > $level->durationSec + 5 || ($percentage === 100 && $reachable < $max)) {
            throw new ValidationException(['percentage' => 'No llegó hasta ahí.']);
        }
        return [
            'points'     => $points,
            'percentage' => $percentage,
            'reached_ms' => (int) round(max(0, $tape->endS) * 1000),
            'skin'       => $skin,
            'outfit'     => $outfit === '' ? null : $outfit,
            'tape'       => $tape->bytes,
        ];
    }

    /** @return array<string, mixed> */
    private static function present(Challenge $c, Level $level, Challenger $who): array
    {
        $entries = $c->entries();
        $here = $who->leftHere($entries);
        return [
            'code'      => $c->code,
            'state'     => self::state($c, $level),
            'level'     => LevelPresenter::one($level, $who->user),
            'entries'   => self::rows($entries, $who),
            // Con cuenta: la fila que se dejó sin ella en este navegador, por si es suya.
            'here'      => $here === null ? null : (int) $here['id'],
            'days_left' => self::daysLeft($c),
        ];
    }

    /**
     * @param list<array<string, mixed>> $entries
     * @return list<array<string, mixed>>
     */
    private static function rows(array $entries, Challenger $who): array
    {
        $own = $who->own($entries)['id'] ?? null;
        $names = GuestName::apart($entries);
        return array_map(static fn (array $e): array => [
            'id'         => (int) $e['id'],
            // null: sin cuenta y sin ponerse nombre. Cómo se le llama lo dice el juego (ui/challengeModel.js).
            'name'       => $names[(int) $e['id']],
            'account'    => $e['user_id'] !== null,
            'guest'      => $e['guest_no'] === null ? null : (int) $e['guest_no'],
            'host'       => (bool) $e['is_host'],
            'me'         => $e['id'] === $own,
            'points'     => (int) $e['points'],
            'percentage' => (int) $e['percentage'],
            'reached_ms' => (int) $e['reached_ms'],
            'skin'       => $e['skin'],
            'outfit'     => $e['outfit'],
            // Cambia cada vez que mejora: con esto se sabe si la cinta que ya se tiene es esta.
            'set_at'     => $e['set_at'],
        ], $entries);
    }
}
