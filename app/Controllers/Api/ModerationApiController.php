<?php
declare(strict_types=1);

namespace App\Controllers\Api;

use App\Core\AuthContext;
use App\Core\Request;
use App\Core\Response;
use App\Core\ValidationException;
use App\Core\Validator;
use App\Models\AppSetting;
use App\Models\AudioBlock;
use App\Models\Level;
use App\Models\LevelRun;
use App\Models\User;
use App\Services\LevelPresenter;
use App\Services\ModerationService;
use App\Services\Moderators;

/**
 * Moderar las canciones de los jugadores desde el propio juego (T07). Todas las
 * rutas van detrás de AuthMiddleware y ModeratorMiddleware.
 *
 *   GET  /api/moderation/summary             números, interruptor y disco
 *   GET  /api/moderation/items               ?filter=new|public|removed|authors|runs &q= &limit= &offset=
 *   POST /api/moderation/levels/{id}/approve
 *   POST /api/moderation/levels/{id}/remove  {reason}
 *   POST /api/moderation/audio/{sha}/allow
 *   POST /api/moderation/authors/{vout}/block {blocked: bool}
 *   POST /api/moderation/settings            {review_before_publish: bool}
 *
 * Las que cambian algo devuelven `summary`: la cabecera se repinta sin otra petición.
 */
final class ModerationApiController
{
    private const FILTERS = ['new', 'public', 'removed', 'authors', 'runs'];
    private const SEARCH_MAX_LEN = 80;

    public function summary(Request $req): Response
    {
        return Response::json(ModerationService::summary());
    }

    public function items(Request $req): Response
    {
        $filter = (string) $req->query('filter', 'new');
        if (!in_array($filter, self::FILTERS, true)) {
            throw new ValidationException(['filter' => 'Debe ser ' . implode(', ', self::FILTERS) . '.']);
        }
        $search = Validator::string($req->query('q', ''), ['min' => 0, 'max' => self::SEARCH_MAX_LEN, 'required' => false, 'field' => 'q']);
        $limit  = Validator::int($req->query('limit', 20), ['min' => 1, 'max' => 50, 'field' => 'limit']);
        $offset = Validator::int($req->query('offset', 0), ['min' => 0, 'max' => 100_000, 'field' => 'offset']);

        [$items, $total] = match ($filter) {
            'removed' => [AudioBlock::page($search, $limit, $offset), AudioBlock::count($search)],
            'authors' => [User::publishBlocked($search, $limit, $offset), User::countPublishBlocked($search)],
            'runs'    => [self::presentRuns(LevelRun::playedLevelIds($search, $limit, $offset)), LevelRun::countPlayedLevels($search)],
            default   => [
                self::present(Level::findForModeration($filter, $search, $limit, $offset)),
                Level::countForModeration($filter, $search),
            ],
        };
        return Response::json([
            'filter' => $filter,
            'items'  => $items,
            'total'  => $total,
            'limit'  => $limit,
            'offset' => $offset,
        ]);
    }

    /** @param array<string, string> $params */
    public function approve(Request $req, array $params): Response
    {
        $level = self::level($params);
        if ($level === null) {
            return Response::json(['error' => 'not_found'], 404);
        }
        try {
            $fresh = ModerationService::approve($level);
        } catch (\DomainException) {
            return Response::json(['error' => 'nothing_to_approve', 'message' => 'Su autor la ha retirado.'], 409);
        }
        return self::done(['level' => self::present([$fresh])[0]]);
    }

    /** @param array<string, string> $params */
    public function remove(Request $req, array $params): Response
    {
        $level = self::level($params);
        if ($level === null) {
            return Response::json(['error' => 'not_found'], 404);
        }
        $reason = $req->input('reason');
        if (!is_string($reason) || !in_array($reason, AudioBlock::REASONS, true)) {
            throw new ValidationException(['reason' => 'Debe ser ' . implode(', ', AudioBlock::REASONS) . '.']);
        }
        try {
            $removed = ModerationService::remove($level, $reason, AuthContext::user());
        } catch (\DomainException $e) {
            return Response::json([
                'error'   => $e->getMessage(),
                'message' => $e->getMessage() === 'official' ? 'Los niveles oficiales no se retiran desde aquí.' : 'Ya no está publicada.',
            ], 409);
        }
        return self::done(['removed' => $removed]);
    }

    /** @param array<string, string> $params */
    public function allow(Request $req, array $params): Response
    {
        $sha = Validator::string($params['sha'] ?? null, ['pattern' => '/^[0-9a-f]{64}$/', 'field' => 'sha']);
        if (!AudioBlock::remove($sha)) {
            return Response::json(['error' => 'not_found'], 404);
        }
        return self::done();
    }

    /** @param array<string, string> $params */
    public function block(Request $req, array $params): Response
    {
        $author = User::findByVoutId((string) ($params['vout'] ?? ''));
        if ($author === null) {
            return Response::json(['error' => 'not_found'], 404);
        }
        $blocked = Validator::bool($req->input('blocked'), ['field' => 'blocked']);
        if (!$blocked) {
            $author->setPublishBlocked(false);
            return self::done(['removed' => 0]);
        }
        if (Moderators::includes($author)) {
            return Response::json(['error' => 'is_moderator', 'message' => 'Quien modera no se puede bloquear.'], 409);
        }
        return self::done(['removed' => ModerationService::blockAuthor($author)]);
    }

    public function settings(Request $req): Response
    {
        AppSetting::setBool(
            AppSetting::REVIEW_BEFORE_PUBLISH,
            Validator::bool($req->input('review_before_publish'), ['field' => 'review_before_publish']),
        );
        return self::done();
    }

    /**
     * Un nivel como lo ve quien modera: el de siempre más en qué punto está.
     *
     * @param list<Level> $levels
     * @return list<array<string, mixed>>
     */
    private static function present(array $levels): array
    {
        $shaped = LevelPresenter::many($levels, AuthContext::user());
        foreach ($levels as $i => $level) {
            $shaped[$i] += [
                'review_pending' => $level->reviewPending,
                'published_at'   => $level->publishedAt,
                'reviewed_at'    => $level->reviewedAt,
            ];
        }
        return $shaped;
    }

    /**
     * Niveles del catálogo (también los oficiales) con hasta dónde llega la gente en
     * los últimos 30 días, en el orden pedido.
     *
     * @param list<int> $ids
     * @return list<array<string, mixed>>
     */
    private static function presentRuns(array $ids): array
    {
        $levels = array_values(array_filter(array_map(Level::findById(...), $ids)));
        $stats = LevelRun::statsFor($ids);
        $shaped = LevelPresenter::many($levels, AuthContext::user());
        foreach ($levels as $i => $level) {
            $shaped[$i]['runs'] = $stats[$level->id];
        }
        return $shaped;
    }

    /** @param array<string, mixed> $extra */
    private static function done(array $extra = []): Response
    {
        return Response::json($extra + ['summary' => ModerationService::summary()]);
    }

    /** @param array<string, string> $params */
    private static function level(array $params): ?Level
    {
        return Level::findById(Validator::int($params['id'] ?? null, ['min' => 1, 'field' => 'id']));
    }
}
