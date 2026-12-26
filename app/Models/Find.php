<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

/**
 * Find — lo que ha encontrado cada persona y no es de un nivel (T18).
 *
 * Como los fósiles (`Fossil`): lo decide el cliente, aquí solo se guarda, no se pierde y no
 * da puntos ni ventaja. Uno que el servidor no conoce no se guarda.
 */
final class Find
{
    /** Los mismos ids que resources/js/game/finds.js. */
    public const KNOWN = ['call-ice', 'call-pirate', 'call-city', 'call-prehistory', 'together'];

    /** @param list<string> $ids  Los desconocidos se ignoran: un cliente más nuevo puede traer otros. */
    public static function add(int $userId, array $ids): void
    {
        $ids = array_values(array_intersect(self::KNOWN, $ids));
        if ($ids === []) {
            return;
        }
        $rows = implode(', ', array_fill(0, count($ids), '(?, ?)'));
        $values = array_merge(...array_map(static fn (string $id): array => [$userId, $id], $ids));
        Database::getInstance()->prepare("INSERT IGNORE INTO finds (user_id, find_id) VALUES {$rows}")->execute($values);
    }

    /** @return list<string> */
    public static function forUser(int $userId): array
    {
        $stmt = Database::getInstance()->prepare('SELECT find_id FROM finds WHERE user_id = :user_id ORDER BY found_at, find_id');
        $stmt->execute(['user_id' => $userId]);
        return $stmt->fetchAll(\PDO::FETCH_COLUMN);
    }
}
