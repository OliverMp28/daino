<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

/**
 * AppSetting — interruptores de Daino que se cambian desde el juego (T07), sin
 * tocar variables ni desplegar. Lo que es del servidor (claves, direcciones)
 * sigue en el entorno.
 */
final class AppSetting
{
    /** Lo que se publica espera a que lo apruebe quien modera. */
    public const REVIEW_BEFORE_PUBLISH = 'review_before_publish';

    public static function bool(string $name, bool $default = false): bool
    {
        $stmt = Database::getInstance()->prepare('SELECT value FROM app_settings WHERE name = :name');
        $stmt->execute(['name' => $name]);
        $value = $stmt->fetchColumn();
        return $value === false ? $default : $value === '1';
    }

    public static function setBool(string $name, bool $value): void
    {
        Database::getInstance()->prepare(
            'INSERT INTO app_settings (name, value) VALUES (:name, :value) ON DUPLICATE KEY UPDATE value = VALUES(value)',
        )->execute(['name' => $name, 'value' => $value ? '1' : '0']);
    }
}
