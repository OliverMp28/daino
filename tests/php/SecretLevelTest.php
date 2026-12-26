<?php
declare(strict_types=1);

/**
 * El nivel que hay que encontrar y quienes llegan a su final (T21.4).
 *
 *     docker compose exec -T php composer test
 */

require_once __DIR__ . '/fixtures.php';

use App\Controllers\Api\LevelApiController;
use App\Controllers\Api\ProgressApiController;
use App\Core\AuthContext;
use App\Core\Database;
use App\Core\Request;
use App\Core\ValidationException;
use App\Models\Level;
use App\Models\Progress;
use App\Models\Ranking;
use App\Services\OfficialCatalogSeeder;
use App\Services\Scoring;

/** Un nivel del catálogo; `$secret`, de los que hay que encontrar. */
function hiddenLevel(string $seed, bool $secret = true): Level
{
    $s = sha("secreto-{$seed}");
    return Level::create([
        'user_id' => null, 'title' => "Nivel {$seed}", 'duration_sec' => 60, 'difficulty' => 3, 'generator_seed' => '1',
        'audio_sha256' => $s, 'chart_json' => json_encode(chartFor($s)), 'chart_version' => 1, 'file_path' => "official/{$seed}.mp3",
        'is_public' => true, 'is_official' => true, 'is_secret' => $secret, 'official_slug' => "test-{$seed}",
    ]);
}

/** @param array<string, mixed> $body */
function finish(Level $level, array $body = []): int
{
    return (new ProgressApiController())->store(Request::make('POST', '/', $body + [
        'level_id' => $level->id, 'percentage' => 100, 'points' => 300, 'scoring' => Scoring::VERSION, 'skin' => 'classic',
    ]))->status();
}

/** @return array{total: int, looks: list<array<string, mixed>>} */
function arrivalsOf(Level $level): array
{
    return decode((new LevelApiController())->arrivals(Request::make('GET', '/'), ['id' => (string) $level->id]));
}

/** @return list<int> */
function listed(string $scope): array
{
    return array_column(decode((new LevelApiController())->index(Request::make('GET', '/api/levels', [], ['scope' => $scope, 'limit' => '50'])))['items'], 'id');
}

test('un nivel secreto no sale en ninguna lista del catálogo, solo en la suya, y se abre por su número', function (): void {
    $level = hiddenLevel('fuera');
    $other = hiddenLevel('dentro', secret: false);
    foreach (['public', 'official', 'community'] as $scope) {
        assertTrue(!in_array($level->id, listed($scope), true), "sale en {$scope}");
    }
    assertTrue(in_array($other->id, listed('public'), true), 'el que no es secreto, sí');
    assertTrue(in_array($level->id, listed('secret'), true), 'está en la suya');
    assertTrue(!in_array($other->id, listed('secret'), true), 'solo los secretos');

    $shown = decode((new LevelApiController())->show(Request::make('GET', '/'), ['id' => (string) $level->id]));
    assertSame([$level->id, true], [$shown['id'], $shown['is_secret']]);
});

test('lo jugado en él no cuenta para el ranking: nadie queda por detrás por no haberlo encontrado', function (): void {
    $player = makeUser('corredor');
    AuthContext::set($player);
    assertSame(200, finish(hiddenLevel('visible', secret: false)));
    $before = Ranking::findByUser($player->id)->totalPoints;
    assertSame(200, finish(hiddenLevel('oculto')));
    assertSame($before, Ranking::findByUser($player->id)->totalPoints);
});

test('quienes llegan: cuántos y cómo iban, sin decir quiénes son y sin contar a quien mira', function (): void {
    $level = hiddenLevel('alba');
    AuthContext::clear();
    assertSame(['total' => 0, 'looks' => []], arrivalsOf($level), 'no se inventa a nadie');

    AuthContext::set($first = makeUser('primera'));
    finish($level, ['skin' => 'gold', 'outfit' => 'scarf']);
    assertSame(0, arrivalsOf($level)['total'], 'uno mismo no se cuenta');

    // Quien se cae a mitad no ha llegado.
    AuthContext::set(makeUser('mitad'));
    finish($level, ['percentage' => 80, 'points' => 200]);
    AuthContext::set(makeUser('segunda'));
    finish($level);

    AuthContext::clear();
    $seen = arrivalsOf($level);
    assertSame(2, $seen['total']);
    assertSame([['skin' => 'classic', 'outfit' => null], ['skin' => 'gold', 'outfit' => 'scarf']], $seen['looks'], 'ni nombre ni identificador');

    // Al volver a llegar vestido de otra forma, sale como va ahora, y sigue siendo uno.
    AuthContext::set($first);
    finish($level, ['skin' => 'beat', 'outfit' => null]);
    AuthContext::clear();
    assertSame(2, arrivalsOf($level)['total']);
    assertTrue(in_array(['skin' => 'beat', 'outfit' => null], arrivalsOf($level)['looks'], true), 'como va ahora');
});

test('quienes llegan: el recuento es de todos, y los Dinos, los que caben', function (): void {
    $level = hiddenLevel('muchos');
    for ($i = 0; $i < 17; $i++) {
        AuthContext::set(makeUser("m{$i}-"));
        finish($level);
    }
    AuthContext::clear();
    $seen = arrivalsOf($level);
    assertSame([17, 14], [$seen['total'], count($seen['looks'])]);
});

test('el aspecto es una palabra corta: otra cosa no entra, y sin él la marca se guarda igual', function (): void {
    $level = hiddenLevel('aspecto');
    AuthContext::set($player = makeUser('raro'));
    foreach (['<b>', 'Gold', str_repeat('a', 40)] as $bad) {
        assertThrows(ValidationException::class, fn () => finish($level, ['skin' => $bad]));
    }
    assertSame(200, finish($level, ['skin' => null]));
    assertSame(100, Progress::findByUserAndLevel($player->id, $level->id)->percentage);
    AuthContext::clear();
    assertSame(0, arrivalsOf($level)['total'], 'un cliente anterior no dice cómo iba');
});

test('de un nivel que no se puede ver no se dice quién ha llegado', function (): void {
    $s = sha('privado-llegadas');
    $level = Level::create(['user_id' => makeUser('duena')->id, 'title' => 'x', 'duration_sec' => 60, 'difficulty' => 1, 'generator_seed' => '1', 'audio_sha256' => $s]);
    AuthContext::clear();
    assertSame(404, (new LevelApiController())->arrivals(Request::make('GET', '/'), ['id' => (string) $level->id])->status());
});

test('seed: la música propia trae su MP3 en el repo, y un nivel secreto entra como secreto', function (): void {
    $base = sys_get_temp_dir() . '/daino-secreto-' . bin2hex(random_bytes(4));
    foreach (['seed/baked', 'seed/audio', 'storage'] as $d) {
        mkdir("{$base}/{$d}", 0777, true);
    }
    $bytes = 'ID3 música propia';
    $s = hash('sha256', $bytes);
    file_put_contents("{$base}/seed/audio/test-propia.mp3", $bytes);
    file_put_contents("{$base}/seed/manifest.json", json_encode(['formatVersion' => 1, 'levels' => [
        ['slug' => 'test-propia', 'file' => 'test-propia.mp3', 'title' => 'Propia', 'artist' => 'Daino', 'secret' => true, 'bundled' => true],
    ]]));
    file_put_contents("{$base}/seed/baked/test-propia.json", json_encode([
        'formatVersion' => 1, 'slug' => 'test-propia', 'file' => 'test-propia.mp3', 'audio' => ['sha256' => $s, 'bytes' => strlen($bytes), 'durationSec' => 60.5],
        'difficulty' => 3, 'chart' => chartFor($s), 'analysis' => storeBody($s)['analysis'],
    ], JSON_PRESERVE_ZERO_FRACTION));
    try {
        // Sin decir de dónde sacar los MP3: en producción se siembra así.
        $report = (new OfficialCatalogSeeder("{$base}/seed", "{$base}/storage"))->run([]);
        assertSame('created', $report[0]['result']);
        assertTrue(is_file("{$base}/storage/test-propia.mp3"), 'se copia a donde se sirve');
        assertSame(true, Level::findOfficialBySlug('test-propia')->isSecret);
        assertSame('unchanged', (new OfficialCatalogSeeder("{$base}/seed", "{$base}/storage"))->run([])[0]['result']);
    } finally {
        foreach (['seed/audio/test-propia.mp3', 'seed/baked/test-propia.json', 'seed/manifest.json', 'storage/test-propia.mp3'] as $f) {
            @unlink("{$base}/{$f}");
        }
        foreach (['seed/audio', 'seed/baked', 'seed', 'storage', ''] as $d) {
            @rmdir("{$base}/{$d}");
        }
    }
});
