<?php
declare(strict_types=1);

namespace App\Controllers\Api;

use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\ChallengeDenied;
use App\Services\Challenger;
use App\Services\ChallengeService;
use App\Services\RateLimiter;

/**
 * Retar a un amigo (T20). Todo vale con cuenta (Bearer) y sin ella (`X-Daino-Key`): por eso
 * va con SoftAuth.
 *
 *   GET    /api/challenges                      los míos.
 *   POST   /api/challenges                      abrir uno: { level_id, chart_hash, run }.
 *   GET    /api/challenges/{code}               el reto y su tabla.
 *   POST   /api/challenges/{code}/runs          dejar una carrera: { chart_hash, run }.
 *   GET    /api/challenges/{code}/runs/{id}     la cinta de una, para correr contra ella.
 *   POST   /api/challenges/{code}/claim         la que dejé aquí sin cuenta es mía.
 *   PUT    /api/challenges/name                 cómo me llamo sin cuenta: { name }.
 *   DELETE /api/challenges/{code}               cerrarlo (quien lo abrió) o quitarme de él.
 *
 * `run`: { points, percentage, scoring, tape, skin, outfit }. Al abrir uno y al dejar una
 * carrera, `name`: el de quien juega sin cuenta, si se ha puesto uno.
 */
final class ChallengeApiController
{
    /** Por conexión y hora. Un instituto entero sale por la misma: que quepa. */
    private const MAX_CREATED = 60;
    private const MAX_RUNS = 1200;
    private const HOUR = 3600;

    public function index(Request $req): Response
    {
        return self::answer(static fn (): Response => Response::json(['items' => ChallengeService::mine(Challenger::of($req))]));
    }

    public function store(Request $req): Response
    {
        return self::answer(static function () use ($req): Response {
            self::limit('challenge-create', $req, self::MAX_CREATED);
            return Response::json(ChallengeService::create(
                Challenger::of($req),
                Validator::int($req->input('level_id'), ['min' => 1, 'field' => 'level_id']),
                self::chartHash($req),
                $req->input('run'),
            ), 201);
        });
    }

    /** @param array<string, string> $params */
    public function show(Request $req, array $params): Response
    {
        return self::answer(static fn (): Response => Response::json(ChallengeService::view(Challenger::of($req), $params['code'] ?? '')));
    }

    /** @param array<string, string> $params */
    public function submit(Request $req, array $params): Response
    {
        return self::answer(static function () use ($req, $params): Response {
            self::limit('challenge-run', $req, self::MAX_RUNS);
            return Response::json(ChallengeService::submit(Challenger::of($req), $params['code'] ?? '', self::chartHash($req), $req->input('run')));
        });
    }

    /** @param array<string, string> $params */
    public function tape(Request $req, array $params): Response
    {
        $id = Validator::int($params['id'] ?? null, ['min' => 1, 'field' => 'id']);
        return self::answer(static fn (): Response => Response::json(['tape' => ChallengeService::tape($params['code'] ?? '', $id)]));
    }

    public function rename(Request $req): Response
    {
        return self::answer(static function () use ($req): Response {
            self::limit('challenge-name', $req, self::MAX_RUNS);
            return Response::json(['name' => ChallengeService::rename(Challenger::of($req))]);
        });
    }

    /** @param array<string, string> $params */
    public function claim(Request $req, array $params): Response
    {
        return self::answer(static fn (): Response => Response::json(ChallengeService::claim(Challenger::of($req), $params['code'] ?? '')));
    }

    /** @param array<string, string> $params */
    public function destroy(Request $req, array $params): Response
    {
        return self::answer(static fn (): Response => Response::json(['closed' => ChallengeService::leave(Challenger::of($req), $params['code'] ?? '')]));
    }

    private static function chartHash(Request $req): string
    {
        return Validator::string($req->input('chart_hash'), ['pattern' => '/^[0-9a-f]{64}$/D', 'field' => 'chart_hash']);
    }

    private static function limit(string $action, Request $req, int $max): void
    {
        if (!RateLimiter::allow($action, $req->ip(), $max, self::HOUR)) {
            throw new ChallengeDenied('slow_down', 'Demasiados intentos seguidos desde esta conexión. Prueba dentro de un rato.', 429);
        }
    }

    /** @param callable(): Response $do */
    private static function answer(callable $do): Response
    {
        try {
            return $do();
        } catch (ChallengeDenied $e) {
            $renew = $e->status === 401 ? ['must_refresh' => true] : [];
            return Response::json(['error' => $e->error, 'message' => $e->getMessage()] + $renew, $e->status);
        }
    }
}
