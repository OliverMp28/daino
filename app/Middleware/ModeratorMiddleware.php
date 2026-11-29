<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\AuthContext;
use App\Core\Request;
use App\Core\Response;
use App\Services\Moderators;
use Closure;

/**
 * Solo quien modera (T07). Va detrás de AuthMiddleware. A los demás se les
 * responde lo mismo que a una ruta que no existe.
 */
final class ModeratorMiddleware
{
    public function __invoke(Request $req, Closure $next): Response
    {
        if (!Moderators::includes(AuthContext::tryUser())) {
            return Response::json(['error' => 'not_found'], 404);
        }
        return $next($req);
    }
}
