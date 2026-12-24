<?php
declare(strict_types=1);

namespace App\Controllers\Api;

use App\Core\AuthContext;
use App\Core\Request;
use App\Core\Response;
use App\Models\Fossil;

/**
 * GET /api/fossils — los fósiles de quien pregunta, por nivel (T14.1).
 *
 * Se guardan con la partida (`POST /api/progress`); esto es para saber cuáles tiene al
 * entrar desde otro navegador.
 */
final class FossilApiController
{
    public function index(Request $req): Response
    {
        return Response::json(['levels' => (object) Fossil::forUser(AuthContext::user()->id)]);
    }
}
