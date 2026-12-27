<?php
declare(strict_types=1);

/**
 * El arranque de producción (`docker/php/entrypoint.prod.sh`) reintenta las migraciones mientras
 * `scripts/migrate.php` salga con error: si con la base de datos caída saliera con 0, el
 * contenedor atendería con el esquema viejo.
 */

/** @return array{int, string} Código de salida y todo lo que ha dicho. */
function runMigrateScript(string $action, array $env = []): array
{
    $process = proc_open(
        [PHP_BINARY, __DIR__ . '/../../scripts/migrate.php', $action],
        [1 => ['pipe', 'w'], 2 => ['redirect', 1]],
        $pipes,
        null,
        $env + getenv(),
    );
    $output = (string) stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    return [proc_close($process), $output];
}

test('migraciones: con la base de datos caída, el guion sale con error', function (): void {
    [$code, $output] = runMigrateScript('status', ['DB_HOST' => '127.0.0.1', 'DB_PORT' => '9']);
    assertTrue($code !== 0, "sale con error, no con 0: {$output}");
    assertTrue(str_contains($output, 'PDOException'), "y se ve por qué: {$output}");
});

test('migraciones: con la base de datos en pie, sale con 0', function (): void {
    [$code, $output] = runMigrateScript('status');
    assertSame(0, $code, $output);
});
