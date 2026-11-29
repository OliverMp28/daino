<?php
declare(strict_types=1);

/**
 * Quién modera las canciones de los jugadores (la pestaña «Moderar»).
 *
 *     php scripts/moderator.php add <usuario>      le deja moderar
 *     php scripts/moderator.php remove <usuario>   se lo quita
 *     php scripts/moderator.php list               quién modera
 *
 * En Coolify: la Terminal del servicio daino-php. Vale al momento; quien tenga Daino
 * abierto lo ve al recargar.
 *
 * <usuario>: su nombre en Vout, o su vout_id. Por nombre y no por correo: Daino no
 * guarda correos (solo pide a Vout el perfil público). Tiene que haber entrado en
 * Daino al menos una vez con su cuenta.
 */

require __DIR__ . '/../app/bootstrap.php';

use App\Models\User;
use App\Services\Moderators;

restore_exception_handler();

$action = $argv[1] ?? '';
$who = trim($argv[2] ?? '');

if ($action === 'list') {
    $moderators = User::moderators();
    if ($moderators === []) {
        echo "Nadie modera. Para dar el permiso: php scripts/moderator.php add <usuario>\n";
    }
    foreach ($moderators as $user) {
        echo "{$user->username}  (vout_id {$user->voutId}, desde {$user->moderatorSince})\n";
    }
    exit(0);
}

if (!in_array($action, ['add', 'remove'], true) || $who === '') {
    fwrite(STDERR, "Uso: php scripts/moderator.php add|remove <usuario>   ·   php scripts/moderator.php list\n");
    exit(2);
}

$result = Moderators::set($who, $action === 'add');
if ($result['user'] === null) {
    if ($result['candidates'] === []) {
        fwrite(STDERR, "No hay nadie con el nombre o vout_id «{$who}». Tiene que haber entrado en Daino al menos una vez con su cuenta de Vout.\n");
        if (str_contains($who, '@') && !str_starts_with($who, '@')) {
            fwrite(STDERR, "Parece un correo: Daino no los guarda. Usa su nombre de usuario de Vout.\n");
        }
    } else {
        fwrite(STDERR, "Hay varias personas con ese nombre. Repite el comando con el vout_id de la que sea:\n");
        foreach ($result['candidates'] as $user) {
            fwrite(STDERR, "  {$user->voutId}  (última entrada: " . ($user->lastLoginAt ?? 'nunca') . ")\n");
        }
    }
    exit(1);
}

$name = $result['user']->username;
if (!$result['changed']) {
    echo $action === 'add' ? "{$name} ya moderaba. Sin cambios.\n" : "{$name} no moderaba. Sin cambios.\n";
    exit(0);
}
echo $action === 'add'
    ? "Hecho: {$name} ya puede moderar. Al recargar Daino verá «Moderar» en Niveles.\n"
    : "Hecho: {$name} ya no modera.\n";
