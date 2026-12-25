<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\ValidationException;

/**
 * RunTape — la carrera de alguien, tal como la graba el juego (T20).
 *
 * El formato es de `resources/js/game/systems/tape.js`. El servidor no puede volver a jugarla,
 * pero sí comprobar que es una cinta de verdad y que cuadra consigo misma: los puntos que
 * dice tener son la suma de lo que cobró en cada acción, y no se cobró nada que quedase más
 * allá de donde cayó. Lo que se guarda lo va a leer el navegador de otra persona.
 */
final class RunTape
{
    public const VERSION = 1;

    /** Como en el juego: por encima no es una partida. */
    public const MAX_BYTES = 24_000;
    private const MAX_STEPS = 120 * 60 * 15;
    private const STEP_S = 1 / 120;

    /** Superar una acción; lo demás que se cobra es de precisión (hasta 100). */
    private const ACTION_POINTS = 100;

    private const JUMP_CODE = 7;
    private const LAST_INPUT_CODE = 5;

    private function __construct(
        /** Los bytes, como se guardan. */
        public readonly string $bytes,
        /** Instante de canción en el que acabó. */
        public readonly float $endS,
        public readonly int $points,
        /** Cuántas acciones se cobraron, y cuántas tiene el nivel según la cinta. */
        public readonly int $paid,
        public readonly int $actions,
    ) {
    }

    /**
     * @throws ValidationException  Si no es una cinta.
     */
    public static function parse(mixed $text): self
    {
        $bad = static fn (string $why): ValidationException => new ValidationException(['tape' => $why]);
        if (!is_string($text) || $text === '' || strlen($text) > self::MAX_BYTES * 1.4 || preg_match('/^[\w-]+$/D', $text) !== 1) {
            throw $bad('No es una carrera.');
        }
        $bytes = base64_decode(strtr($text, '-_', '+/'), true);
        if ($bytes === false || strlen($bytes) > self::MAX_BYTES || strlen($bytes) < 12) {
            throw $bad('No es una carrera.');
        }

        $size = strlen($bytes);
        $at = 0;
        $byte = static function () use ($bytes, $size, &$at, $bad): int {
            return $at < $size ? ord($bytes[$at++]) : throw $bad('Está cortada.');
        };
        $varint = static function () use ($byte, $bad): int {
            $value = 0;
            for ($shift = 0; $shift <= 28; $shift += 7) {
                $b = $byte();
                $value |= ($b & 127) << $shift;
                if ($b < 128) {
                    return $value;
                }
            }
            throw $bad('Un número no cabe.');
        };
        $f64 = static function () use ($bytes, $size, &$at, $bad): float {
            if ($at + 8 > $size) {
                throw $bad('Está cortada.');
            }
            $value = (float) unpack('E', $bytes, $at)[1];
            $at += 8;
            return is_finite($value) ? $value : throw $bad('Un instante no es un número.');
        };

        if ($byte() !== self::VERSION) {
            throw $bad('Es de otra versión del juego.');
        }
        $time = $f64();
        $steps = $varint();
        $count = $varint();
        if ($steps < 1 || $steps > self::MAX_STEPS || $count > $size) {
            throw $bad('No cuadra lo que dura.');
        }
        $step = 0;
        $from = 0;
        for ($i = 0; $i < $count; $i++) {
            $value = $varint();
            $code = $value & 7;
            $step += $value >> 3;
            if ($step >= $steps || ($code > self::LAST_INPUT_CODE && $code !== self::JUMP_CODE)) {
                throw $bad('Una pulsación no cuadra.');
            }
            if ($code === self::JUMP_CODE) {
                $jumpTo = $f64();
                if ($jumpTo <= $time) {
                    throw $bad('El reloj vuelve atrás.');
                }
                $time = $jumpTo;
                $from = $step;
            }
        }
        $actions = $varint();
        if ($at + $actions !== $size) {
            throw $bad('No cuadran sus acciones.');
        }
        $points = 0;
        $paid = 0;
        for (; $at < $size; $at++) {
            $v = ord($bytes[$at]);
            if ($v > 101) {
                throw $bad('Una acción vale más de lo que puede.');
            }
            if ($v > 0) {
                $paid++;
                $points += self::ACTION_POINTS + $v - 1;
            }
        }
        return new self($bytes, $time + ($steps - 1 - $from) * self::STEP_S, $points, $paid, $actions);
    }

    /** Unos bytes guardados, como los lee el juego. */
    public static function encode(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }
}
