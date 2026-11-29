<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Env;
use App\Models\User;

/**
 * Quién modera las canciones de los jugadores (T07): los `vout_id` de
 * MODERATOR_VOUT_IDS, separados por comas. Por id y no por nombre: el nombre de
 * usuario de Vout se puede cambiar, y lo podría coger otra persona. Sin la
 * variable, nadie.
 */
final class Moderators
{
    public static function includes(?User $user): bool
    {
        if ($user === null || $user->voutId === '') {
            return false;
        }
        $ids = array_map(
            static fn (string $id): string => strtolower(trim($id)),
            explode(',', Env::string('MODERATOR_VOUT_IDS', '')),
        );
        return in_array(strtolower($user->voutId), $ids, true);
    }

    /**
     * El perfil que recibe su dueño: el público y si puede moderar.
     *
     * @return array{vout_id: string, username: string, avatar_url: ?string, can_moderate: bool}
     */
    public static function ownProfile(User $user): array
    {
        return $user->publicProfile() + ['can_moderate' => self::includes($user)];
    }
}
