<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Core\Env;
use App\Models\AudioBlock;
use App\Models\Level;
use App\Models\User;

/**
 * Qué se puede publicar (T07). Se pregunta al subir, al reintentar y al confirmar:
 * entre un paso y otro quien modera puede haber bloqueado el audio o a su autor.
 * Y, antes de eso, cuántas canciones puede guardar alguien en «Míos» (T23).
 *
 * Los cupos protegen un servidor pequeño: el disco (un MP3 por nivel) y la cola
 * del analizador (minutos de CPU por canción). 0 = sin límite.
 */
final class PublishPolicy
{
    /**
     * Antes de guardar una canción nueva en «Míos»: aunque no se publique, ocupa sitio en
     * la base de datos (su nivel y su análisis, unos 100 KB).
     *
     * @throws PublishDenied
     */
    public static function assertCanCreate(User $author): void
    {
        $max = Env::int('LEVELS_MAX_PER_USER', 100);
        if ($max > 0 && !Moderators::includes($author) && Level::countByUser($author->id) >= $max) {
            throw new PublishDenied('quota_mine', "Ya tienes {$max} canciones en «Míos»: borra alguna para guardar otra.");
        }
    }

    /**
     * Minutos que puede durar una canción para publicarla, o null si esta cabe. El
     * analizador descodifica la canción entera en memoria: una más larga lo mata.
     */
    public static function maxMinutesIfTooLong(Level $level): ?int
    {
        $max = Env::int('PUBLISH_MAX_MINUTES', 7);
        $seconds = $level->durationMs !== null ? $level->durationMs / 1000 : $level->durationSec;
        return $max > 0 && $seconds > $max * 60 ? $max : null;
    }

    /**
     * Antes de subir o de volver a analizar.
     *
     * @throws PublishDenied
     */
    public static function assertCanStart(User $author, Level $level, ?string $audioSha256): void
    {
        self::assertNotBlocked($author, $audioSha256);
        $maxMinutes = self::maxMinutesIfTooLong($level);
        if ($maxMinutes !== null) {
            throw new PublishDenied('too_long', "Para publicar una canción no puede durar más de {$maxMinutes} minutos. Puedes seguir jugándola tú.");
        }
        if (Moderators::includes($author)) {
            return;
        }
        $maxLevels = Env::int('PUBLISH_MAX_PER_USER', 20);
        if ($maxLevels > 0 && self::count('file_path IS NOT NULL', $author->id, $level->id) >= $maxLevels) {
            throw new PublishDenied('quota_levels', "Ya tienes {$maxLevels} canciones publicadas o a punto de publicarse: retira alguna para publicar otra.");
        }
        $maxAnalyzing = Env::int('PUBLISH_MAX_ANALYZING', 2);
        if (PublishService::analyzerEnabled() && $maxAnalyzing > 0
            && self::count('pending_public = TRUE', $author->id, $level->id) >= $maxAnalyzing) {
            $which = $maxAnalyzing === 1 ? 'una canción tuya' : "{$maxAnalyzing} canciones tuyas";
            throw new PublishDenied('quota_analyzing', "Ahora mismo se están analizando {$which}: espera a que termine alguna.");
        }
    }

    /**
     * @throws PublishDenied
     */
    public static function assertNotBlocked(User $author, ?string $audioSha256): void
    {
        if ($author->publishBlockedAt !== null) {
            throw new PublishDenied('author_blocked', 'Tu cuenta no puede publicar canciones.', 403);
        }
        if (AudioBlock::reasonFor($audioSha256) !== null) {
            throw new PublishDenied('audio_blocked', 'Esta canción se retiró del catálogo y no se puede volver a publicar.', 403);
        }
    }

    private static function count(string $condition, int $userId, int $exceptLevelId): int
    {
        $stmt = Database::getInstance()->prepare(
            "SELECT COUNT(*) FROM levels WHERE user_id = :user AND id <> :except AND {$condition}",
        );
        $stmt->execute(['user' => $userId, 'except' => $exceptLevelId]);
        return (int) $stmt->fetchColumn();
    }
}
