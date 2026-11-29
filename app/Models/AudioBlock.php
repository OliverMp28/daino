<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

/**
 * AudioBlock — un audio que no se puede publicar (T07). Que un nivel esté "retirado
 * por moderación" es exactamente esto: que el hash de su audio está aquí.
 */
final class AudioBlock
{
    /** Motivos que puede elegir quien modera. La UI los traduce (ui/moderationModel.js). */
    public const REASONS = ['copyright', 'content', 'quality', 'other'];

    public static function add(string $sha, string $reason, Level $level, User $by): void
    {
        Database::getInstance()->prepare(
            'INSERT INTO audio_blocks (audio_sha256, reason, title, artist, author_id, blocked_by)
             VALUES (:sha, :reason, :title, :artist, :author, :blocked_by)
             ON DUPLICATE KEY UPDATE reason = VALUES(reason)',
        )->execute([
            'sha'        => $sha,
            'reason'     => $reason,
            'title'      => $level->title,
            'artist'     => $level->artist,
            'author'     => $level->userId,
            'blocked_by' => $by->id,
        ]);
    }

    /** @return bool true si estaba bloqueado. */
    public static function remove(string $sha): bool
    {
        $stmt = Database::getInstance()->prepare('DELETE FROM audio_blocks WHERE audio_sha256 = :sha');
        $stmt->execute(['sha' => $sha]);
        return $stmt->rowCount() > 0;
    }

    /**
     * Motivo por el que cada audio está bloqueado (los que no, no aparecen).
     *
     * @param list<string> $shas
     * @return array<string, string>
     */
    public static function reasonsFor(array $shas): array
    {
        $shas = array_values(array_unique($shas));
        if ($shas === []) {
            return [];
        }
        $in = implode(',', array_fill(0, count($shas), '?'));
        $stmt = Database::getInstance()->prepare("SELECT audio_sha256, reason FROM audio_blocks WHERE audio_sha256 IN ({$in})");
        $stmt->execute($shas);
        return $stmt->fetchAll(\PDO::FETCH_KEY_PAIR);
    }

    public static function reasonFor(?string $sha): ?string
    {
        return $sha === null ? null : (self::reasonsFor([$sha])[$sha] ?? null);
    }

    /**
     * @return list<array{audio_sha256: string, reason: string, title: string, artist: ?string, created_at: string, author: ?array{vout_id: string, username: string}}>
     */
    public static function page(string $search, int $limit, int $offset): array
    {
        [$where, $params] = self::searchSql($search);
        $stmt = Database::getInstance()->prepare(
            "SELECT b.audio_sha256, b.reason, b.title, b.artist, b.created_at, u.vout_id, u.username
             FROM audio_blocks b LEFT JOIN users u ON u.id = b.author_id
             {$where} ORDER BY b.created_at DESC, b.audio_sha256 LIMIT {$limit} OFFSET {$offset}",
        );
        $stmt->execute($params);
        return array_map(static fn (array $r): array => [
            'audio_sha256' => (string) $r['audio_sha256'],
            'reason'       => (string) $r['reason'],
            'title'        => (string) $r['title'],
            'artist'       => $r['artist'] === null ? null : (string) $r['artist'],
            'created_at'   => (string) $r['created_at'],
            'author'       => $r['vout_id'] === null ? null : ['vout_id' => (string) $r['vout_id'], 'username' => (string) $r['username']],
        ], $stmt->fetchAll());
    }

    public static function count(string $search = ''): int
    {
        [$where, $params] = self::searchSql($search);
        $stmt = Database::getInstance()->prepare("SELECT COUNT(*) FROM audio_blocks b LEFT JOIN users u ON u.id = b.author_id {$where}");
        $stmt->execute($params);
        return (int) $stmt->fetchColumn();
    }

    /** @return array{0: string, 1: array<string, string>} */
    private static function searchSql(string $search): array
    {
        if ($search === '') {
            return ['', []];
        }
        $like = Database::likePattern($search);
        return ['WHERE (b.title LIKE :q1 OR b.artist LIKE :q2 OR u.username LIKE :q3)', ['q1' => $like, 'q2' => $like, 'q3' => $like]];
    }
}
