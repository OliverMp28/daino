<?php
declare(strict_types=1);

namespace App\Controllers\Api;

use App\Core\AuthContext;
use App\Core\Request;
use App\Core\Response;
use App\Core\ValidationException;
use App\Models\Find;

/**
 * Lo encontrado que no es de un nivel (T18).
 *
 *   GET  /api/finds              lo de quien pregunta.
 *   POST /api/finds { finds: [] } suma lo suyo y devuelve todo. Se manda también lo que se
 *                                encontró sin conexión: sumar dos veces no hace nada.
 */
final class FindApiController
{
    public function index(Request $req): Response
    {
        return Response::json(['finds' => Find::forUser(AuthContext::user()->id)]);
    }

    public function store(Request $req): Response
    {
        $ids = $req->input('finds');
        if (!is_array($ids) || !array_is_list($ids) || count($ids) > 32 || array_filter($ids, 'is_string') !== $ids) {
            throw new ValidationException(['finds' => 'Tiene que ser una lista de textos.']);
        }
        $user = AuthContext::user();
        Find::add($user->id, $ids);

        return Response::json(['finds' => Find::forUser($user->id)]);
    }
}
