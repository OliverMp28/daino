<?php
declare(strict_types=1);

namespace App\Services;

/**
 * Scoring — lo más que se puede sacar en un nivel (T09, doc 10).
 *
 * Los puntos los cuenta el navegador (resources/js/game/systems/scoring.js): cada
 * acción superada, 100, y pulsar en el golpe, hasta 100 más. El servidor no ve la
 * partida, pero sí tiene el chart: sabe cuántas acciones hay y no acepta una marca
 * que pase de todas superadas y todas clavadas.
 *
 * Los dos lados dicen lo mismo; tests/js/scoring.test.mjs lo comprueba. Si cambia
 * la escala: VERSION aquí y SCORE_VERSION allí, y una migración que reinicie las
 * marcas (como la 018).
 */
final class Scoring
{
    /** Escala de los puntos. Una marca de otra (una pestaña vieja) no se guarda. */
    public const VERSION = 2;

    /** Superar una acción (100) y clavarla (100). */
    public const MAX_PER_ACTION = 200;

    /**
     * Máximo de un chart guardado. Un anillo y el obstáculo que salta van en el mismo
     * instante y son una sola acción, así que se cuentan instantes, no eventos.
     *
     * @param float $untilS  Solo lo que hay hasta ese instante de la canción: lo más que ha
     *                       podido sacar quien cayó ahí.
     */
    public static function maxPoints(string $chartJson, float $untilS = INF): int
    {
        $chart = json_decode($chartJson, true, 32, JSON_THROW_ON_ERROR);
        $actions = [];
        foreach ($chart['events'] ?? [] as $e) {
            $type = $e['type'] ?? null;
            if (($type === 'obstacle' || $type === 'hold') && $e['t'] <= $untilS) {
                $actions[(string) $e['t']] = true;
            }
        }
        return count($actions) * self::MAX_PER_ACTION;
    }
}
