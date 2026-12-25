<?php
declare(strict_types=1);

namespace App\Services;

/**
 * GuestName — el nombre con el que sale en un reto quien juega sin cuenta (T20.9).
 *
 * Lo escribe cada quien y lo lee su grupo de amigos. Se admiten letras de cualquier idioma,
 * números, espacios y - _ ': cabe un nombre o un apodo y no cabe una dirección web. Lo que
 * sobra se quita en vez de rechazarse: una carrera no se pierde por un emoji en el nombre.
 *
 * Lo mismo hace el navegador (ui/challengeModel.js, `cleanName`); los dos pasan los mismos
 * casos (tests/fixtures/guest-names.json).
 */
final class GuestName
{
    public const MAX = 16;

    /** @return string|null  null: nada que sirva de nombre. */
    public static function clean(mixed $text): ?string
    {
        // Nadie escribe más de unas decenas de letras: lo demás ni se mira.
        if (!is_string($text) || strlen($text) > 400 || !mb_check_encoding($text, 'UTF-8')) {
            return null;
        }
        $name = (string) preg_replace('/’/u', "'", $text);
        $name = (string) preg_replace("/[^\\p{L}\\p{M}\\p{N} _'-]+/u", ' ', $name);
        // Una tilde suelta sobre una letra, sí; una torre de ellas tapa a los de al lado.
        $name = (string) preg_replace('/(\p{M}{2})\p{M}+/u', '$1', $name);
        $name = trim((string) preg_replace('/ {2,}/', ' ', $name));
        $name = trim(mb_substr($name, 0, self::MAX, 'UTF-8'));
        return preg_match('/[\p{L}\p{N}]/u', $name) === 1 ? $name : null;
    }

    /**
     * Los nombres de una tabla, sin dos iguales: «Ana» y «Ana 2». El de una cuenta es suyo; si
     * alguien sin ella se pone el mismo, el número es para quien no la tiene.
     *
     * @param list<array<string, mixed>> $entries  Filas de Challenge::entries().
     * @return array<int, ?string>                 Por id de la fila; null: sin nombre.
     */
    public static function apart(array $entries): array
    {
        usort($entries, static fn (array $a, array $b): int => [$a['user_id'] === null, (int) $a['id']] <=> [$b['user_id'] === null, (int) $b['id']]);
        $taken = [];
        $out = [];
        foreach ($entries as $e) {
            $name = $e['username'] ?? $e['guest_name'];
            if ($name === null) {
                $out[(int) $e['id']] = null;
                continue;
            }
            $shown = $name;
            for ($n = 2; isset($taken[mb_strtolower($shown, 'UTF-8')]); $n++) {
                $shown = "{$name} {$n}";
            }
            $taken[mb_strtolower($shown, 'UTF-8')] = true;
            $out[(int) $e['id']] = $shown;
        }
        return $out;
    }
}
