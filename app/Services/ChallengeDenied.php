<?php
declare(strict_types=1);

namespace App\Services;

/**
 * No se puede hacer eso con un reto, y por qué (T20). El controlador lo convierte en la
 * respuesta; el mensaje es para quien juega.
 */
final class ChallengeDenied extends \RuntimeException
{
    public function __construct(
        public readonly string $error,
        string $message,
        public readonly int $status = 409,
    ) {
        parent::__construct($message);
    }
}
