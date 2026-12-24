<?php
declare(strict_types=1);

/**
 * Puntos con techo (T09) y contador anónimo de partidas (T11.3).
 *
 *     docker compose exec -T php composer test
 */

require_once __DIR__ . '/fixtures.php';

use App\Controllers\Api\FossilApiController;
use App\Controllers\Api\LevelRunApiController;
use App\Controllers\Api\ModerationApiController;
use App\Controllers\Api\ProgressApiController;
use App\Core\AuthContext;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\ValidationException;
use App\Models\Level;
use App\Models\LevelRun;
use App\Models\Progress;
use App\Services\Scoring;

/** Nivel del catálogo con un chart de `$events` acciones. */
function scoredLevel(string $seed, int $events = 3): Level
{
    AuthContext::set(makeUser('autor'));
    $id = decode(store(storeBody(sha($seed), ['chart' => chartFor(sha($seed), 1, $events)])))['id'];
    makePublic(Level::findById($id), "levels/{$id}.mp3");
    return Level::findById($id);
}

/** @param array<string, mixed> $body */
function postProgress(Level $level, array $body): Response
{
    return (new ProgressApiController())->store(Request::make('POST', '/', $body + [
        'level_id' => $level->id, 'percentage' => 50, 'points' => 100, 'scoring' => Scoring::VERSION,
    ]));
}

/** @param array<string, mixed> $body */
function postRun(int $levelId, array $body): Response
{
    return (new LevelRunApiController())->store(Request::make('POST', '/', $body), ['id' => (string) $levelId]);
}

test('puntos: el máximo sale del chart; un anillo y su obstáculo son una acción', function (): void {
    $chart = static fn (array $events): string => json_encode(['events' => $events], JSON_THROW_ON_ERROR);
    assertSame(0, Scoring::maxPoints($chart([])));
    assertSame(600, Scoring::maxPoints($chart([
        ['t' => 0, 'type' => 'section'],
        ['t' => 3.0, 'type' => 'obstacle', 'kind' => 'CACTUS_SMALL'],
        ['t' => 3.6, 'type' => 'obstacle', 'kind' => 'CACTUS_ROW_88'],
        ['t' => 3.6, 'type' => 'obstacle', 'kind' => 'RING_JUMP'],
        ['t' => 8.2, 'type' => 'hold', 'until' => 9.1],
        ['t' => 9.5, 'type' => 'mode', 'mode' => 'run'],
    ])));
});

test('puntos: el servidor no guarda más de los que el nivel puede dar', function (): void {
    $level = scoredLevel('techo');
    $player = makeUser('jugador');
    AuthContext::set($player);

    assertSame(200, postProgress($level, ['points' => 600, 'percentage' => 100])->status());
    assertSame(600, Progress::findByUserAndLevel($player->id, $level->id)->points);

    AuthContext::set($cheat = makeUser('trampas'));
    assertThrows(ValidationException::class, fn () => postProgress($level, ['points' => 601]));
    assertSame(null, Progress::findByUserAndLevel($cheat->id, $level->id), 'no queda ni el porcentaje');
});

test('puntos: una marca contada con otra escala (una pestaña vieja) no entra', function (): void {
    $level = scoredLevel('escala');
    AuthContext::set($player = makeUser('jugador'));
    assertThrows(ValidationException::class, fn () => postProgress($level, ['scoring' => null]));
    assertThrows(ValidationException::class, fn () => postProgress($level, ['scoring' => Scoring::VERSION - 1]));
    assertSame(null, Progress::findByUserAndLevel($player->id, $level->id));
});

test('puntos: sin chart guardado cuenta hasta dónde llegó, sin puntos', function (): void {
    AuthContext::set($author = makeUser('autor'));
    $level = Level::create([
        'user_id' => $author->id, 'title' => 'Sin chart', 'duration_sec' => 90, 'difficulty' => 2,
        'generator_seed' => '1', 'audio_sha256' => sha('sin-chart'),
    ]);
    assertSame(200, postProgress($level, ['points' => 9000, 'percentage' => 40])->status());
    $mark = Progress::findByUserAndLevel($author->id, $level->id);
    assertSame([0, 40], [$mark->points, $mark->percentage]);
});

test('fósiles: se suman a los que tenía, son de cada uno y sobreviven a la marca', function (): void {
    $level = scoredLevel('fosiles');
    $mine = static fn (): array => (array) decode((new FossilApiController())->index(Request::make('GET', '/')))['levels'];
    AuthContext::set(makeUser('ana'));
    assertSame([], $mine());
    postProgress($level, []);
    assertSame([], $mine(), 'un cliente que no los manda no apunta ninguno');
    postProgress($level, ['fossils' => 0b001]);
    postProgress($level, ['fossils' => 0b100, 'points' => 0, 'percentage' => 3]);
    assertSame([$level->id => 0b101], $mine(), 'una partida peor también suma');
    assertThrows(ValidationException::class, fn () => postProgress($level, ['fossils' => 8]));
    Progress::invalidateForLevel($level->id);
    assertSame([$level->id => 0b101], $mine());

    AuthContext::set(makeUser('luis'));
    assertSame([], $mine());
});

test('contador: suma por nivel y decena, sin sesión y sin saber quién', function (): void {
    $level = scoredLevel('contador');
    foreach ([0, 9, 38, 38, 99, 100] as $percentage) {
        assertSame(200, postRun($level->id, ['percentage' => $percentage, 'practice' => false])->status());
    }
    postRun($level->id, ['percentage' => 70, 'practice' => true]);

    $stats = LevelRun::statsFor([$level->id])[$level->id];
    assertSame([2, 0, 0, 2, 0, 0, 0, 0, 0, 1, 1], $stats['buckets'], 'la práctica no cuenta como llegar');
    assertSame(1, $stats['practice']);

    $columns = array_column(Database::getInstance()->query('SHOW COLUMNS FROM level_runs')->fetchAll(), 'Field');
    assertSame(['level_id', 'day', 'practice', 'bucket', 'runs'], $columns, 'nada que diga quién jugó');
});

test('contador: solo niveles del catálogo y datos con sentido', function (): void {
    AuthContext::set($author = makeUser('autor'));
    $draft = decode(store(storeBody(sha('privado-contador'))))['id'];
    assertSame(404, postRun($draft, ['percentage' => 10, 'practice' => false])->status(), 'un privado no se distingue de uno inexistente');
    assertSame(404, postRun(999_999_999, ['percentage' => 10, 'practice' => false])->status());
    $level = scoredLevel('contador-2');
    assertThrows(ValidationException::class, fn () => postRun($level->id, ['percentage' => 101, 'practice' => false]));
    assertThrows(ValidationException::class, fn () => postRun($level->id, ['percentage' => 10]));
});

test('«Moderar» enseña las partidas de los últimos 30 días, lo más jugado primero', function (): void {
    $quiet = scoredLevel('poco');
    $busy = scoredLevel('mucho');
    postRun($quiet->id, ['percentage' => 20, 'practice' => false]);
    for ($i = 0; $i < 50_000; $i += 10_000) {
        postRun($busy->id, ['percentage' => 100, 'practice' => false]);
    }
    // Lo de hace más de un mes ya no dice cómo está el nivel ahora.
    Database::getInstance()->prepare('INSERT INTO level_runs (level_id, day, practice, bucket, runs) VALUES (:id, UTC_DATE() - INTERVAL 40 DAY, 0, 1, 900)')
        ->execute(['id' => $quiet->id]);

    AuthContext::set(makeUser('modera'));
    $data = decode((new ModerationApiController())->items(Request::make('GET', '/', [], ['filter' => 'runs', 'limit' => '50'])));
    $ids = array_column($data['items'], 'id');
    assertTrue(array_search($busy->id, $ids, true) < array_search($quiet->id, $ids, true), 'el más jugado va delante');
    $row = $data['items'][array_search($quiet->id, $ids, true)];
    assertSame(1, array_sum($row['runs']['buckets']));
    assertSame(5, $data['items'][array_search($busy->id, $ids, true)]['runs']['buckets'][LevelRun::FINISHED]);
});
