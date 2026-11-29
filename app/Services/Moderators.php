<?php
declare(strict_types=1);

namespace App\Services;

use App\Models\User;

/**
 * Quién modera las canciones de los jugadores (T07). Se concede con
 * `php scripts/moderator.php add <usuario>` y queda en su ficha (`users.moderator_since`),
 * ligado a su vout_id: el nombre de usuario se puede cambiar, y lo podría coger otro.
 */
final class Moderators
{
    public static function includes(?User $user): bool
    {
        return $user !== null && $user->moderatorSince !== null;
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

    /**
     * Concede o quita el permiso a quien se llame así (o tenga ese vout_id).
     *
     * El nombre es el que Daino tiene guardado: el de la última vez que entró. Si dos
     * fichas coinciden (alguien dejó ese nombre y otro lo cogió) no se adivina.
     *
     * @return array{user: ?User, changed: bool, candidates: list<User>}
     *         `user`: a quién se le ha aplicado. null: no hay nadie (`candidates` vacía)
     *         o hay varios y hay que elegir por su vout_id.
     */
    public static function set(string $who, bool $moderator): array
    {
        $candidates = User::findByNameOrVoutId(ltrim(trim($who), '@'));
        if (count($candidates) !== 1) {
            return ['user' => null, 'changed' => false, 'candidates' => $candidates];
        }
        $user = $candidates[0];
        $changed = self::includes($user) !== $moderator;
        if ($changed) {
            $user->setModerator($moderator);
        }
        return ['user' => $user, 'changed' => $changed, 'candidates' => $candidates];
    }
}
