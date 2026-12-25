<?php
declare(strict_types=1);

/**
 * Direcciones de las pantallas del juego (T06, doc 10): `/niveles`,
 * `/niveles/mios` y `/niveles/{id}[-titulo]` sirven la misma página que `/`. Lo
 * único que cambia es lo que ve quien recibe el enlace: el título y la
 * descripción del nivel, solo si es público.
 *
 * Se pasa por el Router de verdad con `routes/web.php`: se prueban también las rutas.
 */

use App\Core\Request;
use App\Core\Response;
use App\Core\Router;
use App\Models\Level;

require_once __DIR__ . '/fixtures.php';

function page(string $path): Response
{
    $router = new Router();
    require __DIR__ . '/../../routes/web.php';
    return $router->dispatch(Request::make('GET', $path));
}

function pageTitle(Response $res): string
{
    return preg_match('#<title>(.*?)</title>#s', $res->body(), $m) === 1 ? $m[1] : '';
}

function metaContent(Response $res, string $attr, string $name): ?string
{
    $pattern = '#<meta ' . $attr . '="' . preg_quote($name, '#') . '" content="(.*?)">#s';
    return preg_match($pattern, $res->body(), $m) === 1 ? $m[1] : null;
}

function publicLevelTitled(string $title): Level
{
    $user = makeUser('autor-enlace');
    $level = Level::create([
        'user_id' => $user->id, 'title' => $title, 'duration_sec' => 157, 'difficulty' => 2,
        'generator_seed' => '1', 'audio_sha256' => sha('enlace-' . $title),
    ]);
    makePublic($level, "levels/{$level->id}.mp3");
    return Level::findById($level->id);
}

test('direcciones: el catálogo y «Míos» sirven la página del juego', function (): void {
    // Las direcciones que usa el juego, leídas de él: una pestaña nueva no se puede quedar sin página.
    preg_match('/TAB_PATHS = Object\.freeze\(\{(.+?)\}\)/', (string) file_get_contents(__DIR__ . '/../../resources/js/ui/routeModel.js'), $m);
    preg_match_all("/'([a-z]+)'/", $m[1] ?? '', $tabs);
    assertTrue(count($tabs[1]) >= 3, 'se leen las pestañas');
    foreach (['/niveles', ...array_map(static fn (string $tab): string => "/niveles/{$tab}", $tabs[1])] as $path) {
        $res = page($path);
        assertSame(200, $res->status(), $path);
        assertSame('Niveles · Daino', pageTitle($res), $path);
        assertTrue(str_contains($res->body(), '<div id="app"'), "{$path}: es la página del juego");
        assertTrue(str_contains((string) $res->headerValue('Content-Security-Policy'), "frame-ancestors 'self'"), "{$path}: se puede incrustar donde la portada");
    }
    assertSame('Daino', pageTitle(page('/')));
});

test('direcciones: la ficha de un nivel público lleva su nombre, para quien recibe el enlace', function (): void {
    $level = publicLevelTitled('Canción de prueba');
    foreach (["/niveles/{$level->id}", "/niveles/{$level->id}-cancion-de-prueba", "/niveles/{$level->id}-lo-que-sea"] as $path) {
        $res = page($path);
        assertSame(200, $res->status(), $path);
        assertSame('Canción de prueba · Daino', pageTitle($res), $path);
        assertSame('Canción de prueba · Daino', metaContent($res, 'property', 'og:title'), $path);
        $description = (string) metaContent($res, 'name', 'description');
        assertTrue(str_contains($description, '«Canción de prueba»'), "{$path}: la descripción nombra el nivel");
        assertTrue(str_contains($description, 'Dificultad: Fácil · 2:37'), "{$path}: y dice cómo es ({$description})");
        assertSame($description, metaContent($res, 'property', 'og:description'), $path);
    }
});

test('direcciones: la dirección canónica de un nivel es la de su número, con el dominio de APP_URL', function (): void {
    $level = publicLevelTitled('Con dominio');
    $before = $_ENV['APP_URL'] ?? null;
    try {
        $_ENV['APP_URL'] = 'https://daino.example/';
        $res = page("/niveles/{$level->id}-con-dominio");
        assertSame("https://daino.example/niveles/{$level->id}", metaContent($res, 'property', 'og:url'));
        assertTrue(str_contains($res->body(), "<link rel=\"canonical\" href=\"https://daino.example/niveles/{$level->id}\">"), 'enlace canónico');

        // Un APP_URL que no es un origen no acaba en la página.
        $_ENV['APP_URL'] = 'javascript:alert(1)';
        assertSame(null, metaContent(page("/niveles/{$level->id}"), 'property', 'og:url'));
    } finally {
        if ($before === null) {
            unset($_ENV['APP_URL']);
        } else {
            $_ENV['APP_URL'] = $before;
        }
    }
});

test('direcciones: un nivel privado y uno que no existe reciben la misma página, sin su nombre', function (): void {
    $user = makeUser('autor-privado');
    $private = Level::create([
        'user_id' => $user->id, 'title' => 'Secreto de sumario', 'duration_sec' => 90, 'difficulty' => 3,
        'generator_seed' => '1', 'audio_sha256' => sha('privado-enlace'),
    ]);
    $missing = $private->id + 987654;

    $a = page("/niveles/{$private->id}-secreto-de-sumario");
    $b = page("/niveles/{$missing}");
    assertSame(200, $a->status());
    assertSame(200, $b->status());
    assertSame('Niveles · Daino', pageTitle($a));
    assertTrue(!str_contains($a->body(), 'Secreto de sumario'), 'el nombre de un nivel privado no sale en la página');
    assertSame($b->body(), $a->body(), 'desde fuera no se distingue un nivel privado de uno que no existe');
});

test('direcciones: el nombre del nivel va escapado', function (): void {
    $level = publicLevelTitled('<script>alert(1)</script> "x"');
    $res = page("/niveles/{$level->id}");
    assertTrue(!str_contains($res->body(), '<script>alert(1)</script>'), 'sin HTML del título en la página');
    assertTrue(str_contains($res->body(), '&lt;script&gt;alert(1)&lt;/script&gt;'), 'aparece escapado');
});

test('direcciones: lo que no es una dirección de Daino es un 404', function (): void {
    foreach (['/niveles/abc', '/niveles/0', '/niveles/-5', '/niveles/12/extra', '/otra-cosa', '/niveles/1e3'] as $path) {
        assertSame(404, page($path)->status(), $path);
    }
});

test('direcciones: un enlace compartido lleva la portada, y la página su icono; sin dominio conocido, sin imagen', function (): void {
    $previous = $_ENV['APP_URL'] ?? null;
    try {
        $_ENV['APP_URL'] = 'https://daino.example/';
        $html = (new \App\Controllers\HomeController())->index(\App\Core\Request::make('GET', '/'))->body();
        assertTrue(str_contains($html, '<meta property="og:image" content="https://daino.example/portada.jpg">'), 'portada absoluta');
        assertTrue(str_contains($html, 'href="/favicon.svg"'), 'icono');
        $_ENV['APP_URL'] = '';
        $html = (new \App\Controllers\HomeController())->index(\App\Core\Request::make('GET', '/'))->body();
        assertTrue(!str_contains($html, 'og:image'), 'sin dirección absoluta no se pone');
    } finally {
        if ($previous === null) {
            unset($_ENV['APP_URL']);
        } else {
            $_ENV['APP_URL'] = $previous;
        }
    }
    foreach (['portada.jpg', 'portada-limpia.jpg', 'logo.png', 'icono-180.png', 'favicon.ico', 'favicon.svg'] as $file) {
        assertTrue(is_file(__DIR__ . '/../../public/' . $file), "{$file} está en public/ (node scripts/brand-art.mjs)");
    }
    assertSame([1920, 1080], array_slice(getimagesize(__DIR__ . '/../../public/portada.jpg'), 0, 2));
});

test('las herramientas de desarrollo, solo en la copia local (T22)', function (): void {
    $previous = $_ENV['APP_ENV'] ?? null;
    $home = static fn (): string => (new \App\Controllers\HomeController())->index(\App\Core\Request::make('GET', '/'))->body();
    try {
        $_ENV['APP_ENV'] = 'local';
        assertTrue(str_contains($home(), '<meta name="daino:local" content="on">'), 'en local se dice');
        $_ENV['APP_ENV'] = 'production';
        assertTrue(!str_contains($home(), 'daino:local'), 'en producción no');
    } finally {
        if ($previous === null) {
            unset($_ENV['APP_ENV']);
        } else {
            $_ENV['APP_ENV'] = $previous;
        }
    }
});

test('la página dice si hay sesión y de quién, nunca el token (T10)', function (): void {
    $before = $_SESSION ?? [];
    try {
        $_SESSION = [];
        assertSame('none', metaContent(page('/'), 'name', 'daino:session'), 'sin sesión: el cliente ni pregunta');

        $user = makeUser('la "ñu" <b>');
        $_SESSION = ['vout_id' => $user->voutId, 'access_token' => 'token-secreto'];
        $res = page('/niveles');
        $hint = html_entity_decode((string) metaContent($res, 'name', 'daino:session'), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        assertSame(['username' => $user->username, 'avatar_url' => $user->avatarUrl], json_decode($hint, true));
        assertTrue(!str_contains($res->body(), 'token-secreto'), 'el token no va en el HTML');
        assertTrue(!str_contains($res->body(), $user->voutId), 'ni su identificador: solo lo que se enseña');

        $_SESSION = ['vout_id' => '00000000-0000-4000-8000-000000000000'];
        assertSame('', metaContent(page('/'), 'name', 'daino:session'), 'sesión sin ficha: no se sabe, y se pregunta');
    } finally {
        $_SESSION = $before;
    }
});
