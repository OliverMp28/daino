<?php
declare(strict_types=1);

/**
 * Retar a un amigo (T20): abrir un reto, dejar carreras en él con cuenta y sin ella, lo que se
 * comprueba de cada una y lo que pasa cuando el nivel cambia, se retira o el reto caduca.
 *
 *     docker compose exec -T php composer test
 */

require_once __DIR__ . '/fixtures.php';

use App\Controllers\Api\ChallengeApiController;
use App\Controllers\HomeController;
use App\Core\AuthContext;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\ValidationException;
use App\Models\Challenge;
use App\Models\Level;
use App\Models\User;
use App\Services\ChallengeService;
use App\Services\GuestName;
use App\Services\RateLimiter;
use App\Services\RunTape;
use App\Services\Scoring;

/** Un nivel publicado con cinco obstáculos, de los 3,0 a los 6,2 segundos. */
function challengeLevel(string $title = 'Reto', int $events = 5): Level
{
    $author = makeUser('autora');
    AuthContext::set($author);
    $sha = sha('reto-' . $title . random_int(0, PHP_INT_MAX));
    $id = decode(store(storeBody($sha, ['title' => $title . ' ' . random_int(1000, 999999), 'chart' => chartFor($sha, 1, $events)])))['id'];
    $level = Level::findById($id);
    makePublic($level, "levels/{$id}.mp3");
    AuthContext::clear();
    return Level::findById($id);
}

/** Una cinta como las del juego. `$bonus`: lo cobrado en cada acción (null: no se cobró). */
function tapeOf(array $bonus, float $endS, array $inputs = [[240, 0], [30, 1]], float $t0 = 0.0): string
{
    $varint = static function (int $v): string {
        $out = '';
        for (; $v > 127; $v >>= 7) {
            $out .= chr(($v & 127) | 128);
        }
        return $out . chr($v);
    };
    $bytes = chr(RunTape::VERSION) . pack('E', $t0) . $varint((int) round(($endS - $t0) * 120) + 1) . $varint(count($inputs));
    foreach ($inputs as [$steps, $code]) {
        $bytes .= $varint(($steps << 3) | $code);
    }
    $bytes .= $varint(count($bonus));
    foreach ($bonus as $b) {
        $bytes .= chr($b === null ? 0 : $b + 1);
    }
    return RunTape::encode($bytes);
}

/** La carrera de quien supera `count($bonus)` obstáculos del nivel de cinco. */
function runOf(array $bonus, array $over = []): array
{
    $all = array_pad($bonus, 5, null);
    $won = !in_array(null, $all, true);
    return $over + [
        'points'     => array_sum(array_map(static fn (?int $b): int => $b === null ? 0 : 100 + $b, $all)),
        'percentage' => $won ? 100 : count($bonus) * 18,
        'scoring'    => Scoring::VERSION,
        'tape'       => tapeOf($all, $won ? 8.0 : 3.0 + count($bonus) * 0.8),
        'skin'       => 'classic',
        'outfit'     => null,
    ];
}

function guestKey(string $name): array
{
    return ['X-Daino-Key' => substr(hash('sha256', $name), 0, 32)];
}

/** Llama a la API como `$who`: una persona con cuenta, el nombre de un navegador sin ella, o las dos cosas. */
function challengeApi(string $method, array $params, array $json, User|string|array $who): Response
{
    AuthContext::clear();
    $headers = [];
    foreach (is_array($who) ? $who : [$who] as $w) {
        if ($w instanceof User) {
            AuthContext::set($w);
        } else {
            $headers = guestKey($w);
        }
    }
    try {
        return (new ChallengeApiController())->{$method}(Request::make('POST', '/', $json, [], $headers), $params);
    } finally {
        AuthContext::clear();
    }
}

function openChallenge(Level $level, User|string|array $who, array $run): array
{
    $res = challengeApi('store', [], ['level_id' => $level->id, 'chart_hash' => $level->chartHash, 'run' => $run], $who);
    assertSame(201, $res->status(), $res->body());
    return decode($res);
}

function leaveRun(string $code, Level $level, User|string|array $who, array $run): Response
{
    return challengeApi('submit', ['code' => $code], ['chart_hash' => $level->chartHash, 'run' => $run], $who);
}

/** Los nombres de la tabla, en orden, con sus puntos. */
function table(array $challenge): array
{
    return array_map(static fn (array $e): string => ($e['name'] ?? ($e['guest'] === null ? 'alguien' : "invitado {$e['guest']}"))
        . " {$e['points']}" . ($e['me'] ? ' (yo)' : '') . ($e['host'] ? ' *' : ''), $challenge['entries']);
}

function dbValue(string $sql): mixed
{
    return Database::getInstance()->query($sql)->fetchColumn();
}

test('retos: la cinta que graba el juego la lee el servidor, con sus mismos puntos y su mismo final', function (): void {
    $cases = json_decode((string) file_get_contents(__DIR__ . '/../fixtures/run-tapes.json'), true)['cases'];
    assertTrue(count($cases) >= 3, 'hay cintas de verdad');
    foreach ($cases as $c) {
        $tape = RunTape::parse($c['tape']);
        assertSame($c['points'], $tape->points);
        assertSame($c['actions'], $tape->actions);
        assertTrue(abs($tape->endS - $c['endS']) < 1e-6, "acaba en {$tape->endS} y no en {$c['endS']}");
        assertSame($c['tape'], RunTape::encode($tape->bytes));
        // Y los puntos caben en lo que el servidor cree que da ese nivel hasta ahí.
        $chart = json_encode($c['chart']);
        assertTrue($c['points'] <= Scoring::maxPoints($chart, $c['endS'] + 0.5), 'los puntos caben');
        assertSame($c['actions'] * Scoring::MAX_PER_ACTION, Scoring::maxPoints($chart));
    }
});

test('retos: una cinta rota no entra, sea cual sea el roto', function (): void {
    $good = tapeOf([100, 50], 5.0);
    assertSame(350, RunTape::parse($good)->points);
    $b64 = static fn (string $bytes): string => RunTape::encode($bytes);
    $bytes = base64_decode(strtr($good, '-_', '+/'));
    $bad = [
        null, 7, [], '', '¡hola!', 'AAAA', str_repeat('A', 40_000), substr($good, 0, -2), $good . 'AAAA',
        $b64(chr(9) . substr($bytes, 1)),                                   // otra versión
        $b64($bytes[0] . pack('E', NAN) . substr($bytes, 9)),               // un instante que no es un número
        tapeOf([100], 5.0, [[10, 6]]),                                      // una entrada que no existe
        tapeOf([100], 5.0, [[99_999, 0]]),                                  // pulsa después de acabar
        tapeOf([105], 5.0),                                                 // una acción que vale de más
        $b64(chr(1) . pack('E', 0.0) . str_repeat("\xff", 40)),             // números que no caben
    ];
    foreach ($bad as $i => $text) {
        assertThrows(ValidationException::class, static fn () => RunTape::parse($text), static fn ($e) => assertTrue(isset($e->fields['tape']), "caso {$i}"));
    }
});

test('retos: uno con cuenta reta, otro con cuenta y dos sin ella lo juegan, y la tabla los ordena', function (): void {
    $level = challengeLevel();
    [$edwin, $miguel] = [makeUser('edwin'), makeUser('miguel')];
    $c = openChallenge($level, $edwin, runOf([80, 80, 80]));
    assertTrue(preg_match(ChallengeService::CODE_PATTERN, $c['code']) === 1, $c['code']);
    assertSame(["{$edwin->username} 540 (yo) *"], table($c));
    assertSame([$level->id, 'open', 30], [$c['level']['id'], $c['state'], $c['days_left']]);

    assertSame(200, leaveRun($c['code'], $level, $miguel, runOf([100, 100, 100, 100, 100]))->status());
    leaveRun($c['code'], $level, 'movil-de-frank', runOf([0]));
    $last = decode(leaveRun($c['code'], $level, 'tablet', runOf([80, 80, 80, 1])));
    assertSame(["{$miguel->username} 1000", 'invitado 2 641 (yo)', "{$edwin->username} 540 *", 'invitado 1 100'], table($last));
    assertSame(true, $last['kept']);

    // Cada quien se ve a sí mismo; quien solo mira, a nadie.
    $as = static fn (User|string $who): array => table(decode(challengeApi('show', ['code' => $c['code']], [], $who)));
    assertTrue(str_contains($as($edwin)[2], '(yo)'), 'Edwin se ve');
    assertTrue(str_contains($as('movil-de-frank')[3], '(yo)'), 'Frank se ve');
    assertTrue(!str_contains(implode($as('otro-navegador')), '(yo)'), 'quien mira no está');
});

test('retos: se queda la mejor carrera de cada quien, y mandar dos veces la misma no cambia nada', function (): void {
    $level = challengeLevel();
    $c = openChallenge($level, 'anfitriona', runOf([50, 50]));
    $first = decode(leaveRun($c['code'], $level, 'amigo', runOf([90, 90, 90])));
    $setAt = $first['entries'][0]['set_at'];
    $worse = decode(leaveRun($c['code'], $level, 'amigo', runOf([10])));
    assertSame([false, 'invitado 1 570 (yo)'], [$worse['kept'], table($worse)[0]]);
    $same = decode(leaveRun($c['code'], $level, 'amigo', runOf([90, 90, 90])));
    assertSame([false, $setAt], [$same['kept'], $same['entries'][0]['set_at']]);
    // Los mismos puntos llegando más lejos sí es mejor.
    $further = runOf([90, 90, 90], ['tape' => tapeOf([90, 90, 90, null, null], 6.0)]);
    assertSame(true, decode(leaveRun($c['code'], $level, 'amigo', $further))['kept']);
    // Quien retó también puede mejorar la suya, y sigue siendo quien reta.
    $host = decode(leaveRun($c['code'], $level, 'anfitriona', runOf([99, 99, 99, 99])));
    assertSame(['alguien 796 (yo) *', 'invitado 1 570'], table($host));
    assertSame(2, count($host['entries']));
});

test('retos: la cinta de cada carrera es la que se dejó, y no la de otro reto', function (): void {
    $level = challengeLevel();
    $run = runOf([40, 40]);
    $c = openChallenge($level, 'una', $run);
    $entry = $c['entries'][0]['id'];
    $tape = static fn (string $code, mixed $id): Response => challengeApi('tape', ['code' => $code, 'id' => $id], [], 'otra');
    assertSame($run['tape'], decode($tape($c['code'], $entry))['tape']);
    $other = openChallenge($level, 'otra', runOf([1]));
    assertSame(404, $tape($other['code'], $entry)->status());
    assertSame(404, $tape($c['code'], 999_999_999)->status());
    assertThrows(ValidationException::class, static fn () => $tape($c['code'], 'abc'));
});

test('retos: no cuela una carrera que no cuadra con el nivel', function (): void {
    $level = challengeLevel();
    $c = openChallenge($level, 'una', runOf([40, 40]));
    $fails = [
        'más puntos que su cinta'   => runOf([40, 40], ['points' => 900]),
        'menos puntos que su cinta' => runOf([40, 40], ['points' => 100]),
        'cobra lo que no alcanzó'   => runOf([40, 40], ['points' => 500, 'tape' => tapeOf([0, 0, 0, 100, 0], 3.2)]),
        'superado sin llegar'       => runOf([40, 40], ['percentage' => 100]),
        'más larga que la canción'  => runOf([40, 40], ['tape' => tapeOf([40, 40, null, null, null], 200.0)]),
        'sin carrera'               => null,
        'sin color'                 => runOf([40, 40], ['skin' => '']),
        'ropa rara'                 => runOf([40, 40], ['outfit' => '<b>']),
    ];
    foreach ($fails as $what => $run) {
        assertThrows(ValidationException::class, static fn () => challengeApi('submit', ['code' => $c['code']], ['chart_hash' => $level->chartHash, 'run' => $run], 'tramposa'));
        assertSame(1, count(decode(challengeApi('show', ['code' => $c['code']], [], 'una'))['entries']), $what);
    }
    $old = leaveRun($c['code'], $level, 'pestaña-vieja', runOf([40], ['scoring' => 1]));
    assertSame([409, 'old_client'], [$old->status(), decode($old)['error']]);
    $empty = leaveRun($c['code'], $level, 'nada', runOf([]));
    assertSame([409, 'no_points'], [$empty->status(), decode($empty)['error']]);
    // Sin cuenta ni clave no se sabe a quién apuntar.
    assertThrows(ValidationException::class, static fn () => challengeApi('submit', ['code' => $c['code']], ['chart_hash' => $level->chartHash, 'run' => runOf([1])], []));
});

test('retos: solo de niveles publicados, y con el nivel tal como era', function (): void {
    $level = challengeLevel();
    $post = static fn (int $id, string $hash): Response => challengeApi('store', [], ['level_id' => $id, 'chart_hash' => $hash, 'run' => runOf([1])], 'una');
    assertSame(404, $post(999_999_999, $level->chartHash)->status());
    assertSame(['level_changed', 409], [decode($post($level->id, sha('otro')))['error'], $post($level->id, sha('otro'))->status()]);

    $c = openChallenge($level, 'una', runOf([40, 40]));
    // El chart se vuelve a hacer: se ve la tabla y ya no se juega.
    Database::getInstance()->prepare('UPDATE levels SET chart_hash = :h WHERE id = :id')->execute(['h' => sha('nuevo'), 'id' => $level->id]);
    $view = decode(challengeApi('show', ['code' => $c['code']], [], 'una'));
    assertSame(['changed', 1], [$view['state'], count($view['entries'])]);
    foreach ([$level->chartHash, sha('nuevo')] as $hash) {
        $res = challengeApi('submit', ['code' => $c['code']], ['chart_hash' => $hash, 'run' => runOf([1])], 'dos');
        assertSame([409, 'level_changed'], [$res->status(), decode($res)['error']]);
    }

    // Se retira del catálogo: se dice, y no sale en «Retos», pero quien lo abrió lo puede cerrar.
    Database::getInstance()->exec("UPDATE levels SET is_public = FALSE WHERE id = {$level->id}");
    assertSame(410, challengeApi('show', ['code' => $c['code']], [], 'una')->status());
    assertSame(410, challengeApi('tape', ['code' => $c['code'], 'id' => $c['entries'][0]['id']], [], 'una')->status());
    assertSame([], decode(challengeApi('index', [], [], 'una'))['items']);
    assertSame(true, decode(challengeApi('destroy', ['code' => $c['code']], [], 'una'))['closed']);

    // Y si el nivel se borra, con él se va el reto.
    $gone = challengeLevel('Se borra');
    $d = openChallenge($gone, 'una', runOf([1]));
    Database::getInstance()->exec("DELETE FROM levels WHERE id = {$gone->id}");
    assertSame(404, challengeApi('show', ['code' => $d['code']], [], 'una')->status());
});

test('retos: caduca a los treinta días sin que nadie juegue, y jugarlo lo mantiene vivo', function (): void {
    $level = challengeLevel();
    $c = openChallenge($level, 'una', runOf([40]));
    $age = static fn (int $days) => Database::getInstance()->exec("UPDATE challenges SET active_at = NOW() - INTERVAL {$days} DAY WHERE code = '{$c['code']}'");
    $age(29);
    assertSame(1, decode(challengeApi('show', ['code' => $c['code']], [], 'dos'))['days_left']);
    assertSame(30, decode(leaveRun($c['code'], $level, 'dos', runOf([90])))['days_left']);
    $age(30);
    foreach (['show', 'submit', 'destroy'] as $method) {
        assertSame(404, challengeApi($method, ['code' => $c['code']], ['chart_hash' => $level->chartHash, 'run' => runOf([1])], 'una')->status(), $method);
    }
    assertSame([], decode(challengeApi('index', [], [], 'una'))['items']);
    // Al abrir otro se limpia.
    openChallenge($level, 'tres', runOf([1]));
    assertSame(0, (int) dbValue("SELECT COUNT(*) FROM challenges WHERE code = '{$c['code']}'"));
    foreach (['', 'abc', 'ABCDEFGHJKMN', 'abcdefghjkm1', "abcdefghjkmn\n", '../../etc/pas'] as $code) {
        assertSame(404, challengeApi('show', ['code' => $code], [], 'una')->status(), $code);
    }
});

test('retos: lo jugado sin cuenta pasa a la cuenta al pedirlo o al volver a jugar, y no se duplica', function (): void {
    $level = challengeLevel();
    $c = openChallenge($level, 'casa', runOf([10]));
    leaveRun($c['code'], $level, 'portatil', runOf([80, 80]));
    $ana = makeUser('ana');
    // Al entrar, aún es la del invitado: en ese ordenador pudo jugar otra persona.
    $before = decode(challengeApi('show', ['code' => $c['code']], [], [$ana, 'portatil']));
    assertSame('invitado 1 360 (yo)', table($before)[0]);
    assertSame(["{$ana->username} 360 (yo)", 'alguien 110 *'], table(decode(challengeApi('claim', ['code' => $c['code']], [], [$ana, 'portatil']))));
    // Pedirlo otra vez, o desde otro navegador, no hace nada.
    assertSame(2, count(decode(challengeApi('claim', ['code' => $c['code']], [], [$ana, 'otro']))['entries']));

    // Volver a jugar con sesión: la misma fila, con su nombre, aunque la carrera sea peor.
    $leo = makeUser('leo');
    leaveRun($c['code'], $level, 'sofa', runOf([70, 70, 70]));
    $after = decode(leaveRun($c['code'], $level, [$leo, 'sofa'], runOf([1])));
    assertSame([false, "{$leo->username} 510 (yo)"], [$after['kept'], table($after)[0]]);
    assertSame(3, count($after['entries']));
    // La anfitriona que entra con su cuenta sigue siendo quien reta.
    $eva = makeUser('eva');
    assertTrue(in_array("{$eva->username} 110 (yo) *", table(decode(challengeApi('claim', ['code' => $c['code']], [], [$eva, 'casa']))), true), 'sigue siendo su reto');
});

test('retos: quien lo abrió lo cierra para todos; los demás solo se quitan ellos', function (): void {
    $level = challengeLevel();
    $c = openChallenge($level, 'una', runOf([10]));
    leaveRun($c['code'], $level, 'dos', runOf([20]));
    assertSame(404, challengeApi('destroy', ['code' => $c['code']], [], 'nadie')->status());
    assertSame(false, decode(challengeApi('destroy', ['code' => $c['code']], [], 'dos'))['closed']);
    assertSame(1, count(decode(challengeApi('show', ['code' => $c['code']], [], 'dos'))['entries']));
    assertSame(true, decode(challengeApi('destroy', ['code' => $c['code']], [], 'una'))['closed']);
    assertSame(404, challengeApi('show', ['code' => $c['code']], [], 'una')->status());
    assertSame(0, (int) dbValue('SELECT COUNT(*) FROM challenge_entries e LEFT JOIN challenges c ON c.id = e.challenge_id WHERE c.id IS NULL'));
});

test('retos: «Retos» dice en cuáles estás, cómo vas y a quién tienes delante', function (): void {
    [$a, $b] = [challengeLevel('Primera'), challengeLevel('Segunda')];
    $edwin = makeUser('edwin');
    $mine = static fn (User|string|array $who): array => decode(challengeApi('index', [], [], $who))['items'];
    assertSame([], $mine($edwin));
    assertSame([], $mine([]));

    $one = openChallenge($a, $edwin, runOf([50, 50]));
    $two = openChallenge($b, 'amiga', runOf([90, 90, 90]));
    leaveRun($two['code'], $b, $edwin, runOf([20]));
    leaveRun($two['code'], $b, 'tercera', runOf([95, 95, 95, 95]));
    Database::getInstance()->exec("UPDATE challenges SET active_at = NOW() - INTERVAL 2 DAY WHERE code = '{$one['code']}'");

    $items = $mine($edwin);
    assertSame([$two['code'], $one['code']], array_column($items, 'code'));
    assertSame([3, 3, 120, 570], [$items[0]['rank'], $items[0]['total'], $items[0]['me']['points'], $items[0]['next']['points']]);
    assertSame([1, 1, null, 28], [$items[1]['rank'], $items[1]['total'], $items[1]['next'], $items[1]['days_left']]);
    assertSame($b->id, $items[0]['level']['id']);
    assertTrue(!isset($items[0]['level']['chart']), 'sin el chart');
    // En cabeza, quien le sigue.
    assertSame(570, $mine('tercera')[0]['next']['points']);
    // Con cuenta y con lo de antes en el mismo navegador: cada reto, una vez.
    leaveRun($one['code'], $a, 'mi-portatil', runOf([1]));
    assertSame(2, count($mine([$edwin, 'mi-portatil'])));
});

test('retos: hay tope de retos abiertos, de jugadores en cada uno y de intentos por conexión', function (): void {
    $level = challengeLevel();
    $pdo = Database::getInstance();
    $c = openChallenge($level, 'una', runOf([10]));
    $full = Challenge::findByCode($c['code']);
    $run = ['points' => 1, 'percentage' => 1, 'reached_ms' => 1, 'skin' => 'classic', 'outfit' => null, 'tape' => 'x'];
    for ($i = 1; $i < ChallengeService::MAX_ENTRIES; $i++) {
        $full->addEntry(['user_id' => null, 'guest_key' => sha("lleno{$i}"), 'guest_no' => $i, 'guest_name' => null, 'is_host' => false], $run);
    }
    $res = leaveRun($c['code'], $level, 'llega-tarde', runOf([50]));
    assertSame([409, 'full'], [$res->status(), decode($res)['error']]);
    // Quien ya estaba sí puede mejorar.
    assertSame(200, leaveRun($c['code'], $level, 'una', runOf([50]))->status());

    $key = hash('sha256', guestKey('una')['X-Daino-Key']);
    for ($i = 1; $i < ChallengeService::MAX_HOSTED; $i++) {
        Challenge::create(str_pad((string) (200 + $i), 12, 'a'), $level->id, $level->chartHash)
            ->addEntry(['user_id' => null, 'guest_key' => $key, 'guest_no' => null, 'guest_name' => null, 'is_host' => true], $run);
    }
    $res = challengeApi('store', [], ['level_id' => $level->id, 'chart_hash' => $level->chartHash, 'run' => runOf([1])], 'una');
    assertSame([409, 'quota'], [$res->status(), decode($res)['error']]);

    // Por conexión: pasa del tope, se rechaza; al cumplirse el plazo, vuelve a contar de cero.
    foreach ([true, true, true, false, false] as $i => $allowed) {
        assertSame($allowed, RateLimiter::allow('prueba', '203.0.113.7', 3, 60), "petición {$i}");
    }
    assertSame(true, RateLimiter::allow('prueba', '203.0.113.8', 3, 60));
    assertSame(true, RateLimiter::allow('otra-cosa', '203.0.113.7', 3, 60));
    assertSame(0, (int) dbValue("SELECT COUNT(*) FROM rate_limits WHERE bucket LIKE '%203%113%'"));
    $pdo->exec('UPDATE rate_limits SET resets_at = NOW() - INTERVAL 1 SECOND');
    assertSame(true, RateLimiter::allow('prueba', '203.0.113.7', 3, 60));
    RateLimiter::purge();
    assertSame(1, (int) dbValue('SELECT COUNT(*) FROM rate_limits'));
});

test('retos: el enlace dice quién reta, en qué canción y cuánto hay que superar', function (): void {
    $level = challengeLevel('Lobos <b>');
    $edwin = makeUser('edwin');
    $c = openChallenge($level, $edwin, runOf([80, 80, 80]));
    $html = static fn (string $code): Response => (new HomeController())->challenge(Request::make('GET', "/reto/{$code}"), ['code' => $code]);
    $page = $html($c['code']);
    assertTrue(str_contains($page->body(), "<title>{$edwin->username} te reta en «Lobos &lt;b&gt;"), 'quién y en qué, sin que cuele HTML');
    assertTrue(str_contains($page->body(), 'Hay que superar 540 puntos. Se juega'), 'cuánto');
    assertSame('noindex', $page->headerValue('X-Robots-Tag'));

    leaveRun($c['code'], $level, 'amiga', runOf([99, 99, 99, 99]));
    assertTrue(str_contains($html($c['code'])->body(), 'Hay que superar 796 puntos (ya lo ha intentado una persona)'), 'lo de quien va ganando');
    $anon = openChallenge($level, 'sin-cuenta', runOf([1]));
    assertTrue(str_contains($html($anon['code'])->body(), '<title>Te han retado en «Lobos'), 'sin nombre');
    foreach (['nada', 'abcdefghjkmn'] as $code) {
        assertSame(200, $html($code)->status());
        assertTrue(str_contains($html($code)->body(), '<title>Un reto · Daino'), $code);
    }
});

test('retos: un nombre se limpia igual aquí que en el navegador', function (): void {
    foreach (json_decode((string) file_get_contents(__DIR__ . '/../fixtures/guest-names.json'), true) as [$typed, $name]) {
        assertSame($name, GuestName::clean($typed), json_encode($typed));
        assertTrue($name === null || mb_strlen($name) <= GuestName::MAX, 'cabe');
    }
    foreach ([null, 7, ['Ana'], "\xff\xfe", str_repeat('a', 5000)] as $bad) {
        assertSame(null, GuestName::clean($bad));
    }
});

test('retos: sin cuenta se sale con el nombre que uno se pone; dos iguales se distinguen y el de una cuenta es suyo', function (): void {
    $level = challengeLevel();
    $as = static fn (string $name): array => ['name' => $name];
    $post = static fn (string $code, string $who, array $run, array $extra): array => decode(challengeApi('submit', ['code' => $code], ['chart_hash' => $level->chartHash, 'run' => $run] + $extra, $who));
    $c = decode(challengeApi('store', [], ['level_id' => $level->id, 'chart_hash' => $level->chartHash, 'run' => runOf([80, 80, 80]), 'name' => ' Edwin 🔥 '], 'casa'));
    assertSame(['Edwin 540 (yo) *'], table($c));

    $post($c['code'], 'frank', runOf([90, 90]), $as('Frank'));
    $post($c['code'], 'otro-frank', runOf([50]), $as('FRANK'));
    // Una cuenta que se llama igual llega la última, y el nombre es suyo.
    $user = User::create(['vout_id' => sprintf('%08x-0000-4000-8000-000000000001', random_int(0, 0xFFFFFFFF)), 'username' => 'frank']);
    leaveRun($c['code'], $level, $user, runOf([10]));
    $names = static fn (array $who): array => array_column(decode(challengeApi('show', ['code' => $c['code']], [], $who))['entries'], 'name');
    assertSame(['Edwin', 'Frank 2', 'FRANK 3', 'frank'], $names([]));

    // Se lo cambia: en todos sus retos, y solo los suyos.
    $other = openChallenge($level, 'frank', runOf([1]));
    $res = challengeApi('rename', [], $as('Paco'), 'frank');
    assertSame([200, 'Paco'], [$res->status(), decode($res)['name']]);
    assertSame(['Edwin', 'Paco', 'FRANK 2', 'frank'], $names([]));
    assertSame('Paco', decode(challengeApi('show', ['code' => $other['code']], [], []))['entries'][0]['name']);
    // Mandar otra carrera sin decir el nombre no se lo quita; quitárselo, sí se puede.
    leaveRun($c['code'], $level, 'frank', runOf([90, 90, 1]));
    assertSame('Paco', $names([])[1]);
    challengeApi('rename', [], $as(''), 'frank');
    assertSame(null, $names([])[1]);
    // Con cuenta manda la cuenta, y sin clave no hay a quién cambiárselo.
    foreach ([[$user, 'frank'], []] as $who) {
        assertThrows(ValidationException::class, static fn () => challengeApi('rename', [], $as('Otro'), $who));
    }
    // De quién es cada reto, en la lista y en el enlace.
    $mine = decode(challengeApi('index', [], [], 'frank'))['items'];
    assertSame(['Edwin'], array_column(array_filter($mine, static fn (array $i): bool => $i['code'] === $c['code']), 'host'));
    $page = (new HomeController())->challenge(Request::make('GET', '/reto/' . $c['code']), ['code' => $c['code']]);
    assertTrue(str_contains($page->body(), '<title>Edwin te reta en «'), 'el enlace dice quién');
});

test('retos: «¿eras tú?»: lo jugado aquí sin cuenta se junta con lo de la cuenta, y se queda la mejor', function (): void {
    $level = challengeLevel();
    $ana = makeUser('ana');
    $show = static fn (string $code, User|string|array $who): array => decode(challengeApi('show', ['code' => $code], [], $who));

    // Jugó con cuenta, se le acabó la sesión, siguió sin ella y ha vuelto a entrar: dos filas.
    $c = openChallenge($level, 'edwin', runOf([10]));
    leaveRun($c['code'], $level, [$ana, 'pc'], runOf([50, 50]));
    leaveRun($c['code'], $level, 'pc', runOf([90, 90, 90]));
    $view = $show($c['code'], [$ana, 'pc']);
    assertSame(['invitado 1 570', "{$ana->username} 300 (yo)", 'alguien 110 *'], table($view));
    assertSame($view['entries'][0]['id'], $view['here']);
    // Ni sin cuenta, ni desde otro navegador se pregunta nada.
    assertSame([null, null], [$show($c['code'], 'pc')['here'], $show($c['code'], [$ana, 'otro'])['here']]);

    $joined = decode(challengeApi('claim', ['code' => $c['code']], [], [$ana, 'pc']));
    assertSame(["{$ana->username} 570 (yo)", 'alguien 110 *'], table($joined));
    assertSame(null, $joined['here']);
    assertSame(runOf([90, 90, 90])['tape'], decode(challengeApi('tape', ['code' => $c['code'], 'id' => $joined['entries'][0]['id']], [], $ana))['tape']);

    // La que abrió el reto era la peor de las dos: sigue siendo quien reta.
    $eva = makeUser('eva');
    $d = openChallenge($level, 'tablet', runOf([10]));
    leaveRun($d['code'], $level, $eva, runOf([60, 60]));
    assertSame(["{$eva->username} 320 (yo) *"], table(decode(challengeApi('claim', ['code' => $d['code']], [], [$eva, 'tablet']))));
    assertSame(true, decode(challengeApi('destroy', ['code' => $d['code']], [], $eva))['closed']);
});

test('retos: con una sesión caducada no se entra como invitado: se pide que se renueve', function (): void {
    $level = challengeLevel();
    $c = openChallenge($level, 'anfitrion', runOf([80]));
    // El token no vale (SoftAuth lo deja pasar sin nadie), y el navegador manda también su clave.
    $req = Request::make('POST', '/', ['chart_hash' => $level->chartHash, 'run' => runOf([80, 80])], [], guestKey('pc') + ['Authorization' => 'Bearer caducado']);
    foreach (['submit', 'show', 'index', 'claim', 'destroy'] as $method) {
        $res = $method === 'index' ? (new ChallengeApiController())->index($req) : (new ChallengeApiController())->{$method}($req, ['code' => $c['code']]);
        assertSame(401, $res->status(), $method);
        assertSame(true, decode($res)['must_refresh'], $method);
    }
    assertSame(1, count(decode(challengeApi('show', ['code' => $c['code']], [], 'anfitrion'))['entries']));
});
