<?php
declare(strict_types=1);

/**
 * Lo encontrado que no es de un nivel (T18).
 *
 *     docker compose exec -T php composer test
 */

require_once __DIR__ . '/fixtures.php';

use App\Controllers\Api\FindApiController;
use App\Core\AuthContext;
use App\Core\Request;
use App\Core\ValidationException;

test('lo encontrado: se suma, no se repite, es de cada persona y lo desconocido no se guarda', function (): void {
    $api = new FindApiController();
    $post = static fn (mixed $finds): array => (array) decode($api->store(Request::make('POST', '/', ['finds' => $finds])))['finds'];
    $mine = static fn (): array => (array) decode($api->index(Request::make('GET', '/')))['finds'];

    AuthContext::set(makeUser('una'));
    assertSame([], $mine());
    assertSame(['call-ice'], $post(['call-ice']));
    // Se manda siempre todo lo del navegador: repetir no hace nada.
    $both = $post(['call-ice', 'call-city', 'algo-de-un-cliente-mas-nuevo']);
    sort($both);
    assertSame(['call-city', 'call-ice'], $both);
    assertSame(2, count($post([])));

    AuthContext::set(makeUser('otra'));
    assertSame([], $mine());

    foreach (['call-ice', ['a' => 'call-ice'], [1], [['call-ice']], array_fill(0, 33, 'call-ice'), null] as $bad) {
        assertThrows(ValidationException::class, fn () => $post($bad));
    }
    assertSame([], $mine());
});
