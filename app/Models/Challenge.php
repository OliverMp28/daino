<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

/**
 * Challenge — un reto y las carreras que se han dejado en él (T20).
 *
 * Aquí solo se guarda y se lee; las reglas (quién puede, cuántos caben, qué se comprueba de
 * una carrera) son de App\Services\ChallengeService.
 *
 * Las filas de `challenge_entries` van siempre SIN la cinta (un par de KB cada una): se pide
 * aparte, la de aquel contra quien se va a correr.
 */
final class Challenge
{
    private const ENTRY_COLUMNS = 'e.id, e.challenge_id, e.user_id, e.guest_key, e.guest_no, e.guest_name, e.is_host,
        e.points, e.percentage, e.reached_ms, e.skin, e.outfit, e.set_at, u.username';

    /** El orden de la tabla: puntos, hasta dónde se llegó y, a igualdad, quien lo hizo antes. */
    private const ENTRY_ORDER = 'e.points DESC, e.reached_ms DESC, e.set_at, e.id';

    public function __construct(
        public readonly int $id,
        public readonly string $code,
        public readonly int $levelId,
        public readonly string $chartHash,
        public string $activeAt,
    ) {
    }

    public static function create(string $code, int $levelId, string $chartHash): self
    {
        $pdo = Database::getInstance();
        $pdo->prepare('INSERT INTO challenges (code, level_id, chart_hash) VALUES (:code, :level_id, :chart_hash)')
            ->execute(['code' => $code, 'level_id' => $levelId, 'chart_hash' => $chartHash]);
        return self::findByCode($code) ?? throw new \RuntimeException('El reto recién creado no aparece.');
    }

    /** @param bool $lock  Dentro de una transacción: nadie más lo toca hasta que acabe. */
    public static function findByCode(string $code, bool $lock = false): ?self
    {
        $stmt = Database::getInstance()->prepare('SELECT * FROM challenges WHERE code = :code' . ($lock ? ' FOR UPDATE' : ''));
        $stmt->execute(['code' => $code]);
        $row = $stmt->fetch();
        return $row === false ? null : self::fromRow($row);
    }

    /** Alguien acaba de dejar una carrera: sigue vivo. */
    public function touch(): void
    {
        Database::getInstance()->prepare('UPDATE challenges SET active_at = NOW() WHERE id = :id')->execute(['id' => $this->id]);
        $this->activeAt = (string) Database::getInstance()->query('SELECT NOW()')->fetchColumn();
    }

    public function delete(): void
    {
        Database::getInstance()->prepare('DELETE FROM challenges WHERE id = :id')->execute(['id' => $this->id]);
    }

    /**
     * Las carreras de unos retos, cada uno en su orden.
     *
     * @param list<int> $ids
     * @return array<int, list<array<string, mixed>>>
     */
    public static function entriesOf(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $in = implode(',', array_fill(0, count($ids), '?'));
        $stmt = Database::getInstance()->prepare(
            'SELECT ' . self::ENTRY_COLUMNS . ' FROM challenge_entries e LEFT JOIN users u ON u.id = e.user_id
             WHERE e.challenge_id IN (' . $in . ') ORDER BY ' . self::ENTRY_ORDER,
        );
        $stmt->execute($ids);
        $out = array_fill_keys($ids, []);
        foreach ($stmt->fetchAll() as $row) {
            $out[(int) $row['challenge_id']][] = $row;
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    public function entries(): array
    {
        return self::entriesOf([$this->id])[$this->id];
    }

    /** Los bytes de la cinta de una carrera de este reto. */
    public function tapeOf(int $entryId): ?string
    {
        $stmt = Database::getInstance()->prepare('SELECT tape FROM challenge_entries WHERE id = :id AND challenge_id = :challenge_id');
        $stmt->execute(['id' => $entryId, 'challenge_id' => $this->id]);
        $tape = $stmt->fetchColumn();
        return is_string($tape) ? $tape : null;
    }

    /**
     * @param array{user_id: ?int, guest_key: ?string, guest_no: ?int, guest_name: ?string, is_host: bool} $who
     * @param array{points: int, percentage: int, reached_ms: int, skin: string, outfit: ?string, tape: string} $run
     */
    public function addEntry(array $who, array $run): void
    {
        Database::getInstance()->prepare(
            'INSERT INTO challenge_entries (challenge_id, user_id, guest_key, guest_no, guest_name, is_host, points, percentage, reached_ms, skin, outfit, tape)
             VALUES (:challenge_id, :user_id, :guest_key, :guest_no, :guest_name, :is_host, :points, :percentage, :reached_ms, :skin, :outfit, :tape)',
        )->execute(['challenge_id' => $this->id, 'is_host' => $who['is_host'] ? 1 : 0] + $who + $run);
    }

    /** @param array{points: int, percentage: int, reached_ms: int, skin: string, outfit: ?string, tape: string} $run */
    public static function improveEntry(int $entryId, array $run): void
    {
        Database::getInstance()->prepare(
            'UPDATE challenge_entries SET points = :points, percentage = :percentage, reached_ms = :reached_ms,
                    skin = :skin, outfit = :outfit, tape = :tape, set_at = NOW(3) WHERE id = :id',
        )->execute($run + ['id' => $entryId]);
    }

    /** Quien juega sin cuenta se cambia el nombre: en todos sus retos. */
    public static function nameGuest(string $guestKey, ?string $name): void
    {
        Database::getInstance()->prepare('UPDATE challenge_entries SET guest_name = :name WHERE guest_key = :guest_key')
            ->execute(['name' => $name, 'guest_key' => $guestKey]);
    }

    public static function makeHost(int $entryId): void
    {
        Database::getInstance()->prepare('UPDATE challenge_entries SET is_host = TRUE WHERE id = :id')->execute(['id' => $entryId]);
    }

    /** Una carrera hecha sin cuenta pasa a ser de una. */
    public static function giveEntryTo(int $entryId, int $userId): void
    {
        Database::getInstance()->prepare('UPDATE challenge_entries SET user_id = :user_id, guest_key = NULL, guest_no = NULL, guest_name = NULL WHERE id = :id')
            ->execute(['user_id' => $userId, 'id' => $entryId]);
    }

    public static function deleteEntry(int $entryId): void
    {
        Database::getInstance()->prepare('DELETE FROM challenge_entries WHERE id = :id')->execute(['id' => $entryId]);
    }

    /**
     * Los retos vivos de alguien, los últimos que se han movido primero. Los de un nivel que
     * ya no está en el catálogo, no.
     *
     * @return list<self>
     */
    public static function of(?int $userId, ?string $guestKey, int $days, int $limit): array
    {
        $stmt = Database::getInstance()->prepare(
            "SELECT c.* FROM challenges c JOIN levels l ON l.id = c.level_id AND l.is_public = TRUE
             WHERE c.active_at > NOW() - INTERVAL {$days} DAY
               AND EXISTS (SELECT 1 FROM challenge_entries e WHERE e.challenge_id = c.id AND (e.user_id = :user_id OR e.guest_key = :guest_key))
             ORDER BY c.active_at DESC, c.id DESC LIMIT {$limit}",
        );
        $stmt->execute(['user_id' => $userId, 'guest_key' => $guestKey]);
        return array_map(self::fromRow(...), $stmt->fetchAll());
    }

    /** Cuántos retos vivos ha abierto alguien. */
    public static function countHostedBy(?int $userId, ?string $guestKey, int $days): int
    {
        $stmt = Database::getInstance()->prepare(
            "SELECT COUNT(*) FROM challenge_entries e JOIN challenges c ON c.id = e.challenge_id
             WHERE e.is_host = TRUE AND (e.user_id = :user_id OR e.guest_key = :guest_key) AND c.active_at > NOW() - INTERVAL {$days} DAY",
        );
        $stmt->execute(['user_id' => $userId, 'guest_key' => $guestKey]);
        return (int) $stmt->fetchColumn();
    }

    /** Borra lo que nadie juega desde hace `days` días y, si aún son más de `max`, lo más parado. */
    public static function purge(int $days, int $max): void
    {
        $pdo = Database::getInstance();
        $pdo->exec("DELETE FROM challenges WHERE active_at <= NOW() - INTERVAL {$days} DAY LIMIT 200");
        $over = (int) $pdo->query('SELECT COUNT(*) FROM challenges')->fetchColumn() - $max;
        if ($over > 0) {
            $pdo->exec('DELETE FROM challenges ORDER BY active_at LIMIT ' . min(200, $over));
        }
    }

    /** @param array<string, mixed> $row */
    private static function fromRow(array $row): self
    {
        return new self(
            id:        (int) $row['id'],
            code:      (string) $row['code'],
            levelId:   (int) $row['level_id'],
            chartHash: (string) $row['chart_hash'],
            activeAt:  (string) $row['active_at'],
        );
    }
}
