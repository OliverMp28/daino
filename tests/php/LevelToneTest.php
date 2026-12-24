<?php
declare(strict_types=1);

/**
 * La tonalidad de cada canción (T15.2, doc 14): `levels.tone`, que la base de datos saca
 * sola del análisis (migración 021) para que lo que suena al jugar no desafine con ella.
 */

use App\Controllers\Api\LevelApiController;
use App\Core\AuthContext;
use App\Core\Database;
use App\Core\Request;
use App\Models\Level;
use App\Services\LevelPresenter;

require_once __DIR__ . '/fixtures.php';

function setAnalysis(int $id, ?array $analysis): void
{
    Database::getInstance()->prepare('UPDATE levels SET analysis_json = :a WHERE id = :id')
        ->execute(['a' => $analysis === null ? null : json_encode($analysis, JSON_THROW_ON_ERROR), 'id' => $id]);
}

test('tonalidad: sale sola del análisis, y se va con él', function (): void {
    $author = makeUser('autor-tono');
    $level = ownLevelFor($author, 'tono-1');
    $tone = static fn (): ?array => LevelPresenter::one(Level::findById($level->id), null)['tone'];
    assertSame(null, $tone(), 'sin análisis del servidor no hay tonalidad');

    setAnalysis($level->id, [
        'tonal' => ['key' => 'F major', 'keyConfidence' => 0.765, 'tuningCents' => -4.5, 'modulations' => [['t' => 28.4, 'key' => 'F major']]],
        'sections' => [['t' => 0, 'key' => 'C major'], ['t' => 28.4, 'key' => 'F major']],
    ]);
    assertSame([
        'key' => 'F major', 'from' => 'C major', 'confidence' => 0.765, 'cents' => -4.5, 'mods' => [['t' => 28.4, 'key' => 'F major']],
    ], $tone());

    // El catálogo juega con la fila del listado: allí también va.
    AuthContext::set($author);
    $mine = decode((new LevelApiController())->index(Request::make('GET', '/', [], ['scope' => 'mine'])));
    $row = array_values(array_filter($mine['items'], static fn (array $l): bool => $l['id'] === $level->id))[0];
    assertSame('F major', $row['tone']['key']);

    setAnalysis($level->id, null);
    assertSame(null, $tone(), 'un análisis borrado no deja una tonalidad vieja');
});

test('tonalidad: un análisis antiguo, que no medía la armonía, no la inventa', function (): void {
    $level = ownLevelFor(makeUser('autor-tono-viejo'), 'tono-2');
    foreach ([['beats' => [0.5, 1.0]], ['tonal' => null], ['tonal' => ['modulations' => []]]] as $analysis) {
        setAnalysis($level->id, $analysis);
        assertSame(null, Level::findById($level->id)->tone, json_encode($analysis));
    }
});
