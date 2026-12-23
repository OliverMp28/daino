<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

/**
 * LevelRun — cuántas partidas de cada nivel acaban en cada decena de porcentaje
 * (T11.3). Es un contador, no un registro: no sabe quién jugó.
 */
final class LevelRun
{
    /** Decena de una partida superada. */
    public const FINISHED = 10;

    /** Ventana de la lista de «Moderar»: lo que pasa ahora, no la historia entera. */
    public const STATS_DAYS = 30;

    /** Suma una partida que llegó al `percentage` % (100 = superada). */
    public static function count(int $levelId, int $percentage, bool $practice): void
    {
        Database::getInstance()->prepare(
            'INSERT INTO level_runs (level_id, day, practice, bucket, runs)
             VALUES (:level_id, UTC_DATE(), :practice, :bucket, 1)
             ON DUPLICATE KEY UPDATE runs = runs + 1',
        )->execute([
            'level_id' => $levelId,
            'practice' => $practice ? 1 : 0,
            'bucket'   => min(self::FINISHED, intdiv(max(0, $percentage), 10)),
        ]);
    }

    /**
     * Niveles del catálogo con partidas en la ventana, los más jugados primero.
     *
     * @return list<int>
     */
    public static function playedLevelIds(string $search, int $limit, int $offset): array
    {
        [$sql, $params] = self::playedSql($search);
        $stmt = Database::getInstance()->prepare(
            "SELECT r.level_id {$sql} GROUP BY r.level_id ORDER BY SUM(r.runs) DESC, r.level_id LIMIT {$limit} OFFSET {$offset}",
        );
        $stmt->execute($params);
        return array_map('intval', $stmt->fetchAll(\PDO::FETCH_COLUMN));
    }

    public static function countPlayedLevels(string $search = ''): int
    {
        [$sql, $params] = self::playedSql($search);
        $stmt = Database::getInstance()->prepare("SELECT COUNT(DISTINCT r.level_id) {$sql}");
        $stmt->execute($params);
        return (int) $stmt->fetchColumn();
    }

    /**
     * Las cuentas de unos niveles en la ventana, en una consulta.
     *
     * @param list<int> $levelIds
     * @return array<int, array{buckets: list<int>, practice: int}>  por nivel; `buckets`
     *         son las partidas de verdad que acabaron en cada decena (la última, superado).
     */
    public static function statsFor(array $levelIds): array
    {
        if ($levelIds === []) {
            return [];
        }
        $in = implode(',', array_fill(0, count($levelIds), '?'));
        $stmt = Database::getInstance()->prepare(
            "SELECT level_id, practice, bucket, SUM(runs) AS runs FROM level_runs
             WHERE level_id IN ({$in}) AND day > UTC_DATE() - INTERVAL " . self::STATS_DAYS . ' DAY
             GROUP BY level_id, practice, bucket',
        );
        $stmt->execute($levelIds);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $id = (int) $row['level_id'];
            $out[$id] ??= ['buckets' => array_fill(0, self::FINISHED + 1, 0), 'practice' => 0];
            if ((int) $row['practice'] === 1) {
                $out[$id]['practice'] += (int) $row['runs'];
            } else {
                $out[$id]['buckets'][(int) $row['bucket']] = (int) $row['runs'];
            }
        }
        return $out;
    }

    /** @return array{0: string, 1: array<string, string>} */
    private static function playedSql(string $search): array
    {
        $sql = 'FROM level_runs r JOIN levels l ON l.id = r.level_id
                WHERE l.is_public = TRUE AND r.day > UTC_DATE() - INTERVAL ' . self::STATS_DAYS . ' DAY';
        if ($search === '') {
            return [$sql, []];
        }
        $like = Database::likePattern($search);
        return [$sql . ' AND (l.title LIKE :q1 OR l.artist LIKE :q2)', ['q1' => $like, 'q2' => $like]];
    }
}
