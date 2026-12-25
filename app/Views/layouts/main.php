<?php
/**
 * Layout HTML5 base para todas las páginas server-rendered.
 *
 * Contrato de variables (todas pasadas por View::render):
 *   - string $title         Título de la pestaña.
 *   - string $description   Qué es esta página, en una frase (T06). Es lo que
 *                           enseña una aplicación de mensajería bajo el enlace.
 *   - string $canonicalUrl  Dirección absoluta de la página, o '' si no se conoce
 *                           el dominio (APP_URL).
 *   - string $imageUrl      Dirección absoluta de la imagen que enseña un enlace
 *                           compartido (la portada, scripts/brand-art.mjs), o ''.
 *   - string $voutOrigin    Origin completo de Vout (ej. https://vout.local).
 *                           Lo lee bridge.js para validar postMessage. Si está
 *                           vacío, el bridge ignorará todos los mensajes — útil
 *                           en standalone donde no hay parent.
 *   - int    $uploadMaxMb   Tamaño máximo permitido para drag&drop de MP3.
 *   - int    $publishMaxMinutes  Lo que puede durar una canción para publicarla (0: lo que sea).
 *                           Lo lee resources/js/ui/upload.js.
 *   - string $sessionHint   Quién mira: 'none', su nombre y avatar en JSON, o ''.
 *   - bool   $isLocal       Copia de desarrollo: enseña sus herramientas (ui/devMode.js).
 *   - string $content       HTML pre-renderizado de la página hija. NO escapar.
 *
 * Estructura visual (consistente con docs 06):
 *   <body>
 *     <div id="app"></div>           ← canvas Pixi (engine.js lo append-ea aquí)
 *     <div id="hint">…</div>         ← overlay drag&drop, oculto cuando audio:ready
 *     <?= $content ?>                ← contenido específico de la página (ahora vacío)
 *   </body>
 */

use App\Core\View;
use App\Core\ViteAssets;

/** @var string $title */
/** @var string $description */
/** @var string $canonicalUrl */
/** @var string $imageUrl */
/** @var string $voutOrigin */
/** @var int $uploadMaxMb */
/** @var int $publishMaxMinutes */
/** @var string $content */
?>
<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="color-scheme" content="dark">
    <meta name="referrer" content="strict-origin-when-cross-origin">

    <!-- Contrato con resources/js/iframe/bridge.js: validación de event.origin
         en postMessage. Vacío en standalone = el bridge no atiende mensajes. -->
    <meta name="daino:vout-origin" content="<?= View::e($voutOrigin) ?>">

    <!-- Contrato con resources/js/ui/upload.js: tamaño máximo de MP3 y minutos que
         puede durar una canción para publicarla. -->
    <meta name="daino:upload-max-mb" content="<?= View::e($uploadMaxMb) ?>">
    <meta name="daino:publish-max-minutes" content="<?= View::e($publishMaxMinutes) ?>">

    <!-- Contrato con resources/js/ui/catalog.js: si el servidor analiza lo que se
         publica (ANALYZER_ENABLED). Sin él, publicar es inmediato y no hay
         dificultades que elegir: la ficha no puede prometer lo contrario. -->
    <meta name="daino:server-analysis" content="<?= ($serverAnalysis ?? true) ? 'on' : 'off' ?>">

<?php if ($isLocal ?? false): ?>
    <!-- Contrato con resources/js/ui/devMode.js: solo en la copia de desarrollo. -->
    <meta name="daino:local" content="on">

<?php endif; ?>
    <!-- Contrato con resources/js/api/client.js: si hay sesión y de quién, para
         pintar la ficha con la página. Nunca el token. -->
    <meta name="daino:session" content="<?= View::e($sessionHint ?? '') ?>">

    <title><?= View::e($title) ?></title>

    <!-- El icono: la cabeza del Dino (scripts/brand-art.mjs). -->
    <link rel="icon" href="/favicon.ico" sizes="32x32">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/icono-180.png">

    <!-- Lo que ve quien recibe un enlace (T06): el nombre del nivel y qué es Daino. -->
<?php if (($description ?? '') !== ''): ?>
    <meta name="description" content="<?= View::e($description) ?>">
    <meta property="og:description" content="<?= View::e($description) ?>">
<?php endif; ?>
    <meta property="og:site_name" content="Daino">
    <meta property="og:type" content="website">
    <meta property="og:title" content="<?= View::e($title) ?>">
<?php if (($canonicalUrl ?? '') !== ''): ?>
    <meta property="og:url" content="<?= View::e($canonicalUrl) ?>">
    <link rel="canonical" href="<?= View::e($canonicalUrl) ?>">
<?php endif; ?>
<?php if (($imageUrl ?? '') !== ''): ?>
    <meta property="og:image" content="<?= View::e($imageUrl) ?>">
    <meta property="og:image:width" content="1920">
    <meta property="og:image:height" content="1080">
    <meta property="og:image:alt" content="Daino: un dinosaurio salta al compás de la música ante un atardecer">
    <meta name="twitter:card" content="summary_large_image">
<?php endif; ?>

    <?= ViteAssets::render(['resources/js/main.js', 'resources/css/main.css']) ?>
</head>
<body>
    <div id="app" aria-hidden="true"></div>

    <!-- Bloque 6: contenedores DOM donde los módulos UI montan.
         - #menu-root  → modo "no jugando" (ui/menu.js). Estado base.
         - #hud-root   → HUD durante partida (ui/hud.js). Oculto en menú.
         - #modal-root → host de los <dialog> (ui/modals.js). Always-mounted.
         Los 3 son siblings del #app para no interferir con Pixi y se posicionan
         con `position: fixed` desde main.css. `pointer-events: none` por
         defecto excepto en interactivos hijos. -->
    <div id="menu-root"></div>
    <div id="hud-root"></div>
    <div id="modal-root"></div>

    <!-- Anchor temporal del chip de identidad. Lote B lo monta aquí; Lote C
         lo migra al header del #menu-root cuando menu.js exista. -->
    <div id="auth-anchor"></div>

    <!-- #hint = overlay efímero (Bloque 6). Oculto al boot (la pantalla
         inicial es el menú). AppController lo muestra durante LOADING con
         texto "Generando nivel…". Si en futuro se quiere texto durante
         dragover, upload.js lo gestionaría aquí también. -->
    <div id="hint" class="is-hidden" role="status" aria-live="polite"></div>

    <?= $content ?>
</body>
</html>
