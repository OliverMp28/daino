<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Core\Env;

/**
 * RateLimiter — cuántas veces puede pedir algo una misma conexión en un rato (T20).
 *
 * Para lo que se puede escribir SIN cuenta: ahí no hay cupo por persona que valga, porque
 * quien quiera abusar dice ser otra cada vez. Una casa o un instituto salen todos por la
 * misma dirección, así que los topes son holgados: frenan a un programa, no a un grupo.
 *
 * De la dirección se guarda un hash con la clave de la app, y solo mientras cuenta.
 */
final class RateLimiter
{
    /**
     * Suma una petición. false: ya ha pasado del tope y no hay que atenderla.
     *
     * @param string $action  Qué se está pidiendo (cada cosa lleva su cuenta).
     */
    public static function allow(string $action, string $ip, int $max, int $perSeconds): bool
    {
        $pdo = Database::getInstance();
        $bucket = hash_hmac('sha256', "{$action}|{$ip}", Env::string('APP_KEY', ''));
        // `hits` se calcula antes de tocar `resets_at`: MariaDB asigna de izquierda a derecha.
        $pdo->prepare(
            'INSERT INTO rate_limits (bucket, hits, resets_at)
             VALUES (:bucket, 1, NOW() + INTERVAL :fresh SECOND)
             ON DUPLICATE KEY UPDATE
                 hits = IF(resets_at <= NOW(), 1, hits + 1),
                 resets_at = IF(resets_at <= NOW(), NOW() + INTERVAL :again SECOND, resets_at)',
        )->execute(['bucket' => $bucket, 'fresh' => $perSeconds, 'again' => $perSeconds]);

        $stmt = $pdo->prepare('SELECT hits FROM rate_limits WHERE bucket = :bucket');
        $stmt->execute(['bucket' => $bucket]);
        return (int) $stmt->fetchColumn() <= $max;
    }

    /** Olvida lo que ya no cuenta. */
    public static function purge(): void
    {
        Database::getInstance()->exec('DELETE FROM rate_limits WHERE resets_at <= NOW() LIMIT 500');
    }
}
