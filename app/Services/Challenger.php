<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\AuthContext;
use App\Core\Request;
use App\Models\User;

/**
 * Challenger — quién juega un reto (T20): su cuenta, su navegador, o las dos cosas.
 *
 * Sin cuenta se le reconoce por un número al azar que guarda su navegador y manda en la
 * cabecera `X-Daino-Key`. No dice quién es: solo que vuelve la misma persona. Aquí se queda
 * en su hash: con la base de datos en la mano no se puede escribir en nombre de nadie.
 *
 * Cómo se llama lo dice su cuenta o, sin ella, lo que quiera poner (GuestName).
 */
final class Challenger
{
    public function __construct(
        public readonly ?User $user,
        public readonly ?string $guestKey,
        public readonly ?string $guestName = null,
    ) {
    }

    /**
     * @throws ChallengeDenied  Con un token que ya no vale. No es alguien sin cuenta: apuntarle
     *         como invitado le daría dos carreras. El navegador lo renueva y repite.
     */
    public static function of(Request $req): self
    {
        if ($req->bearerToken() !== null && AuthContext::tryUser() === null) {
            throw new ChallengeDenied('invalid_token', 'Tu sesión se está renovando. Prueba otra vez.', 401);
        }
        $key = $req->header('x-daino-key') ?? '';
        return new self(
            AuthContext::tryUser(),
            preg_match('/^[0-9a-f]{32}$/D', $key) === 1 ? hash('sha256', $key) : null,
            GuestName::clean($req->input('name')),
        );
    }

    /** ¿Se sabe algo de quién es? Sin nada, ni su marca se podría mejorar luego. */
    public function known(): bool
    {
        return $this->user !== null || $this->guestKey !== null;
    }

    /**
     * De unas filas de un reto, la suya: la de su cuenta y, si no tiene, la que dejó sin
     * ella en este navegador.
     *
     * @param list<array<string, mixed>> $entries
     * @return array<string, mixed>|null
     */
    public function own(array $entries): ?array
    {
        $asGuest = null;
        foreach ($entries as $e) {
            if ($this->user !== null && $e['user_id'] !== null && (int) $e['user_id'] === $this->user->id) {
                return $e;
            }
            if ($this->guestKey !== null && $e['guest_key'] === $this->guestKey) {
                $asGuest = $e;
            }
        }
        return $asGuest;
    }

    /**
     * Con cuenta: la fila que se dejó sin ella en este navegador. Puede ser suya, de antes de
     * entrar, o de quien comparte el ordenador: por eso se pregunta (ChallengeService::claim).
     *
     * @param list<array<string, mixed>> $entries
     * @return array<string, mixed>|null
     */
    public function leftHere(array $entries): ?array
    {
        if ($this->user === null || $this->guestKey === null) {
            return null;
        }
        foreach ($entries as $e) {
            if ($e['guest_key'] === $this->guestKey) {
                return $e;
            }
        }
        return null;
    }
}
