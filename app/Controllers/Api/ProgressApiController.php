<?php
declare(strict_types=1);

namespace App\Controllers\Api;

use App\Core\AuthContext;
use App\Core\Request;
use App\Core\Response;
use App\Core\ValidationException;
use App\Core\Validator;
use App\Models\Fossil;
use App\Models\Level;
use App\Models\Progress;
use App\Models\Ranking;
use App\Services\Moderators;
use App\Services\Scoring;

/**
 * ProgressApiController — POST /api/progress.
 *
 * Recalcula el ranking de quien juega (`Ranking::recompute`, mismo request).
 * `Progress::upsert` no degrada (GREATEST en SQL); el ranking se recalcula
 * desde la fuente de verdad (`progress`) tras cada upsert.
 *
 * El servidor no ve la partida, pero sí el chart: una marca con más puntos de los que
 * el nivel puede dar, o contada con otra escala (una pestaña abierta desde antes de
 * cambiarla), no se guarda (`Scoring`, T09).
 *
 * Con la partida llegan también los fósiles que quien juega tiene de ese nivel (T14.1):
 * se suman a los suyos. Un cliente anterior no los manda.
 *
 * Auth: Bearer obligatorio (rutas en grupo `AuthMiddleware`). El user lo
 * lee de AuthContext, no del JWT directamente.
 */
final class ProgressApiController
{
    public function store(Request $req): Response
    {
        $user = AuthContext::user();

        $levelId   = Validator::int($req->input('level_id'),   ['min' => 1,   'field' => 'level_id']);
        $percentage = Validator::int($req->input('percentage'), ['min' => 0,   'max' => 100,        'field' => 'percentage']);
        $points    = Validator::int($req->input('points'),     ['min' => 0,   'max' => 100_000_000, 'field' => 'points']);
        $fossils   = Validator::int($req->input('fossils', 0), ['min' => 0,   'max' => Fossil::ALL, 'field' => 'fossils']);
        // Con qué aspecto iba (T21.4). Un cliente anterior no lo manda.
        $look      = ['required' => false, 'max' => 16, 'pattern' => '/^[a-z][a-z-]*$/D'];
        $skin      = Validator::string($req->input('skin'), ['field' => 'skin'] + $look) ?: null;
        $outfit    = Validator::string($req->input('outfit'), ['field' => 'outfit'] + $look) ?: null;
        Validator::int($req->input('scoring'), ['min' => Scoring::VERSION, 'max' => Scoring::VERSION, 'field' => 'scoring']);

        // Solo de un nivel que quien juega puede ver: uno retirado o el privado de
        // otro no existen para él (T07).
        $level = Level::findById($levelId);
        if ($level === null || !$level->visibleTo($user, Moderators::includes($user))) {
            return Response::json(
                ['error' => 'not_found', 'message' => "Level {$levelId} no existe."],
                404,
            );
        }

        // Sin chart guardado (un nivel propio que aún se analiza) no hay máximo que
        // comprobar: cuenta hasta dónde llegó, sin puntos.
        $chart = Level::findChart($level->id);
        $max = $chart === null ? 0 : Scoring::maxPoints($chart['json']);
        if ($chart === null) {
            $points = 0;
        } elseif ($points > $max) {
            throw new ValidationException(['points' => "Este nivel da como mucho {$max} puntos."]);
        }

        $progress = Progress::upsert($user->id, $levelId, $percentage, $points);
        if ($percentage === 100 && $skin !== null) {
            Progress::finished($user->id, $levelId, $skin, $outfit);
        }
        $ranking  = Ranking::recompute($user->id);
        Fossil::add($user->id, $levelId, $fossils);

        return Response::json([
            'progress' => [
                'id'           => $progress->id,
                'user_id'      => $progress->userId,
                'level_id'     => $progress->levelId,
                'percentage'   => $progress->percentage,
                'points'       => $progress->points,
                'best_run_at'  => $progress->bestRunAt,
            ],
            'ranking' => [
                'total_points'   => $ranking->totalPoints,
                'avg_percentage' => $ranking->avgPercentage,
                'levels_played'  => $ranking->levelsPlayed,
                'updated_at'     => $ranking->updatedAt,
            ],
        ]);
    }
}
