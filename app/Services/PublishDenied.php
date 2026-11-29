<?php
declare(strict_types=1);

namespace App\Services;

/**
 * No se puede publicar, y por qué (T07). El controlador lo convierte en la
 * respuesta; el mensaje es para el jugador.
 */
final class PublishDenied extends \RuntimeException
{
    public function __construct(
        public readonly string $error,
        string $message,
        public readonly int $status = 409,
    ) {
        parent::__construct($message);
    }
}
