<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Models\AppSetting;
use App\Models\AudioBlock;
use App\Models\Level;
use App\Models\User;

/**
 * Lo que hace quien modera con las canciones de los jugadores (T07).
 *
 *   aprobar          publica lo que espera revisión, o da por visto lo publicado
 *   retirar          fuera del catálogo, audio borrado y ese audio bloqueado
 *   permitir         desbloquea el audio: su autor puede volver a publicarlo
 *                    (AudioBlock::remove)
 *   bloquear autor   no publica más, y lo suyo sale del catálogo
 *
 * Los oficiales son del juego: aquí no se tocan.
 */
final class ModerationService
{
    /**
     * @throws \DomainException 'nothing_to_approve'
     */
    public static function approve(Level $level): Level
    {
        return Database::transaction(static function () use ($level): Level {
            $fresh = Level::lock($level->id);
            if ($fresh === null || $fresh->isOfficial || (!$fresh->isPublic && !$fresh->reviewPending)) {
                throw new \DomainException('nothing_to_approve');
            }
            $fresh->approve();
            return $fresh;
        });
    }

    /**
     * Retira el nivel y bloquea su audio. El mismo archivo publicado por otras
     * cuentas sale también: se retira una canción, no una ficha.
     *
     * @return int  niveles que han dejado de estar publicados o en camino de estarlo
     * @throws \DomainException 'official' | 'not_published'
     */
    public static function remove(Level $level, string $reason, User $by): int
    {
        $files = [];
        $removed = Database::transaction(static function () use ($level, $reason, $by, &$files): int {
            $fresh = Level::lock($level->id);
            if ($fresh === null || (!$fresh->isPublic && !$fresh->reviewPending)) {
                throw new \DomainException('not_published');
            }
            if ($fresh->isOfficial) {
                throw new \DomainException('official');
            }
            $targets = [$fresh];
            if ($fresh->audioSha256 !== null) {
                AudioBlock::add($fresh->audioSha256, $reason, $fresh, $by);
                $targets = Level::findSubmittedByAudio($fresh->audioSha256);
            }
            foreach ($targets as $target) {
                $files[] = PublishService::withdrawInTransaction($target, 'removed');
            }
            return count($targets);
        });
        PublishService::deleteFiles($files);
        return $removed;
    }

    /**
     * @return int  niveles que han dejado de estar publicados o en camino de estarlo
     */
    public static function blockAuthor(User $author): int
    {
        $files = [];
        $removed = Database::transaction(static function () use ($author, &$files): int {
            $author->setPublishBlocked(true);
            $targets = Level::findSubmittedByUser($author->id);
            foreach ($targets as $target) {
                $files[] = PublishService::withdrawInTransaction($target, 'author_blocked');
            }
            return count($targets);
        });
        PublishService::deleteFiles($files);
        return $removed;
    }

    /**
     * Los números de la cabecera y del contador.
     *
     * @return array<string, mixed>
     */
    public static function summary(): array
    {
        return [
            'counts' => [
                'new'     => Level::countForModeration(Level::MODERATION_NEW),
                'public'  => Level::countForModeration(Level::MODERATION_PUBLIC),
                'removed' => AudioBlock::count(),
                'authors' => User::countPublishBlocked(),
            ],
            'review_before_publish' => AppSetting::bool(AppSetting::REVIEW_BEFORE_PUBLISH),
            'storage' => FileUploadService::uploadsUsage(),
        ];
    }
}
