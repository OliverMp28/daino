<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

/**
 * Fossil — los fósiles que ha encontrado cada persona en cada nivel (T14.1).
 *
 * Tres por nivel, como máscara de bits. Dónde están lo decide el cliente a partir del
 * chart (resources/js/game/systems/fossils.js) y aquí solo se suman: lo encontrado no se
 * pierde. No dan puntos ni ventaja (solo ropa para el Dino), así que el servidor no
 * comprueba que de verdad se cogieran.
 */
final class Fossil
{
    /** Los tres de un nivel. */
    public const ALL = 7;

    /** Suma los de `$mask` a los que ya tenía en ese nivel. */
    public static function add(int $userId, int $levelId, int $mask): void
    {
        $mask &= self::ALL;
        if ($mask === 0) {
            return;
        }
        Database::getInstance()->prepare(
            'INSERT INTO fossils (user_id, level_id, found) VALUES (:user_id, :level_id, :found)
             ON DUPLICATE KEY UPDATE found = found | VALUES(found)',
        )->execute(['user_id' => $userId, 'level_id' => $levelId, 'found' => $mask]);
    }

    /**
     * Todos los suyos.
     *
     * @return array<int, int>  máscara por level_id
     */
    public static function forUser(int $userId): array
    {
        $stmt = Database::getInstance()->prepare('SELECT level_id, found FROM fossils WHERE user_id = :user_id');
        $stmt->execute(['user_id' => $userId]);
        return array_map('intval', $stmt->fetchAll(\PDO::FETCH_KEY_PAIR));
    }
}
