<?php
declare(strict_types=1);

namespace App\Controllers\Api;

use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Models\Level;
use App\Models\LevelRun;

/**
 * LevelRunApiController — POST /api/levels/{id}/runs {percentage, practice} (T11.3).
 *
 * Suma uno a la cuenta de hasta dónde se llega en un nivel del catálogo. Sin sesión
 * a propósito: ni lee quién juega ni lo guarda (el navegador lo manda sin
 * credenciales). Es una pista para mejorar los niveles, no una marca: no da puntos ni
 * sale en ningún ranking, así que inflarla no le sirve a nadie.
 */
final class LevelRunApiController
{
    /** @param array<string, string> $params */
    public function store(Request $req, array $params): Response
    {
        $levelId    = Validator::int($params['id'] ?? null, ['min' => 1, 'field' => 'id']);
        $percentage = Validator::int($req->input('percentage'), ['min' => 0, 'max' => 100, 'field' => 'percentage']);
        $practice   = Validator::bool($req->input('practice'), ['field' => 'practice']);

        $level = Level::findById($levelId);
        if ($level === null || !$level->isPublic) {
            return Response::json(['error' => 'not_found'], 404);
        }
        LevelRun::count($level->id, $percentage, $practice);
        return Response::json(['ok' => true]);
    }
}
